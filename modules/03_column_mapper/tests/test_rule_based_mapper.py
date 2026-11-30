
import sys
from pathlib import Path
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[3]
SRC_DIR = PROJECT_ROOT / "modules" / "03_column_mapper" / "src"

sys.path.insert(0, str(SRC_DIR))

from map_columns_rule_based import map_columns_rule_based

DATA_DIR = PROJECT_ROOT / "modules" / "03_column_mapper" / "data" / "generated"


def test_amount_is_mapped_using_context():
    """Amount should map to total_spend using quantity × unit price."""

    result = map_columns_rule_based(DATA_DIR / "file_01.csv")

    amount = result[result["original_header"] == "Amount"].iloc[0]

    assert amount["standard_field"] == "total_spend"
    assert amount["status"] == "matched"
    assert amount["score"] == 95


def test_price_is_mapped_using_context():
    """Price should map to unit_price using quantity × total spend."""

    result = map_columns_rule_based(DATA_DIR / "file_04.csv")

    price = result[result["original_header"] == "Price"].iloc[0]

    assert price["standard_field"] == "unit_price"
    assert price["status"] == "matched"
    assert price["score"] == 95


def test_ambiguous_code_remains_under_review():
    """Code should remain under review."""

    result = map_columns_rule_based(DATA_DIR / "file_02.csv")

    code = result[result["original_header"] == "Code"].iloc[0]

    assert pd.isna(code["standard_field"])
    assert code["status"] == "needs_review"
    assert code["confidence"] == "Review"


def test_ambiguous_company_remains_under_review():
    """Company should remain under review."""

    result = map_columns_rule_based(DATA_DIR / "file_05.csv")

    company = result[result["original_header"] == "Company"].iloc[0]

    assert pd.isna(company["standard_field"])
    assert company["status"] == "needs_review"


def test_one_to_one_field_assignment():
    """No standard field should be assigned more than once."""

    result = map_columns_rule_based(DATA_DIR / "file_01.csv")

    mapped_fields = result.loc[
        result["status"] == "matched",
        "standard_field"
    ]

    assert mapped_fields.is_unique

def test_all_generated_files_preserve_accuracy():
    """All automatic mappings must match the evaluation answer key."""

    answer_key_path = (
        PROJECT_ROOT
        / "modules"
        / "03_column_mapper"
        / "data"
        / "answer_key.csv"
    )

    answer_key = pd.read_csv(answer_key_path)

    for file_number in range(1, 21):

        file_name = f"file_{file_number:02d}.csv"

        result = map_columns_rule_based(DATA_DIR / file_name)

        expected = answer_key[
            answer_key["file_name"] == file_name
        ]

        for _, row in result.iterrows():

            if row["status"] != "matched":
                continue

            actual = expected[
                expected["original_header"] == row["original_header"]
            ]["standard_field"].iloc[0]

            assert row["standard_field"] == actual, (
                f"Incorrect mapping in {file_name}: "
                f"{row['original_header']} -> {row['standard_field']}"
            )

def test_high_confidence_phrase_rules():
    """Known procurement phrases should map automatically to the correct fields."""

    test_cases = [
        ("file_02.csv", "Produced By", "manufacturer"),
        ("file_05.csv", "Paying Party", "supplier"),
        ("file_06.csv", "Supplying Company", "supplier"),
        ("file_02.csv", "Individual Cost", "unit_price"),
        ("file_06.csv", "Purchase Timestamp", "date"),
        ("file_08.csv", "Order Timestamp", "date"),
        ("file_01.csv", "Stock Keeping Reference", "part_number"),
        ("file_08.csv", "Final Line Value", "total_spend"),
        ("file_18.csv", "Extended Amount", "total_spend"),
        ("file_10.csv", "Overall Spend", "total_spend"),
    ]

    for file_name, header, expected_field in test_cases:

        result = map_columns_rule_based(DATA_DIR / file_name)

        mapped = result[result["original_header"] == header].iloc[0]

        assert mapped["standard_field"] == expected_field
        assert mapped["status"] == "matched"
        assert mapped["score"] == 95