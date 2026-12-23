"""
Score both methods on the 20 new files (see new_test_files.py).

Run: python modules/03_column_mapper/src/evaluate_new_files.py
Output: results/new_test_results.csv, results/new_test_summary.csv
"""

from pathlib import Path

import pandas as pd

from map_columns import map_columns
from map_columns_rule_based import map_columns_rule_based
from new_test_files import ANSWER_KEY, DATA_DIR


RESULTS_DIR = Path(__file__).resolve().parents[1] / "results"


def main():
    key = pd.read_csv(ANSWER_KEY, keep_default_na=False)
    rows = []

    for method, mapper in (("Original", map_columns), ("Rule-based", map_columns_rule_based)):
        for file_name, answers in key.groupby("file_name"):
            right = dict(zip(answers["original_header"], answers["standard_field"]))
            for found in mapper(DATA_DIR / file_name).to_dict("records"):
                field = found["standard_field"] if found["status"] == "matched" else ""
                actual = right[found["original_header"]]
                rows.append({
                    "method": method, "file_name": file_name, "original_header": found["original_header"],
                    "actual_field": actual, "predicted_field": field, "score": found["score"],
                    "status": found["status"], "correct": field == actual,
                })

    results = pd.DataFrame(rows)
    results.to_csv(RESULTS_DIR / "new_test_results.csv", index=False)

    summary = []
    for method, part in results.groupby("method", sort=False):
        fields, others = part[part["actual_field"] != ""], part[part["actual_field"] == ""]
        summary.append({
            "method": method,
            "headers": len(fields),
            "mapped_correctly": int(fields["correct"].sum()),
            "mapped_wrong": int(((fields["predicted_field"] != "") & ~fields["correct"]).sum()),
            "needs_review": int((fields["predicted_field"] == "").sum()),
            "share_correct": round(fields["correct"].mean(), 4),
            "other_columns": len(others),
            "other_columns_wrongly_mapped": int((~others["correct"]).sum()),
        })
    summary = pd.DataFrame(summary)
    summary.to_csv(RESULTS_DIR / "new_test_summary.csv", index=False)
    print(summary.set_index("method").T.to_string())


if __name__ == "__main__":
    main()
