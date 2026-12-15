"""
Bonus: compare the TF-IDF model with sentence embeddings on accuracy,
speed and cost.

Uses exactly the same labelled set and 80/20 split as classify_products.py
(run that first). Four approaches are compared on the same 1,705 test
descriptions:

  1. Keyword rules                       (the baseline)
  2. TF-IDF + logistic regression        (the model the app uses)
  3. Embeddings + logistic regression    (BAAI/bge-small-en-v1.5 via fastembed)
  4. TF-IDF + embeddings combined        (both feature sets in one model)

As before, every setting (the strength C) is chosen by 5-fold
cross-validation on the training data; the test set is used once.

Writes:
  reports/product_model_comparison.csv               one row per approach
  reports/product_model_comparison_by_category.csv   accuracy per category

Run from the project root (the first run downloads the ~65 MB model):
    python modules/05_product_classification/compare_embeddings.py
"""

from pathlib import Path
import io
import sys
import time

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.pipeline import Pipeline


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
)
from embeddings import (  # noqa: E402
    EMBEDDING_MODEL,
    embed_texts,
    folder_size_mb,
    load_embedder,
    prepare_embedding_text,
)
from product_categories import CATEGORIES  # noqa: E402


LABELLED_FILE = MODULE_DIR / "data" / "processed" / "labelled_descriptions.csv"
EMBEDDING_FILE = MODULE_DIR / "data" / "processed" / "description_embeddings.npz"
CACHE_DIR = MODULE_DIR / "models" / "fastembed_cache"
REPORT_DIR = MODULE_DIR / "reports"
METRICS_FILE = REPORT_DIR / "product_classification_metrics.csv"

COMPARISON_FILE = REPORT_DIR / "product_model_comparison.csv"
BY_CATEGORY_FILE = REPORT_DIR / "product_model_comparison_by_category.csv"

CV_FOLDS = 5

KEYWORDS = "Keyword rules"
TFIDF = "TF-IDF"
EMBEDDINGS = "Embeddings"
COMBINED = "TF-IDF + embeddings"


# --------------------------------------------------
# Helpers
# --------------------------------------------------

def embedding_columns(width):
    return [f"e{index}" for index in range(width)]


def with_embeddings(frame, vectors):
    """The text column plus one column per embedding number."""

    columns = embedding_columns(vectors.shape[1])
    return pd.concat(
        [frame[["text"]].reset_index(drop=True), pd.DataFrame(vectors, columns=columns)],
        axis=1,
    )


def build_embedding_model(c):
    return LogisticRegression(C=c, max_iter=3000, class_weight="balanced")


def build_combined_model(c, width):
    features = ColumnTransformer(
        [
            ("tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True), "text"),
            ("embeddings", "passthrough", embedding_columns(width)),
        ]
    )
    return Pipeline([("features", features), ("logreg", build_embedding_model(c))])


def pick_c(make_model, features, labels, folds, options=C_OPTIONS):
    # n_jobs=-1: the 5 folds train at the same time, one per CPU core.
    scores = {
        c: cross_val_score(make_model(c), features, labels, cv=folds, scoring="accuracy", n_jobs=-1).mean()
        for c in options
    }
    for c, value in scores.items():
        print(f"        C = {c:>4}: cross-validated training accuracy {value:.1%}")
    best = max(scores, key=scores.get)
    return best, scores[best]


def model_size_mb(model):
    buffer = io.BytesIO()
    joblib.dump(model, buffer)
    return buffer.tell() / (1024 * 1024)


def score(name, actual, predicted, confidence, train_seconds, predict_ms, size_mb, cv_accuracy, notes):
    actual = np.asarray(actual)
    predicted = np.asarray(predicted)
    correct = actual == predicted
    row = {
        "approach": name,
        "test_accuracy": correct.mean(),
        "macro_f1": f1_score(actual, predicted, average="macro"),
        "cv_accuracy": cv_accuracy,
    }

    if confidence is None:
        row.update(high_share=None, high_accuracy=None, low_share=None, low_accuracy=None)
    else:
        confidence = np.asarray(confidence)
        high = confidence >= HIGH_CONFIDENCE
        low = confidence < MEDIUM_CONFIDENCE
        row.update(
            high_share=high.mean(),
            high_accuracy=correct[high].mean() if high.any() else None,
            low_share=low.mean(),
            low_accuracy=correct[low].mean() if low.any() else None,
        )

    row.update(
        train_seconds=train_seconds,
        predict_ms_per_item=predict_ms,
        model_size_mb=size_mb,
        cost="Free: runs on your computer",
        notes=notes,
    )
    return row


def load_or_embed(data):
    """Embeddings for every description, cached so reruns are fast."""

    texts = data["description"].map(prepare_embedding_text).tolist()

    if EMBEDDING_FILE.exists():
        cached = np.load(EMBEDDING_FILE, allow_pickle=False)
        if list(cached["award_ids"]) == data["award_id_piid"].astype(str).tolist():
            print("        using cached embeddings")
            return cached["vectors"], float(cached["seconds"])

    embedder = load_embedder(CACHE_DIR)
    print(f"        embedding {len(texts):,} descriptions with {EMBEDDING_MODEL} …")
    vectors, seconds = embed_texts(embedder, texts)

    EMBEDDING_FILE.parent.mkdir(parents=True, exist_ok=True)
    np.savez(
        EMBEDDING_FILE,
        vectors=vectors,
        award_ids=np.array(data["award_id_piid"].astype(str).tolist()),
        seconds=seconds,
    )
    return vectors, seconds


# --------------------------------------------------
# MAIN
# --------------------------------------------------

def main():
    if not LABELLED_FILE.exists():
        raise FileNotFoundError("Run classify_products.py first: it builds the labelled set and the split.")

    data = pd.read_csv(LABELLED_FILE, dtype={"award_id_piid": str})
    metrics = pd.read_csv(METRICS_FILE).set_index("metric")["value"]
    folds = StratifiedKFold(n_splits=CV_FOLDS, shuffle=True, random_state=RANDOM_STATE)

    print(f"Comparing on {int((data['split'] == 'test').sum()):,} test descriptions (same split as the main script)")

    # Embeddings for everything (each description is embedded on its own,
    # so embedding the test set here does not leak anything into training).
    print("Step 1: embeddings")
    vectors, embed_seconds = load_or_embed(data)
    embed_ms = embed_seconds / len(data) * 1000
    print(f"        {vectors.shape[1]} numbers per description, {embed_ms:.1f} ms per description")

    train_mask = (data["split"] == "train").to_numpy()
    test_mask = ~train_mask
    train, test = data[train_mask], data[test_mask]
    y_train, y_test = train["category"].to_numpy(), test["category"].to_numpy()
    e_train, e_test = vectors[train_mask], vectors[test_mask]

    rows = []
    by_category = pd.DataFrame({"category": CATEGORIES})

    def add_category_accuracy(name, predicted):
        frame = pd.DataFrame({"actual": y_test, "predicted": predicted})
        accuracy = frame.assign(right=frame["actual"] == frame["predicted"]).groupby("actual")["right"].mean()
        by_category[name] = by_category["category"].map(accuracy)

    # 1. Keyword rules (already measured by classify_products.py).
    predictions = pd.read_csv(REPORT_DIR / "product_test_predictions.csv", dtype={"award_id_piid": str})
    predictions = predictions.set_index("award_id_piid").loc[test["award_id_piid"]]
    rows.append(
        score(KEYWORDS, y_test, predictions["baseline"], None, 0.0, None, 0.0, None,
              "Hand-written word lists; no learning")
    )
    add_category_accuracy(KEYWORDS, predictions["baseline"].to_numpy())

    # 2. TF-IDF + logistic regression (the app's model).
    print("Step 2: TF-IDF + logistic regression")
    c = float(metrics["model_c"])
    started = time.perf_counter()
    tfidf = build_model(c).fit(train["text"], y_train)
    train_seconds = time.perf_counter() - started
    started = time.perf_counter()
    probabilities = tfidf.predict_proba(test["text"])
    predict_ms = (time.perf_counter() - started) / len(test) * 1000
    predicted = tfidf.classes_[probabilities.argmax(axis=1)]
    rows.append(
        score(TFIDF, y_test, predicted, probabilities.max(axis=1), train_seconds, predict_ms,
              model_size_mb(tfidf), float(metrics["model_cv_accuracy"]),
              "Counts exact words and two-word phrases")
    )
    add_category_accuracy(TFIDF, predicted)

    # 3. Embeddings + logistic regression.
    print("Step 3: embeddings + logistic regression")
    best_c, cv_accuracy = pick_c(build_embedding_model, e_train, y_train, folds)
    started = time.perf_counter()
    embedding_model = build_embedding_model(best_c).fit(e_train, y_train)
    train_seconds = time.perf_counter() - started + embed_ms * len(train) / 1000
    started = time.perf_counter()
    probabilities = embedding_model.predict_proba(e_test)
    predict_ms = (time.perf_counter() - started) / len(test) * 1000 + embed_ms
    predicted = embedding_model.classes_[probabilities.argmax(axis=1)]
    rows.append(
        score(EMBEDDINGS, y_test, predicted, probabilities.max(axis=1), train_seconds, predict_ms,
              folder_size_mb(CACHE_DIR) + model_size_mb(embedding_model), cv_accuracy,
              f"{EMBEDDING_MODEL} meaning vectors (C = {best_c})")
    )
    add_category_accuracy(EMBEDDINGS, predicted)

    # 4. Both feature sets in one model.
    print("Step 4: TF-IDF + embeddings combined")
    x_train, x_test = with_embeddings(train, e_train), with_embeddings(test, e_test)
    width = vectors.shape[1]
    # The slowest model, so only the two strengths that won before are tried.
    best_c, cv_accuracy = pick_c(lambda c: build_combined_model(c, width), x_train, y_train, folds, options=(3.0, 10.0))
    started = time.perf_counter()
    combined = build_combined_model(best_c, width).fit(x_train, y_train)
    train_seconds = time.perf_counter() - started + embed_ms * len(train) / 1000
    started = time.perf_counter()
    probabilities = combined.predict_proba(x_test)
    predict_ms = (time.perf_counter() - started) / len(test) * 1000 + embed_ms
    predicted = combined.classes_[probabilities.argmax(axis=1)]
    rows.append(
        score(COMBINED, y_test, predicted, probabilities.max(axis=1), train_seconds, predict_ms,
              folder_size_mb(CACHE_DIR) + model_size_mb(combined), cv_accuracy,
              f"Words and meaning together (C = {best_c})")
    )
    add_category_accuracy(COMBINED, predicted)

    comparison = pd.DataFrame(rows)
    comparison.round(4).to_csv(COMPARISON_FILE, index=False)
    by_category.round(4).to_csv(BY_CATEGORY_FILE, index=False)

    print()
    for row in comparison.itertuples():
        high = "" if pd.isna(row.high_accuracy) else f", High right {row.high_accuracy:.1%} ({row.high_share:.0%} of answers)"
        speed = "" if pd.isna(row.predict_ms_per_item) else f", {row.predict_ms_per_item:.2f} ms each"
        print(f"{row.approach:<22} accuracy {row.test_accuracy:.1%}{high}{speed}")

    print(f"\nReports written to {REPORT_DIR.relative_to(PROJECT_ROOT)}")


if __name__ == "__main__":
    main()
