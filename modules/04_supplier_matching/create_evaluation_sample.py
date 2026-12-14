
from pathlib import Path
import random
import sys

import pandas as pd


# --------------------------------------------------
# PATHS AND CONFIGURATION
# --------------------------------------------------

PROJECT_ROOT = Path(__file__).resolve().parents[2]

MODULE_DIR = PROJECT_ROOT / "modules" / "04_supplier_matching"

SRC_DIR = MODULE_DIR / "src"
DATA_FILE = (
    MODULE_DIR
    / "data"
    / "processed"
    / "supplier_records_normalized.csv"
)

REPORT_DIR = MODULE_DIR / "reports"

FUZZY_FILE = REPORT_DIR / "supplier_match_candidates.csv"
COLLISION_FILE = REPORT_DIR / "collision_review_pairs.csv"

OUTPUT_FILE = REPORT_DIR / "supplier_evaluation_200_pairs.csv"

SAMPLE_SIZE = 200
COLLISION_SAMPLE_SIZE = 67
HARD_NEGATIVE_SIZE = 70
RANDOM_NEGATIVE_SIZE = 30

RANDOM_SEED = 42
MAX_RANDOM_ATTEMPTS = 1_000_000

ANALYSIS_GENERIC_TOKENS = {"SPACE", "ELECTRONICS"}

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from matching import (
    calculate_similarity,
    get_distinctive_tokens,
)


# --------------------------------------------------
# HELPER FUNCTIONS
# --------------------------------------------------

def pair_key(uei_a, uei_b):
    return tuple(sorted((str(uei_a), str(uei_b))))


def meaningful_tokens(name):
    return {
        token
        for token in get_distinctive_tokens(name)
        if token not in ANALYSIS_GENERIC_TOKENS
    }


def make_pair_record(
    name_a,
    uei_a,
    normalized_a,
    name_b,
    uei_b,
    normalized_b,
    source_group,
    score=None,
    category=None,
):
    return {
        "supplier_name_1": name_a,
        "uei_1": str(uei_a),
        "normalized_name_1": normalized_a,
        "supplier_name_2": name_b,
        "uei_2": str(uei_b),
        "normalized_name_2": normalized_b,
        "shared_distinctive_tokens": ", ".join(
            sorted(
                meaningful_tokens(name_a)
                & meaningful_tokens(name_b)
            )
        ),
        "shared_token_count": len(
            meaningful_tokens(name_a)
            & meaningful_tokens(name_b)
        ),
        "algorithm_score": score,
        "algorithm_category": category,
        "sample_group": source_group,
        "human_label": "",
        "reviewer_notes": "",
    }


# --------------------------------------------------
# LOAD DATA
# --------------------------------------------------

def has_labels(path):
    """True when the sample file already holds hand-made labels."""

    if not path.exists():
        return False

    existing = pd.read_csv(path, keep_default_na=False)

    return (
        "human_label" in existing.columns
        and existing["human_label"].astype(str).str.strip().ne("").any()
    )


def create_sample(force=False):

    # The labelled sample is the answer key. Never overwrite it by accident.
    if has_labels(OUTPUT_FILE) and not force:
        raise FileExistsError(
            f"{OUTPUT_FILE.name} already has labels (the answer key). "
            "Re-run with --force only if you want a new, unlabelled sample."
        )

    for file_path in [DATA_FILE, FUZZY_FILE, COLLISION_FILE]:
        if not file_path.exists():
            raise FileNotFoundError(
                f"Required file not found: {file_path}"
            )

    suppliers = pd.read_csv(
        DATA_FILE,
        dtype={"recipient_uei": str}
    )

    fuzzy = pd.read_csv(
        FUZZY_FILE,
        dtype={"uei_1": str, "uei_2": str}
    )

    collisions = pd.read_csv(
        COLLISION_FILE,
        dtype={"uei_1": str, "uei_2": str}
    )

    required = {
        "recipient_name",
        "recipient_uei",
        "normalized_name",
    }

    missing = required - set(suppliers.columns)

    if missing:
        raise ValueError(
            f"Missing supplier columns: {sorted(missing)}"
        )

    suppliers = suppliers.dropna(
        subset=[
            "recipient_name",
            "recipient_uei",
            "normalized_name",
        ]
    ).drop_duplicates(
        subset=["recipient_uei"]
    )

    suppliers = suppliers.reset_index(drop=True)

    records = suppliers.to_dict("records")

    print("Supplier records loaded:", len(records))
    print("Existing fuzzy candidates:", len(fuzzy))
    print("Existing collision pairs:", len(collisions))


    # --------------------------------------------------
    # 1. INCLUDE FUZZY CANDIDATES
    # --------------------------------------------------

    selected = {}
    selected_rows = []

    for _, row in fuzzy.iterrows():

        key = pair_key(row["uei_1"], row["uei_2"])

        if key in selected:
            continue

        selected[key] = True

        selected_rows.append(
            make_pair_record(
                row["supplier_name_1"],
                row["uei_1"],
                row["normalized_name_1"],
                row["supplier_name_2"],
                row["uei_2"],
                row["normalized_name_2"],
                "Existing Fuzzy Candidate",
                row["final_score"],
                row["match_category"],
            )
        )

    fuzzy_count = len(selected_rows)


    # --------------------------------------------------
    # 2. SAMPLE EXACT-NAME COLLISIONS
    # --------------------------------------------------

    rng = random.Random(RANDOM_SEED)

    collision_rows = []

    for _, row in collisions.iterrows():

        key = pair_key(row["uei_1"], row["uei_2"])

        if key in selected:
            continue

        collision_rows.append((key, row))

    rng.shuffle(collision_rows)

    collision_count = min(
        COLLISION_SAMPLE_SIZE,
        len(collision_rows),
        SAMPLE_SIZE - len(selected_rows),
    )

    for key, row in collision_rows[:collision_count]:

        selected[key] = True

        selected_rows.append(
            make_pair_record(
                row["supplier_name_1"],
                row["uei_1"],
                row["normalized_name"],
                row["supplier_name_2"],
                row["uei_2"],
                row["normalized_name"],
                "Exact Name Collision",
                100.0,
                "Exact Name Collision",
            )
        )


    # --------------------------------------------------
    # 3. FIND HARD NEGATIVES
    # One shared distinctive token, excluded by blocking
    # --------------------------------------------------

    hard_negatives = []

    attempts = 0

    while (
        len(hard_negatives) < HARD_NEGATIVE_SIZE
        and attempts < MAX_RANDOM_ATTEMPTS
    ):

        attempts += 1

        index_a, index_b = rng.sample(
            range(len(records)),
            2
        )

        a = records[index_a]
        b = records[index_b]

        key = pair_key(
            a["recipient_uei"],
            b["recipient_uei"]
        )

        if key in selected:
            continue

        tokens_a = meaningful_tokens(a["recipient_name"])
        tokens_b = meaningful_tokens(b["recipient_name"])

        shared = tokens_a & tokens_b

        if len(shared) != 1:
            continue

        scores = calculate_similarity(
            a["recipient_name"],
            b["recipient_name"]
        )

        if scores is None:
            continue

        selected[key] = True

        hard_negatives.append(
            make_pair_record(
                a["recipient_name"],
                a["recipient_uei"],
                a["normalized_name"],
                b["recipient_name"],
                b["recipient_uei"],
                b["normalized_name"],
                "One-Token Hard Negative",
                scores["final_score"],
                scores["match_category"],
            )
        )

    selected_rows.extend(hard_negatives)


    # --------------------------------------------------
    # 4. SAMPLE UNRELATED PAIRS
    # Zero shared distinctive tokens
    # --------------------------------------------------

    random_negatives = []
    attempts = 0

    while (
        len(random_negatives) < RANDOM_NEGATIVE_SIZE
        and attempts < MAX_RANDOM_ATTEMPTS
    ):

        attempts += 1

        index_a, index_b = rng.sample(
            range(len(records)),
            2
        )

        a = records[index_a]
        b = records[index_b]

        key = pair_key(
            a["recipient_uei"],
            b["recipient_uei"]
        )

        if key in selected:
            continue

        tokens_a = meaningful_tokens(a["recipient_name"])
        tokens_b = meaningful_tokens(b["recipient_name"])

        if tokens_a & tokens_b:
            continue

        scores = calculate_similarity(
            a["recipient_name"],
            b["recipient_name"]
        )

        if scores is None:
            continue

        selected[key] = True

        random_negatives.append(
            make_pair_record(
                a["recipient_name"],
                a["recipient_uei"],
                a["normalized_name"],
                b["recipient_name"],
                b["recipient_uei"],
                b["normalized_name"],
                "Random Negative",
                scores["final_score"],
                scores["match_category"],
            )
        )

    selected_rows.extend(random_negatives)


    # --------------------------------------------------
    # 5. VALIDATE AND SAVE
    # --------------------------------------------------

    result = pd.DataFrame(selected_rows)

    if len(result) != SAMPLE_SIZE:
        raise ValueError(
            f"Could create only {len(result)} of "
            f"{SAMPLE_SIZE} required pairs. "
            "Check the available supplier data."
        )

    result.insert(
        0,
        "pair_id",
        [f"PAIR-{i:03d}" for i in range(1, len(result) + 1)]
    )

    result = result.sample(
        frac=1,
        random_state=RANDOM_SEED
    ).reset_index(drop=True)

    REPORT_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    result.to_csv(
        OUTPUT_FILE,
        index=False
    )

    print("\n" + "=" * 65)
    print("SUPPLIER EVALUATION SAMPLE CREATED")
    print("=" * 65)

    print("Total pairs:", len(result))
    print("Fuzzy candidates:", fuzzy_count)
    print("Exact collision sample:", collision_count)
    print("One-token hard negatives:", len(hard_negatives))
    print("Random negatives:", len(random_negatives))

    print("\nSample distribution:")
    print(result["sample_group"].value_counts().to_string())

    print("\nOutput:", OUTPUT_FILE)

    print("\nIMPORTANT:")
    print("Fill human_label with SAME or DIFFERENT.")
    print("Use reviewer_notes to explain uncertain cases.")
    print("Do not infer labels from algorithm scores.")

    return result


if __name__ == "__main__":
    create_sample(force="--force" in sys.argv[1:])
