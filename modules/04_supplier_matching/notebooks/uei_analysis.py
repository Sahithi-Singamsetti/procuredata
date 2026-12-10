import pandas as pd

# Load original cleaned transaction data
df = pd.read_csv(
    "data/processed/spend_analytics/spend_cleaned.csv",
    usecols=["recipient_name", "recipient_uei"]
)

# Count unique names associated with each UEI
uei_summary = (
    df.groupby("recipient_uei")
    .agg(
        unique_names=("recipient_name", "nunique"),
        transaction_count=("recipient_name", "size"),
        supplier_names=("recipient_name", "unique")
    )
    .reset_index()
)

# Identify UEIs associated with multiple names
multiple_names = uei_summary[
    uei_summary["unique_names"] > 1
].copy()

print("Total transaction records:", len(df))

print("Total unique UEIs:", df["recipient_uei"].nunique())

print(
    "UEIs associated with multiple supplier names:",
    len(multiple_names)
)

print("\nTop 20 examples:")

print(
    multiple_names
    .sort_values("unique_names", ascending=False)
    .head(20)
    .to_string(index=False)
)