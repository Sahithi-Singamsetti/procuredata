"""
Module 5: put each purchase description into the right category, with a
confidence level, and judge the result honestly.

Steps (from the project brief):
  1. Build a labelled set: one description per NASA contract, with the
     category of its official product code (the right answer).
  2. Split 80% training / 20% test. The test set is never used for
     training or for choosing settings.
  3. Baseline: keyword rules. Measure the accuracy.
  4. Model: TF-IDF + logistic regression. Measure the accuracy.
  5. Turn probabilities into High / Medium / Low confidence; the cut-offs
     come from cross-validation on the training data.
  6. Look at the mistakes: which categories get mixed up, and why.

Reads the USAspending file used by Module 1 (data/raw/spend_analytics/) and
writes:

  data/processed/labelled_descriptions.csv   the labelled set, with its split
  models/product_classifier.joblib           the trained model (git-ignored)
  reports/product_classification_metrics.csv headline numbers
  reports/product_category_accuracy.csv      accuracy by category
  reports/product_confidence_levels.csv      how often each level is right (test)
  reports/product_confidence_cutoffs.csv     the training sweep behind the cut-offs
  reports/product_confusion_pairs.csv        which categories get mixed up
  reports/product_classification_mistakes.csv every test mistake, with the reason
  reports/product_example_mistakes.csv       10 example mistakes
  reports/product_test_predictions.csv       every test prediction

Run from the project root:
    python modules/05_product_classification/classify_products.py
"""

from pathlib import Path
import sys
import time

import joblib
import pandas as pd
from sklearn.model_selection import (
    StratifiedKFold,
    cross_val_predict,
    cross_val_score,
    train_test_split,
)


PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODULE_DIR = PROJECT_ROOT / "modules" / "05_product_classification"
SRC_DIR = MODULE_DIR / "src"

if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from classifier import (  # noqa: E402
    C_OPTIONS,
    HIGH_CONFIDENCE,
    MEDIUM_CONFIDENCE,
    RANDOM_STATE,
    build_model,
    choose_confidence_cutoffs,
    predict_with_confidence,
    top_words,
)
from classifier_evaluation import (  # noqa: E402
    accuracy,
    category_table,
    confidence_table,
    confusion_pairs,
    explain_mistake,
    pick_example_mistakes,
)
from description_cleaning import clean_description, is_usable  # noqa: E402
from keyword_baseline import predict_keyword  # noqa: E402
from product_categories import CATEGORIES, category_for_code  # noqa: E402


RAW_DIR = PROJECT_ROOT / "data" / "raw" / "spend_analytics"
RAW_PATTERN = "All_Contracts_PrimeTransactions_*.csv"

PROCESSED_FILE = MODULE_DIR / "data" / "processed" / "labelled_descriptions.csv"
MODEL_FILE = MODULE_DIR / "models" / "product_classifier.joblib"
REPORT_DIR = MODULE_DIR / "reports"

METRICS_FILE = REPORT_DIR / "product_classification_metrics.csv"
CATEGORY_FILE = REPORT_DIR / "product_category_accuracy.csv"
LEVELS_FILE = REPORT_DIR / "product_confidence_levels.csv"
CUTOFFS_FILE = REPORT_DIR / "product_confidence_cutoffs.csv"
CONFUSION_FILE = REPORT_DIR / "product_confusion_pairs.csv"
MISTAKES_FILE = REPORT_DIR / "product_classification_mistakes.csv"
EXAMPLES_FILE = REPORT_DIR / "product_example_mistakes.csv"
PREDICTIONS_FILE = REPORT_DIR / "product_test_predictions.csv"

TEST_SHARE = 0.20
CV_FOLDS = 5

RAW_COLUMNS = [
    "award_id_piid",
    "prime_award_base_transaction_description",
    "product_or_service_code",
    "product_or_service_code_description",
]


# --------------------------------------------------
# STEP 1: LABELLED SET
# --------------------------------------------------

def find_raw_file():
    files = sorted(RAW_DIR.glob(RAW_PATTERN))

    if not files:
        raise FileNotFoundError(
            f"No USAspending file in {RAW_DIR}. Download it as described in "
            "modules/01_spend_analytics/README.md."
        )

    return files[-1]


def build_labelled_set(raw_file):
    """
    One row per contract (award): its base description, the most common
    product code across its transactions and that code's category.

    Descriptions that become too short after cleaning are dropped, and
    identical cleaned descriptions are kept once (with their most common
    category), so the same text can never be in both training and test.
    """

    raw = pd.read_csv(raw_file, usecols=RAW_COLUMNS, dtype=str, low_memory=False)
    raw = raw.dropna(subset=["award_id_piid", "product_or_service_code"])

    awards = (
        raw.groupby("award_id_piid")
        .agg(
            description=("prime_award_base_transaction_description", "first"),
            code=("product_or_service_code", lambda codes: codes.mode().iloc[0]),
        )
        .reset_index()
    )

    code_names = (
        raw.drop_duplicates("product_or_service_code")
        .set_index("product_or_service_code")["product_or_service_code_description"]
    )
    awards["code_name"] = awards["code"].map(code_names)
    awards["category"] = awards["code"].map(category_for_code)
    awards["text"] = awards["description"].map(clean_description)

    counts = {"contracts": len(awards)}

    awards = awards[awards["text"].map(is_usable) & awards["category"].notna()]
    counts["usable"] = len(awards)

    # Duplicate texts: keep one row, labelled with the most common category.
    awards = awards.assign(
        _label_count=awards.groupby(["text", "category"])["text"].transform("size")
    )
    awards = (
        awards.sort_values(["text", "_label_count", "award_id_piid"], ascending=[True, False, True])
        .drop_duplicates("text")
        .drop(columns="_label_count")
        .reset_index(drop=True)
    )
    counts["unique_texts"] = len(awards)

    return awards, counts


# --------------------------------------------------
# MAIN
# --------------------------------------------------

def main():
    raw_file = find_raw_file()
    print(f"Reading {raw_file.name}")

    data, counts = build_labelled_set(raw_file)
    print(
        f"Step 1: {counts['contracts']:,} contracts -> {counts['usable']:,} with a usable "
        f"description -> {counts['unique_texts']:,} unique descriptions, "
        f"{data['category'].nunique()} categories"
    )

    # STEP 2: 80 / 20 split, keeping each category's share the same in both.
    train, test = train_test_split(
        data,
        test_size=TEST_SHARE,
        stratify=data["category"],
        random_state=RANDOM_STATE,
    )
    train = train.copy()
    test = test.copy()
    data["split"] = "train"
    data.loc[test.index, "split"] = "test"
    print(f"Step 2: {len(train):,} training / {len(test):,} test descriptions")

    PROCESSED_FILE.parent.mkdir(parents=True, exist_ok=True)
    data.to_csv(PROCESSED_FILE, index=False)

    # STEP 3: keyword baseline.
    most_common = train["category"].value_counts().idxmax()
    test["baseline"] = test["text"].map(lambda text: predict_keyword(text, most_common))
    train_baseline = train["text"].map(lambda text: predict_keyword(text, most_common))
    baseline_accuracy = accuracy(test["category"], test["baseline"])
    print(f"Step 3: keyword baseline accuracy on test = {baseline_accuracy:.1%}")

    # STEP 4: model. Pick C with cross-validation on the training data only.
    folds = StratifiedKFold(n_splits=CV_FOLDS, shuffle=True, random_state=RANDOM_STATE)
    cv_scores = {}

    for c in C_OPTIONS:
        cv_scores[c] = cross_val_score(
            build_model(c), train["text"], train["category"], cv=folds, scoring="accuracy"
        ).mean()
        print(f"        C = {c:>4}: cross-validated training accuracy {cv_scores[c]:.1%}")

    best_c = max(cv_scores, key=cv_scores.get)

    started = time.perf_counter()
    model = build_model(best_c).fit(train["text"], train["category"])
    train_seconds = time.perf_counter() - started

    started = time.perf_counter()
    predicted, confidence, levels = predict_with_confidence(model, test["text"])
    predict_ms = (time.perf_counter() - started) / len(test) * 1000

    test["predicted"] = predicted
    test["confidence"] = confidence
    test["level"] = levels
    test["correct"] = test["predicted"] == test["category"]
    model_accuracy = test["correct"].mean()
    print(f"Step 4: model accuracy on test = {model_accuracy:.1%} (C = {best_c})")

    # STEP 5: confidence cut-offs from cross-validated TRAINING predictions.
    cv_probabilities = cross_val_predict(
        build_model(best_c), train["text"], train["category"], cv=folds, method="predict_proba"
    )
    classes = sorted(train["category"].unique())
    cv_best = cv_probabilities.argmax(axis=1)
    cv_confidence = cv_probabilities.max(axis=1)
    cv_correct = [classes[index] == actual for index, actual in zip(cv_best, train["category"])]

    suggested_high, suggested_medium, sweep = choose_confidence_cutoffs(cv_confidence, cv_correct)
    print(
        f"Step 5: training data suggests High >= {suggested_high:.0%}, "
        f"Medium >= {suggested_medium:.0%} (in use: {HIGH_CONFIDENCE:.0%} / {MEDIUM_CONFIDENCE:.0%})"
    )

    if (suggested_high, suggested_medium) != (HIGH_CONFIDENCE, MEDIUM_CONFIDENCE):
        print("        NOTE: update HIGH_CONFIDENCE / MEDIUM_CONFIDENCE in src/classifier.py")

    levels_table = confidence_table(test["level"], test["correct"], HIGH_CONFIDENCE, MEDIUM_CONFIDENCE)

    for row in levels_table.itertuples():
        right = "-" if pd.isna(row.accuracy) else f"{row.accuracy:.1%}"
        print(f"        {row.level:<6} {row.answers:>5} answers, right {right}")

    # STEP 6: mistakes.
    mistakes = test[~test["correct"]].copy()
    mistakes["model_words"] = [
        ", ".join(top_words(model, text, category))
        for text, category in zip(mistakes["text"], mistakes["predicted"])
    ]
    mistakes["reason"] = [
        explain_mistake(pred, actual, words.split(", ") if words else [], code, name)
        for pred, actual, words, code, name in zip(
            mistakes["predicted"],
            mistakes["category"],
            mistakes["model_words"],
            mistakes["code"],
            mistakes["code_name"],
        )
    ]
    mistakes = mistakes.rename(columns={"category": "actual"})
    pairs = confusion_pairs(test["category"], test["predicted"])
    examples = pick_example_mistakes(mistakes)

    print(f"Step 6: {len(mistakes)} mistakes; most common mix-ups:")
    for row in pairs.head(5).itertuples():
        print(f"        {row.actual} -> {row.predicted}: {row.mistakes}")

    # REPORTS
    REPORT_DIR.mkdir(parents=True, exist_ok=True)

    metrics = pd.DataFrame(
        [
            ("contracts", counts["contracts"]),
            ("usable_descriptions", counts["usable"]),
            ("unique_descriptions", counts["unique_texts"]),
            ("categories", data["category"].nunique()),
            ("training_items", len(train)),
            ("test_items", len(test)),
            ("baseline_accuracy", round(baseline_accuracy, 4)),
            ("baseline_training_accuracy", round(accuracy(train["category"], train_baseline), 4)),
            ("model_accuracy", round(model_accuracy, 4)),
            ("model_cv_accuracy", round(cv_scores[best_c], 4)),
            ("model_c", best_c),
            ("high_confidence_cutoff", HIGH_CONFIDENCE),
            ("medium_confidence_cutoff", MEDIUM_CONFIDENCE),
            ("train_seconds", round(train_seconds, 2)),
            ("predict_ms_per_item", round(predict_ms, 3)),
        ],
        columns=["metric", "value"],
    )
    metrics.to_csv(METRICS_FILE, index=False)

    category_table(test["category"], test["baseline"], test["predicted"], CATEGORIES).round(4).to_csv(
        CATEGORY_FILE, index=False
    )
    levels_table.round(4).to_csv(LEVELS_FILE, index=False)
    pd.DataFrame(sweep).round(4).to_csv(CUTOFFS_FILE, index=False)
    pairs.round(4).to_csv(CONFUSION_FILE, index=False)

    mistake_columns = [
        "award_id_piid", "description", "code", "code_name", "actual",
        "predicted", "confidence", "level", "model_words", "reason",
    ]
    mistakes.sort_values("confidence", ascending=False)[mistake_columns].round(4).to_csv(
        MISTAKES_FILE, index=False
    )
    examples[mistake_columns].round(4).to_csv(EXAMPLES_FILE, index=False)

    test.rename(columns={"category": "actual"})[
        ["award_id_piid", "description", "code", "code_name", "actual",
         "baseline", "predicted", "confidence", "level", "correct"]
    ].round(4).to_csv(PREDICTIONS_FILE, index=False)

    MODEL_FILE.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "model": model,
            "high_confidence": HIGH_CONFIDENCE,
            "medium_confidence": MEDIUM_CONFIDENCE,
            "categories": CATEGORIES,
        },
        MODEL_FILE,
    )

    print(f"Reports written to {REPORT_DIR.relative_to(PROJECT_ROOT)}")


if __name__ == "__main__":
    main()
