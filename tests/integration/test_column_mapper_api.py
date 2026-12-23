"""Column Mapper endpoints, called directly (no HTTP server needed)."""

from backend.app.routers import column_mapper as api


def test_results_match_the_reported_scores():
    result = api.get_results()

    assert result["first"]["rules"] == {"headers": 160, "right": 152, "wrong": 0, "review": 8}
    assert result["new"]["rules"] == {"headers": 160, "right": 131, "wrong": 0, "review": 29}
    assert result["new"]["original"]["right"] == 81
    assert result["other_columns"] == 40
    assert result["other_columns_mapped"] == 0


def test_every_header_adds_up():
    result = api.get_results()

    for part in ("first", "new"):
        for scores in result[part].values():
            assert scores["right"] + scores["wrong"] + scores["review"] == scores["headers"]

    asked = {header for row in result["asked"] for header in row["headers"]}
    assert {"Price", "Amount", "Store"} <= asked


def test_the_sample_shows_both_automatic_and_manual_mapping():
    mapped = api.map_columns_rule_based(api.SAMPLE_FILE)
    review = set(mapped.loc[mapped["status"] == "needs_review", "original_header"])

    assert api.get_sample_file().path == api.SAMPLE_FILE
    assert review == {"Company", "Department"}
    assert (mapped["status"] == "matched").sum() == 7
