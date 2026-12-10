"""
Human review decisions for supplier match pairs.

The matching pipeline only suggests pairs. A person decides whether each pair
is the same company. Those decisions are stored in a small CSV, separate from
the generated reports, so re-running the pipeline never erases them.

A pair is identified by its type ("candidate" or "collision") and its two UEIs.
The UEIs are sorted, so (A, B) and (B, A) are the same pair.
"""

import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd


PAIR_TYPES = ("candidate", "collision")

# Decision values stored in the file, and the status shown for each one.
DECISION_LABELS = {
    "same": "Confirmed Match",
    "different": "Not a Match",
}

# "pending" is accepted by save_decision() and removes any saved decision.
DECISIONS = (*DECISION_LABELS, "pending")

COLUMNS = ["pair_type", "pair_key", "uei_1", "uei_2", "decision", "note", "decided_at"]


def pair_key(uei_1, uei_2) -> str:
    """Order-independent key for a pair of UEIs."""
    first, second = sorted([str(uei_1 or "").strip(), str(uei_2 or "").strip()])
    return f"{first}|{second}"


def load_decisions(path: Path) -> pd.DataFrame:
    """Read saved decisions. Returns an empty table if nothing is saved yet."""
    path = Path(path)
    if not path.exists():
        return pd.DataFrame(columns=COLUMNS)

    df = pd.read_csv(path, dtype=str, keep_default_na=False)
    for column in COLUMNS:
        if column not in df.columns:
            df[column] = ""
    return df[COLUMNS]


def _write_atomically(df: pd.DataFrame, path: Path) -> None:
    """Write to a temporary file first, so a crash never leaves a half-written CSV."""
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, temp_name = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    os.close(handle)
    try:
        df.to_csv(temp_name, index=False)
        os.replace(temp_name, path)
    finally:
        if os.path.exists(temp_name):
            os.remove(temp_name)


def save_decision(
    path: Path,
    pair_type: str,
    uei_1: str,
    uei_2: str,
    decision: str,
    note: str = "",
) -> dict:
    """Save, replace or (with decision="pending") remove the decision for one pair."""
    if pair_type not in PAIR_TYPES:
        raise ValueError(f"pair_type must be one of {PAIR_TYPES}")
    if decision not in DECISIONS:
        raise ValueError(f"decision must be one of {DECISIONS}")
    if not str(uei_1 or "").strip() or not str(uei_2 or "").strip():
        raise ValueError("Both UEIs are required")

    path = Path(path)
    key = pair_key(uei_1, uei_2)
    df = load_decisions(path)
    df = df[~((df["pair_type"] == pair_type) & (df["pair_key"] == key))]

    record = {
        "pair_type": pair_type,
        "pair_key": key,
        "uei_1": str(uei_1).strip(),
        "uei_2": str(uei_2).strip(),
        "decision": decision,
        "note": (note or "").strip(),
        "decided_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }

    if decision != "pending":
        df = pd.concat([df, pd.DataFrame([record])], ignore_index=True)

    _write_atomically(df, path)
    return record


def apply_decisions(
    pairs: pd.DataFrame,
    decisions: pd.DataFrame,
    pair_type: str,
) -> pd.DataFrame:
    """
    Add the saved decision to each pair.

    Adds a "decision" column ("same", "different" or "pending") and a
    "decision_note" column. For decided pairs, "review_status" becomes
    "Confirmed Match" or "Not a Match". Pending pairs keep the status
    written by the pipeline.
    """
    result = pairs.copy()
    if result.empty:
        result["decision"] = pd.Series(dtype=str)
        result["decision_note"] = pd.Series(dtype=str)
        return result

    keys = [pair_key(a, b) for a, b in zip(result["uei_1"], result["uei_2"])]
    of_type = decisions[decisions["pair_type"] == pair_type]
    by_key = dict(zip(of_type["pair_key"], zip(of_type["decision"], of_type["note"])))

    result["decision"] = [by_key.get(k, ("pending", ""))[0] for k in keys]
    result["decision_note"] = [by_key.get(k, ("pending", ""))[1] for k in keys]

    if "review_status" not in result.columns:
        result["review_status"] = "Needs Human Review"
    decided = result["decision"].isin(list(DECISION_LABELS))
    result.loc[decided, "review_status"] = result.loc[decided, "decision"].map(DECISION_LABELS)
    return result


def filter_by_status(pairs: pd.DataFrame, status: str) -> pd.DataFrame:
    """Keep pairs by review state: "all", "pending", "reviewed", "same" or "different"."""
    if status == "pending":
        return pairs[pairs["decision"] == "pending"]
    if status == "reviewed":
        return pairs[pairs["decision"] != "pending"]
    if status in DECISION_LABELS:
        return pairs[pairs["decision"] == status]
    return pairs
