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

    Adds a "decision" column ("same", "different" or "pending"), plus
    "decision_note" and "decided_at" (UTC, ISO 8601) columns. For decided pairs, "review_status" becomes
    "Confirmed Match" or "Not a Match". Pending pairs keep the status
    written by the pipeline.
    """
    result = pairs.copy()
    if result.empty:
        result["decision"] = pd.Series(dtype=str)
        result["decision_note"] = pd.Series(dtype=str)
        result["decided_at"] = pd.Series(dtype=str)
        return result

    keys = [pair_key(a, b) for a, b in zip(result["uei_1"], result["uei_2"])]
    of_type = decisions[decisions["pair_type"] == pair_type]
    by_key = dict(zip(of_type["pair_key"], zip(of_type["decision"], of_type["note"], of_type["decided_at"])))
    undecided = ("pending", "", "")

    result["decision"] = [by_key.get(k, undecided)[0] for k in keys]
    result["decision_note"] = [by_key.get(k, undecided)[1] for k in keys]
    result["decided_at"] = [by_key.get(k, undecided)[2] for k in keys]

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


# Report columns copied next to each decision, so a decision can be shown
# with the supplier names and match details it was made on.
DETAIL_COLUMNS = [
    "supplier_name_1",
    "supplier_name_2",
    "normalized_name",
    "final_score",
    "match_category",
]

DECISION_LIST_COLUMNS = [
    "pair_type",
    "uei_1",
    "uei_2",
    *DETAIL_COLUMNS,
    "decision",
    "note",
    "decided_at",
    "in_report",
]


def list_decisions(
    decisions: pd.DataFrame,
    reports: dict,
    decision: str = "all",
    search: str = "",
) -> pd.DataFrame:
    """
    Every saved decision with its supplier details, newest first.

    reports maps a pair type ("candidate", "collision") to that report's pairs.
    decision keeps "all", "same" or "different". search matches supplier names
    and UEIs, case-insensitively. A decision whose pair is no longer in the
    report (for example after the pipeline is re-run) is still listed, with
    in_report set to False, so it can be found and undone.
    """
    if decision not in ("all", *DECISION_LABELS):
        raise ValueError(f"decision must be one of {('all', *DECISION_LABELS)}")

    rows = decisions[decisions["decision"].isin(list(DECISION_LABELS))].copy()
    if decision != "all":
        rows = rows[rows["decision"] == decision]

    details = {}
    for pair_type, report in reports.items():
        if report is None or report.empty:
            continue
        for record in report.to_dict(orient="records"):
            key = (pair_type, pair_key(record.get("uei_1"), record.get("uei_2")))
            details[key] = record

    listed = []
    for row in rows.to_dict(orient="records"):
        found = details.get((row["pair_type"], row["pair_key"]))
        item = {
            "pair_type": row["pair_type"],
            "uei_1": row["uei_1"],
            "uei_2": row["uei_2"],
            "decision": row["decision"],
            "note": row["note"],
            "decided_at": row["decided_at"],
            "in_report": found is not None,
        }
        for column in DETAIL_COLUMNS:
            value = (found or {}).get(column)
            item[column] = None if value is None or (isinstance(value, float) and pd.isna(value)) else value
        if found is not None:
            # Show the names in the same order as the report, even if the
            # decision was saved with the UEIs the other way round.
            item["uei_1"], item["uei_2"] = found.get("uei_1"), found.get("uei_2")
        listed.append(item)

    result = pd.DataFrame(listed, columns=DECISION_LIST_COLUMNS)

    needle = str(search or "").strip().lower()
    if needle and not result.empty:
        haystack = result[["supplier_name_1", "supplier_name_2", "normalized_name", "uei_1", "uei_2"]]
        hit = haystack.apply(
            lambda column: column.fillna("").astype(str).str.lower().str.contains(needle, regex=False)
        ).any(axis=1)
        result = result[hit]

    return result.sort_values("decided_at", ascending=False, kind="stable").reset_index(drop=True)
