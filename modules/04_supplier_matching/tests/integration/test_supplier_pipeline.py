
from pathlib import Path
import sys

import pandas as pd
import pytest


# --------------------------------------------------
# PROJECT PATHS AND IMPORTS
# --------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parents[4]

MODULE_DIR = PROJECT_ROOT / "modules" / "04_supplier_matching"

SRC_PATH = MODULE_DIR / "src"
if str(SRC_PATH) not in sys.path:
    sys.path.insert(0, str(SRC_PATH))

if str(MODULE_DIR) not in sys.path:
    sys.path.insert(0, str(MODULE_DIR))

from extract_suppliers import extract_suppliers
from normalize_suppliers import normalize_suppliers
from notebooks.supplier_analysis import run_supplier_analysis


# --------------------------------------------------
# TEST FIXTURE
# --------------------------------------------------

@pytest.fixture
def supplier_pipeline_data(tmp_path):

    raw_data = pd.DataFrame({
        "recipient_name": [
            "THE BOEING COMPANY",
            "BOEING COMPANY, THE",
            "LOCKHEED MARTIN CORP",
            "LOCKHEED MARTIN CORPORATION",
            "GENERAL ELECTRIC COMPANY",
            "CALIFORNIA INSTITUTE OF TECHNOLOGY"
        ],
        "recipient_uei": [
            "UEI001",
            "UEI002",
            "UEI003",
            "UEI004",
            "UEI005",
            "UEI006"
        ]
    })

    raw_input = tmp_path / "spend_cleaned.csv"
    raw_data.to_csv(raw_input, index=False)

    return {
        "raw_input": raw_input,
        "supplier_input": tmp_path / "supplier_records.csv",
        "normalized_input": tmp_path / "supplier_records_normalized.csv",
        "report_dir": tmp_path / "reports"
    }


# --------------------------------------------------
# INTEGRATION TEST
# --------------------------------------------------

def test_complete_supplier_pipeline(supplier_pipeline_data):

    paths = supplier_pipeline_data

    # STEP 1: EXTRACTION

    extracted = extract_suppliers(
        input_file=paths["raw_input"],
        output_file=paths["supplier_input"]
    )

    assert paths["supplier_input"].exists()
    assert len(extracted) == 6
    assert extracted["transaction_count"].sum() == 6

    # STEP 2: NORMALIZATION

    normalized = normalize_suppliers(
        input_file=paths["supplier_input"],
        output_file=paths["normalized_input"]
    )

    assert paths["normalized_input"].exists()
    assert len(normalized) == 6

    assert "legal_suffix" in normalized.columns
    assert "normalized_name" in normalized.columns

    assert normalized["normalized_name"].notna().all()
    assert normalized["normalized_name"].ne("").all()

    # STEP 3: MATCHING AND REPORT GENERATION

    results = run_supplier_analysis(
        data_path=paths["normalized_input"],
        report_dir=paths["report_dir"]
    )

    assert results["total_records"] == 6
    assert results["unique_suppliers"] == 6

    # STEP 4: VERIFY EXACT COLLISIONS

    collision_pairs = results["collision_pairs"]

    assert not collision_pairs.empty

    assert (
        collision_pairs["match_category"]
        == "Exact Name Collision"
    ).all()

    assert (
        collision_pairs["review_status"]
        == "Pending Human Review"
    ).all()

    assert (
        collision_pairs["uei_1"]
        != collision_pairs["uei_2"]
    ).all()

    # STEP 5: VERIFY FUZZY CANDIDATES

    fuzzy_candidates = results["fuzzy_candidates"]

    if not fuzzy_candidates.empty:

        assert (
            fuzzy_candidates["review_status"]
            == "Needs Human Review"
        ).all()

        assert (
            fuzzy_candidates["final_score"] >= 80
        ).all()

        assert (
            fuzzy_candidates["uei_1"]
            != fuzzy_candidates["uei_2"]
        ).all()

    # STEP 6: VERIFY REPORT FILES

    for report_path in results["reports"].values():
        assert report_path.exists()
        assert report_path.stat().st_size > 0

    # STEP 7: VERIFY REPORT CONTENT

    saved_collisions = pd.read_csv(
        results["reports"]["collision"]
    )

    saved_candidates = pd.read_csv(
        results["reports"]["fuzzy"]
    )

    saved_summary = pd.read_csv(
        results["reports"]["summary"]
    )

    assert len(saved_collisions) == len(collision_pairs)
    assert len(saved_candidates) == len(fuzzy_candidates)

    assert list(saved_summary.columns) == [
        "match_category",
        "candidate_count"
    ]

    assert len(saved_summary) == 4

    assert saved_summary["candidate_count"].sum() == len(
        fuzzy_candidates
    )
