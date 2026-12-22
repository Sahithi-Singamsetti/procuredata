"""
Module 6: find items bought at very different prices and estimate the savings.

Input:  data/raw/price_benchmarking/online_retail_II.xlsx
        (UCI Online Retail II, CC BY 4.0, https://doi.org/10.24432/C5CG6D)
Output: reports/
          savings_table.csv          every overpaid purchase, every step visible
          top_20_savings.csv         the 20 biggest opportunities
          price_outliers.csv         prices set aside as typos
          price_cleaning_steps.csv   how many rows each cleaning step removed
          benchmark_comparison.csv   how the result changes with other rules
          savings_by_target.csv      total savings for every target from median to 25th percentile
          top_20_price_points.csv    every purchase of the top 20 items, for the price chart
          price_metrics.csv          headline numbers

Run from the project root:
    python modules/06_price_benchmarking/find_savings.py
"""

from pathlib import Path
import sys

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODULE_DIR = PROJECT_ROOT / "modules" / "06_price_benchmarking"
SRC_DIR = MODULE_DIR / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from retail_data import clean_purchases, load_raw  # noqa: E402
from savings import BENCHMARK_QUANTILE, MIN_PURCHASES, OUTLIER_FACTOR, TOP_N, calculate_savings, savings_by_target  # noqa: E402


RAW_FILE = PROJECT_ROOT / "data" / "raw" / "price_benchmarking" / "online_retail_II.xlsx"
CACHE_FILE = PROJECT_ROOT / "data" / "interim" / "online_retail_ii.parquet"
REPORT_DIR = MODULE_DIR / "reports"


def compare_rules(purchases):
    """The total under other reasonable rules, to show how much the choice matters."""

    all_years = purchases.assign(year=0)
    options = [
        ("Median, same year", "Chosen: a typical price from the same period", True, purchases, 0.50),
        ("Median, all years together", "Counts normal price changes as overpaying", False, all_years, 0.50),
        ("25th percentile, same year", "A stretch target: only a quarter of purchases were this cheap", False, purchases, 0.25),
        ("25th percentile, all years together", "Both effects at once", False, all_years, 0.25),
    ]

    rows = []
    for name, meaning, chosen, table, quantile in options:
        counts = calculate_savings(table, quantile=quantile)["counts"]
        rows.append(
            {
                "benchmark": name,
                "meaning": meaning,
                "chosen": chosen,
                "savings": counts["savings"],
                "share_of_spend": round(counts["savings"] / counts["spend_compared"], 4),
                "overpaid_purchases": int(counts["overpaid_purchases"]),
            }
        )
    return pd.DataFrame(rows)


def main():
    # The Windows console may not know the pound sign.
    sys.stdout.reconfigure(errors="replace")

    if not RAW_FILE.exists():
        raise FileNotFoundError(
            f"{RAW_FILE} not found. Download 'Online Retail II' from "
            "https://archive.ics.uci.edu/dataset/502/online+retail+ii and unzip it there."
        )

    print("Reading the data (about a minute the first time) ...")
    raw = load_raw(RAW_FILE, CACHE_FILE)

    purchases, steps = clean_purchases(raw)
    for step in steps.itertuples():
        print(f"  {step.step:<36} -{step.removed:>8,}   {step.left:>9,} left")

    result = calculate_savings(purchases)
    counts = result["counts"]
    comparison = compare_rules(purchases)
    targets = savings_by_target(purchases, [n / 100 for n in range(50, 24, -1)])
    targets.insert(0, "percentile", (targets.pop("quantile") * 100).round().astype(int))
    targets["share_of_spend"] = (targets["savings"] / counts["spend_compared"]).round(6)

    metrics = {
        **counts,
        "share_of_spend": round(counts["savings"] / counts["spend_compared"], 6),
        "opportunities": len(result["opportunities"]),
        "top_n_savings": round(result["opportunities"].head(TOP_N)["savings"].sum(), 2),
        # The part of the savings that comes from prices changing during the year.
        "price_change_items": int(result["opportunities"]["price_change"].notna().sum()),
        "price_change_savings": round((result["opportunities"]["savings"] * result["opportunities"]["price_change_share"]).sum(), 2),
        "first_date": purchases["purchase_date"].min(),
        "last_date": purchases["purchase_date"].max(),
        "min_purchases": MIN_PURCHASES,
        "outlier_factor": OUTLIER_FACTOR,
        "benchmark_quantile": BENCHMARK_QUANTILE,
    }

    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    # The shop is the only supplier, so that column would be empty.
    result["savings"].drop(columns="supplier").to_csv(REPORT_DIR / "savings_table.csv", index=False)
    result["opportunities"].head(TOP_N).to_csv(REPORT_DIR / "top_20_savings.csv", index=False)
    result["outliers"].drop(columns="supplier").to_csv(REPORT_DIR / "price_outliers.csv", index=False)
    steps.to_csv(REPORT_DIR / "price_cleaning_steps.csv", index=False)
    result["price_points"].to_csv(REPORT_DIR / "top_20_price_points.csv", index=False)
    targets.to_csv(REPORT_DIR / "savings_by_target.csv", index=False)
    comparison.to_csv(REPORT_DIR / "benchmark_comparison.csv", index=False)
    pd.DataFrame(metrics.items(), columns=["metric", "value"]).to_csv(REPORT_DIR / "price_metrics.csv", index=False)

    print(f"\nCompared {int(counts['compared']):,} purchases of {int(counts['items_compared']):,} items; set aside {int(counts['outliers']):,} typo prices")
    print(f"Possible savings: £{counts['savings']:,.2f} ({metrics['share_of_spend']:.2%} of £{counts['spend_compared']:,.0f}) on {int(counts['overpaid_purchases']):,} purchases")
    print(comparison[["benchmark", "savings", "share_of_spend"]].to_string(index=False))
    print(f"\nReports written to {REPORT_DIR.relative_to(PROJECT_ROOT)}")


if __name__ == "__main__":
    main()
