"""
Module 6, NASA view: contracts worth reviewing because suppliers did not compete.

Input:  data/raw/spend_analytics/*.csv                    the NASA download from Module 1
        modules/04_.../reports/supplier_master_names.csv  one clean name per supplier
        modules/05_.../src/product_categories.py          the 17 categories
Output: reports/
          nasa_contracts_to_review.csv   every contract worth reviewing, most money first
          nasa_spend_by_category.csv     how each category was bought
          nasa_spend_by_supplier.csv     the same per supplier
          nasa_reasons.csv               every label and reason, with its money

Run from the project root:
    python modules/06_price_benchmarking/find_contracts_to_review.py
"""

from pathlib import Path
import sys

import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODULE_DIR = PROJECT_ROOT / "modules" / "06_price_benchmarking"
CLASSIFIER_SRC = PROJECT_ROOT / "modules" / "05_product_classification" / "src"
MASTER_FILE = PROJECT_ROOT / "modules" / "04_supplier_matching" / "reports" / "supplier_master_names.csv"
RAW_DIR = PROJECT_ROOT / "data" / "raw" / "spend_analytics"
REPORT_DIR = MODULE_DIR / "reports"

for folder in (MODULE_DIR / "src", CLASSIFIER_SRC):
    if str(folder) not in sys.path:
        sys.path.insert(0, str(folder))

from competition import REQUIRED_COLUMNS, one_row_per_contract, review_list, spend_by  # noqa: E402
from product_categories import category_for_code  # noqa: E402


def main():
    files = sorted(RAW_DIR.glob("*.csv"))
    if len(files) != 1:
        raise SystemExit(f"Expected one NASA file in {RAW_DIR}, found {len(files)}. See Module 1's README.")

    transactions = pd.read_csv(files[0], usecols=REQUIRED_COLUMNS, low_memory=False)
    master_names = pd.read_csv(MASTER_FILE).drop_duplicates("uei").set_index("uei")["master_name"]

    contracts = one_row_per_contract(transactions, category_for_code, master_names)
    review = review_list(contracts)
    paid = contracts[contracts["spend"] > 0]
    reasons = (
        paid.assign(reason=paid["reason"].where(paid["how_bought"] != "Competed", "Two or more offers"))
        .groupby(["how_bought", "reason"], as_index=False)
        .agg(contracts=("contract", "size"), spend=("spend", "sum"))
        .round(2)
        .sort_values("spend", ascending=False)
    )

    review.to_csv(REPORT_DIR / "nasa_contracts_to_review.csv", index=False)
    spend_by(contracts, "category").to_csv(REPORT_DIR / "nasa_spend_by_category.csv", index=False)
    spend_by(contracts, "supplier").query("to_review > 0").to_csv(REPORT_DIR / "nasa_spend_by_supplier.csv", index=False)
    reasons.to_csv(REPORT_DIR / "nasa_reasons.csv", index=False)

    print(f"{len(contracts):,} contracts, {len(paid):,} with money spent: ${paid['spend'].sum():,.0f}")
    print(f"Worth reviewing: {len(review):,} contracts, ${review['spend'].sum():,.0f}")
    print(reasons.to_string(index=False))


if __name__ == "__main__":
    main()
