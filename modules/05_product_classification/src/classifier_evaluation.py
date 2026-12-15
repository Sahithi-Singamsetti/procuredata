"""
Judge the classifiers honestly: accuracy overall and per category, how
often each confidence level is right, which categories get mixed up, and
example mistakes with a plain-language reason.
"""

import pandas as pd

from classifier import CONFIDENCE_LEVELS


def accuracy(actual, predicted):
    """Share of items where the prediction equals the right answer."""

    actual = list(actual)
    predicted = list(predicted)

    if not actual:
        return None

    return sum(a == p for a, p in zip(actual, predicted)) / len(actual)


def category_table(actual, baseline, model, categories):
    """
    One row per category, for the test set:
      items              how many test descriptions truly belong to it
      baseline_accuracy  share of them the keyword rules got right (recall)
      model_accuracy     share of them the model got right (recall)
      model_precision    when the model says this category, how often it is right
    """

    frame = pd.DataFrame(
        {"actual": list(actual), "baseline": list(baseline), "model": list(model)}
    )
    rows = []

    for category in categories:
        truly = frame[frame["actual"] == category]
        said = frame[frame["model"] == category]

        rows.append(
            {
                "category": category,
                "items": len(truly),
                "baseline_accuracy": (truly["baseline"] == category).mean() if len(truly) else None,
                "model_accuracy": (truly["model"] == category).mean() if len(truly) else None,
                "model_precision": (said["actual"] == category).mean() if len(said) else None,
            }
        )

    return pd.DataFrame(rows)


def confidence_table(levels, correct, high_cutoff, medium_cutoff):
    """How many answers fall in each confidence level and how often each is right."""

    frame = pd.DataFrame({"level": list(levels), "correct": list(correct)})
    ranges = {
        "High": f">= {high_cutoff:.0%}",
        "Medium": f"{medium_cutoff:.0%} - {high_cutoff:.0%}",
        "Low": f"< {medium_cutoff:.0%}",
    }
    rows = []

    for level in CONFIDENCE_LEVELS:
        part = frame[frame["level"] == level]
        rows.append(
            {
                "level": level,
                "probability": ranges[level],
                "answers": len(part),
                "share_of_answers": len(part) / len(frame) if len(frame) else 0.0,
                "accuracy": part["correct"].mean() if len(part) else None,
            }
        )

    return pd.DataFrame(rows)


def confusion_pairs(actual, predicted):
    """
    Every (right answer, predicted answer) pair that is a mistake, with how
    often it happens and what share of that category it takes. Sorted with
    the most common mix-up first.
    """

    frame = pd.DataFrame({"actual": list(actual), "predicted": list(predicted)})
    totals = frame["actual"].value_counts()
    wrong = frame[frame["actual"] != frame["predicted"]]

    if wrong.empty:
        return pd.DataFrame(columns=["actual", "predicted", "mistakes", "share_of_actual"])

    pairs = wrong.groupby(["actual", "predicted"]).size().reset_index(name="mistakes")
    pairs["share_of_actual"] = pairs["mistakes"] / pairs["actual"].map(totals)

    return pairs.sort_values(
        ["mistakes", "actual", "predicted"], ascending=[False, True, True]
    ).reset_index(drop=True)


def explain_mistake(predicted, actual, words, code, code_name):
    """One sentence on why the model picked the wrong category."""

    if words:
        quoted = ", ".join(f'"{word}"' for word in words)
        lead = f"Words like {quoted} point to {predicted}"
    else:
        lead = f"No strong words, so the model leaned to {predicted}"

    return f"{lead}, but the official code {code} ({str(code_name).title()}) is {actual}."


def pick_example_mistakes(mistakes, count=10):
    """
    ``count`` example mistakes that show the main problems: one from each of
    the most common mix-ups, taking the most confident wrong answer each
    time (confident mistakes teach the most). Expects columns actual,
    predicted and confidence.
    """

    if mistakes.empty:
        return mistakes

    ordered = mistakes.sort_values("confidence", ascending=False)
    pair_order = (
        mistakes.groupby(["actual", "predicted"]).size().sort_values(ascending=False).index
    )

    picks = []

    for actual, predicted in pair_order:
        match = ordered[(ordered["actual"] == actual) & (ordered["predicted"] == predicted)]
        picks.append(match.index[0])

        if len(picks) == count:
            break

    return mistakes.loc[picks].reset_index(drop=True)
