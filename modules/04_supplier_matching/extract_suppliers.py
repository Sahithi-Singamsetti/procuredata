
from pathlib import Path
import pandas as pd


PROJECT_ROOT = Path(__file__).resolve().parents[2]

DEFAULT_INPUT_FILE = (
    PROJECT_ROOT
    / "data"
    / "processed"
    / "spend_analytics"
    / "spend_cleaned.csv"
)

DEFAULT_OUTPUT_FILE = (
    PROJECT_ROOT
    / "modules"
    / "04_supplier_matching"
    / "data"
    / "input"
    / "supplier_records.csv"
)


def extract_suppliers(input_file=DEFAULT_INPUT_FILE,
                      output_file=DEFAULT_OUTPUT_FILE):

    input_file = Path(input_file)
    output_file = Path(output_file)

    if not input_file.exists():
        raise FileNotFoundError(
            f"Cleaned supplier dataset not found: {input_file}"
        )

    selected_columns = [
        "recipient_name",
        "recipient_uei"
    ]

    df = pd.read_csv(
        input_file,
        usecols=selected_columns
    )

    if df[selected_columns].isna().any().any():
        raise ValueError(
            "Missing supplier names or UEIs were found."
        )

    df["recipient_name"] = df["recipient_name"].str.strip()
    df["recipient_uei"] = df["recipient_uei"].str.strip()

    if df[selected_columns].eq("").any().any():
        raise ValueError(
            "Empty supplier names or UEIs were found."
        )

    supplier_summary = (
        df.groupby(
            ["recipient_name", "recipient_uei"],
            as_index=False
        )
        .size()
        .rename(columns={"size": "transaction_count"})
    )

    supplier_summary = supplier_summary.sort_values(
        by="transaction_count",
        ascending=False
    )

    output_file.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    supplier_summary.to_csv(
        output_file,
        index=False
    )

    print("\n--- SUPPLIER EXTRACTION SUMMARY ---")
    print("Original transaction rows:", len(df))
    print("Unique supplier-name/UEI combinations:", len(supplier_summary))
    print("Unique supplier names:", supplier_summary["recipient_name"].nunique())
    print("Unique UEIs:", supplier_summary["recipient_uei"].nunique())
    print("Total transactions represented:", supplier_summary["transaction_count"].sum())

    print("\nTop 10 suppliers by transaction count:")
    print(supplier_summary.head(10).to_string(index=False))

    print("\nSaved file:", output_file)

    return supplier_summary


if __name__ == "__main__":
    extract_suppliers()
