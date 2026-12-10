
from pathlib import Path
import pandas as pd

from src.normalization import (
    normalize_supplier_name,
    extract_legal_suffix
)


PROJECT_ROOT = Path(__file__).resolve().parents[2]

DEFAULT_INPUT_FILE = (
    PROJECT_ROOT
    / "modules"
    / "04_supplier_matching"
    / "data"
    / "input"
    / "supplier_records.csv"
)

DEFAULT_OUTPUT_FILE = (
    PROJECT_ROOT
    / "modules"
    / "04_supplier_matching"
    / "data"
    / "processed"
    / "supplier_records_normalized.csv"
)


def normalize_suppliers(input_file=DEFAULT_INPUT_FILE,
                        output_file=DEFAULT_OUTPUT_FILE):

    input_file = Path(input_file)
    output_file = Path(output_file)

    if not input_file.exists():
        raise FileNotFoundError(
            f"Supplier dataset not found: {input_file}"
        )

    df = pd.read_csv(input_file)

    required_columns = {
        "recipient_name",
        "recipient_uei",
        "transaction_count"
    }

    missing_columns = required_columns - set(df.columns)

    if missing_columns:
        raise ValueError(
            f"Missing required columns: {sorted(missing_columns)}"
        )

    print("Supplier dataset loaded successfully!")
    print("Original records:", len(df))

    df["legal_suffix"] = df["recipient_name"].apply(
        extract_legal_suffix
    )

    df["normalized_name"] = df["recipient_name"].apply(
        normalize_supplier_name
    )

    if df["normalized_name"].isna().any():
        raise ValueError("Missing normalized supplier names found.")

    if df["normalized_name"].eq("").any():
        raise ValueError("Empty normalized supplier names found.")

    if df["legal_suffix"].isna().any():
        raise ValueError("Missing legal suffix extraction results found.")

    output_file.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    df.to_csv(output_file, index=False)

    verified_df = pd.read_csv(output_file)

    print("\n--- NORMALIZATION SUMMARY ---")
    print("Original supplier records:", len(df))
    print("Unique original supplier names:", df["recipient_name"].nunique())
    print("Unique normalized supplier names:", df["normalized_name"].nunique())

    print(
        "Records with legal suffixes:",
        df["legal_suffix"].ne("").sum()
    )

    print("\nLegal suffix distribution:")
    print(
        df["legal_suffix"]
        .replace("", "No suffix")
        .value_counts()
        .to_string()
    )

    print("\n--- OUTPUT VERIFICATION ---")
    print("Saved file:", output_file)
    print("File exists:", output_file.exists())
    print("Rows saved:", len(verified_df))
    print("Columns saved:", verified_df.columns.tolist())

    print(
        "Original names preserved:",
        verified_df["recipient_name"].equals(df["recipient_name"])
    )

    print(
        "Legal suffix column saved:",
        "legal_suffix" in verified_df.columns
    )

    print(
        "Normalized names preserved:",
        verified_df["normalized_name"].equals(df["normalized_name"])
    )

    print("\nSupplier normalization completed successfully!")

    return df


if __name__ == "__main__":
    normalize_suppliers()
