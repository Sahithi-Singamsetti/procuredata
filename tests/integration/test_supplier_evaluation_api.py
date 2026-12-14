"""
Supplier Matching evaluation and master-name endpoints, called directly
(no HTTP server needed). They only read the committed reports.
"""

from backend.app.routers import supplier_matching as api


def test_evaluation_reports_chosen_and_original_cutoffs():
    result = api.get_matching_evaluation()

    assert result["chosen"]["cutoff"] == 90
    assert result["original"]["cutoff"] == 80
    assert result["meets_targets"] is True
    assert result["chosen"]["precision"] >= result["targets"]["precision"]
    assert result["chosen"]["recall"] >= result["targets"]["recall"]
    assert result["labelled"]["same"] + result["labelled"]["different"] == 200


def test_evaluation_includes_tradeoff_and_explained_mistakes():
    result = api.get_matching_evaluation()

    assert [row["cutoff"] for row in result["tradeoff"]] == list(range(50, 101))
    assert result["mistakes"]
    assert all(m["why"] for m in result["mistakes"])
    assert {m["mistake"] for m in result["mistakes"]} <= {"False match", "Missed match"}


def test_master_names_groups_spellings_of_one_company():
    result = api.get_master_names(search="boeing", merged_only=True, limit=20, offset=0)

    boeing = next(c for c in result["companies"] if c["master_name"] == "THE BOEING COMPANY")
    names = {r["original_name"] for r in boeing["records"]}

    assert {"THE BOEING COMPANY", "BOEING COMPANY, THE"} <= names
    assert boeing["group_size"] == len(boeing["records"])


def test_master_names_pagination_and_totals():
    first = api.get_master_names(search="", merged_only=True, limit=5, offset=0)
    second = api.get_master_names(search="", merged_only=True, limit=5, offset=5)

    assert len(first["companies"]) == 5
    assert first["total"] == first["totals"]["merged_companies"]
    assert {c["master_id"] for c in first["companies"]}.isdisjoint(
        c["master_id"] for c in second["companies"]
    )
    assert all(c["group_size"] > 1 for c in first["companies"])
