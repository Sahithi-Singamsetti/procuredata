"""
Step 4-5: the TF-IDF + logistic regression model and its confidence levels.

TF-IDF turns each description into numbers: one number per word (and per
two-word phrase), high when the word is frequent in this description but
rare across all descriptions. Logistic regression then learns, for every
category, how much each word pushes a description towards it, and returns
a probability for every category. The highest probability is the answer;
its size is the model's confidence.
"""

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from description_cleaning import clean_description, is_usable


RANDOM_STATE = 42

# Regularisation strengths tried with 5-fold cross-validation on the
# training data only (bigger C = the model trusts individual words more).
C_OPTIONS = (1.0, 3.0, 10.0, 30.0)

# Confidence levels, chosen from cross-validated predictions on the
# TRAINING data (see choose_confidence_cutoffs and the README):
#   High   = probability >= HIGH_CONFIDENCE    (target: >= 90% correct)
#   Medium = probability >= MEDIUM_CONFIDENCE  (target: >= 70% correct)
#   Low    = everything else -> send to a person
HIGH_CONFIDENCE = 0.80
MEDIUM_CONFIDENCE = 0.55

HIGH_TARGET = 0.90
MEDIUM_TARGET = 0.70

HIGH = "High"
MEDIUM = "Medium"
LOW = "Low"
CONFIDENCE_LEVELS = (HIGH, MEDIUM, LOW)


def build_model(c=10.0):
    """An untrained TF-IDF + logistic regression pipeline."""

    return Pipeline(
        [
            (
                "tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),   # single words and two-word phrases
                    min_df=2,             # ignore words seen only once
                    sublinear_tf=True,    # 10 mentions are not 10x as strong
                ),
            ),
            (
                "logreg",
                LogisticRegression(
                    C=c,
                    max_iter=3000,
                    class_weight="balanced",  # small categories count too
                ),
            ),
        ]
    )


def predict_with_confidence(model, texts):
    """
    Predicted category, its probability and the confidence level for each
    text. Returns three lists of equal length.
    """

    probabilities = model.predict_proba(list(texts))
    classes = model.classes_
    best = probabilities.argmax(axis=1)

    predicted = [classes[index] for index in best]
    confidence = [float(probabilities[row, index]) for row, index in enumerate(best)]
    levels = [confidence_level(value) for value in confidence]

    return predicted, confidence, levels


def confidence_level(probability, high=HIGH_CONFIDENCE, medium=MEDIUM_CONFIDENCE):
    """Turn a probability (0-1) into High / Medium / Low."""

    if probability >= high:
        return HIGH

    if probability >= medium:
        return MEDIUM

    return LOW


def choose_confidence_cutoffs(confidence, correct, step=0.05):
    """
    Find cut-offs from (probability, was-it-right) pairs.

    High cut-off   = the lowest probability where every answer at or above
                     it is right at least HIGH_TARGET of the time.
    Medium cut-off = the lowest probability where the band between it and
                     the High cut-off is right at least MEDIUM_TARGET of
                     the time.

    Returns (high_cutoff, medium_cutoff, sweep_rows). Each sweep row holds
    one threshold with how many answers are at or above it and how often
    they are right.
    """

    confidence = np.asarray(confidence, dtype=float)
    correct = np.asarray(correct, dtype=bool)

    thresholds = np.round(np.arange(0.0, 1.0 + 1e-9, step), 2)
    rows = []

    for threshold in thresholds:
        mask = confidence >= threshold
        count = int(mask.sum())
        rows.append(
            {
                "threshold": float(threshold),
                "answers_at_or_above": count,
                "share_of_answers": count / len(confidence) if len(confidence) else 0.0,
                "accuracy_at_or_above": float(correct[mask].mean()) if count else None,
            }
        )

    high = next(
        (
            row["threshold"]
            for row in rows
            if row["accuracy_at_or_above"] is not None
            and row["accuracy_at_or_above"] >= HIGH_TARGET
        ),
        1.0,
    )

    # Medium: the lowest threshold where the whole band [threshold, high)
    # is still right at least MEDIUM_TARGET of the time.
    medium = high

    for threshold in thresholds:
        if threshold >= high:
            break

        band = (confidence >= threshold) & (confidence < high)

        if band.sum() and correct[band].mean() >= MEDIUM_TARGET:
            medium = float(threshold)
            break

    return float(high), float(medium), rows


def top_words(model, text, category, count=3):
    """
    The words in ``text`` that pushed the model hardest towards ``category``.
    Used to explain mistakes in plain language.
    """

    vectorizer = model.named_steps["tfidf"]
    logreg = model.named_steps["logreg"]

    row = vectorizer.transform([text])

    if row.nnz == 0:
        return []

    class_index = list(logreg.classes_).index(category)

    if len(logreg.classes_) == 2:
        # With two classes there is one row of weights, for the second class.
        weights = logreg.coef_[0] if class_index == 1 else -logreg.coef_[0]
    else:
        weights = logreg.coef_[class_index]
    vocabulary = vectorizer.get_feature_names_out()

    contributions = [
        (vocabulary[index], value * weights[index])
        for index, value in zip(row.indices, row.data)
    ]
    contributions.sort(key=lambda pair: pair[1], reverse=True)

    return [word.lower() for word, score in contributions[:count] if score > 0]


def classify_descriptions(
    model,
    descriptions,
    high=HIGH_CONFIDENCE,
    medium=MEDIUM_CONFIDENCE,
    alternatives=2,
):
    """
    Classify raw descriptions for the app. One dict per description:

      description  the text as given
      category     the predicted category (None when too short to classify)
      confidence   its probability, 0-1
      level        High / Medium / Low
      words        the words that pushed the model towards the category
      alternatives the next most likely categories with their probability

    Descriptions with fewer than two meaningful words after cleaning are
    not guessed at: they come back with category None and level Low.
    """

    descriptions = ["" if text is None else str(text) for text in descriptions]
    cleaned = [clean_description(text) for text in descriptions]
    usable = [index for index, text in enumerate(cleaned) if is_usable(text)]

    results = [
        {
            "description": text,
            "category": None,
            "confidence": 0.0,
            "level": LOW,
            "words": [],
            "alternatives": [],
        }
        for text in descriptions
    ]

    if not usable:
        return results

    probabilities = model.predict_proba([cleaned[index] for index in usable])
    classes = list(model.classes_)

    for row, index in enumerate(usable):
        order = np.argsort(probabilities[row])[::-1]
        best = order[0]
        category = classes[best]
        confidence = float(probabilities[row, best])

        results[index].update(
            category=category,
            confidence=round(confidence, 4),
            level=confidence_level(confidence, high, medium),
            words=top_words(model, cleaned[index], category),
            alternatives=[
                {
                    "category": classes[other],
                    "confidence": round(float(probabilities[row, other]), 4),
                }
                for other in order[1 : alternatives + 1]
            ],
        )

    return results
