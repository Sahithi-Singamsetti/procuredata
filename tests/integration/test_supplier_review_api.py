"""
Supplier Matching review endpoints, called directly (no HTTP server needed).

Decisions are written to a temporary file, so the real review file is never touched.
"""

import pytest
from fastapi import HTTPException

from backend.app.routers import supplier_matching as api
from backend.app.schemas.supplier_matching import ReviewDecisionRequest


@pytest.fixture(autouse=True)
def temporary_decisions(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "DECISIONS_FILE", tmp_path / "review_decisions.csv")


@pytest.fixture
def first_candidate():
    page = api.get_fuzzy_candidates(
        search="",
        match_category="All Categories",
        min_score=0,
        status="all",
        limit=1,
        offset=0,
    )
    return page["candidates"][0]


def candidates(status):
    return api.get_fuzzy_candidates(
        search="",
        match_category="All Categories",
        min_score=0,
        status=status,
        limit=1000,
        offset=0,
    )


def test_confirming_a_pair_updates_lists_and_summary(first_candidate):
    before = api.get_supplier_matching_summary()["metrics"]

    response = api.save_review_decision(
        ReviewDecisionRequest(
            pair_type="candidate",
            uei_1=first_candidate["uei_1"],
            uei_2=first_candidate["uei_2"],
            decision="same",
        )
    )
    assert response["review_status"] == "Confirmed Match"

    after = api.get_supplier_matching_summary()["metrics"]
    assert after["pending_fuzzy_reviews"] == before["pending_fuzzy_reviews"] - 1
    assert after["confirmed_matches"] == before["confirmed_matches"] + 1

    reviewed = candidates("reviewed")
    assert reviewed["total"] == 1
    assert reviewed["candidates"][0]["review_status"] == "Confirmed Match"
    assert candidates("pending")["total"] == before["pending_fuzzy_reviews"] - 1


def test_undo_returns_pair_to_pending(first_candidate):
    for decision in ("different", "pending"):
        api.save_review_decision(
            ReviewDecisionRequest(
                pair_type="candidate",
                uei_1=first_candidate["uei_1"],
                uei_2=first_candidate["uei_2"],
                decision=decision,
            )
        )

    assert candidates("reviewed")["total"] == 0


def test_unknown_pair_is_rejected():
    with pytest.raises(HTTPException) as error:
        api.save_review_decision(
            ReviewDecisionRequest(
                pair_type="collision",
                uei_1="NOT-A-UEI-1",
                uei_2="NOT-A-UEI-2",
                decision="same",
            )
        )
    assert error.value.status_code == 404


def decide(row, decision, pair_type="candidate"):
    return api.save_review_decision(
        ReviewDecisionRequest(pair_type=pair_type, uei_1=row["uei_1"], uei_2=row["uei_2"], decision=decision)
    )


def decisions(decision="all", search=""):
    return api.get_review_decisions(decision=decision, search=search, limit=25, offset=0)


def test_decisions_list_shows_change_and_undo(first_candidate):
    assert decisions()["total"] == 0

    decide(first_candidate, "same")
    listed = decisions()
    assert listed["total"] == 1
    assert listed["counts"] == {"all": 1, "same": 1, "different": 0}
    item = listed["decisions"][0]
    assert item["supplier_name_1"] == first_candidate["supplier_name_1"]
    assert item["decision"] == "same"
    assert item["decided_at"]
    assert item["in_report"] is True

    # Changing the decision replaces it rather than adding a second one.
    decide(first_candidate, "different")
    listed = decisions()
    assert listed["total"] == 1
    assert listed["counts"]["different"] == 1
    assert decisions("same")["total"] == 0

    decide(first_candidate, "pending")
    assert decisions()["total"] == 0


def test_decisions_search_matches_supplier_names(first_candidate):
    decide(first_candidate, "same")
    name = first_candidate["supplier_name_1"]

    assert decisions(search=name[:4].lower())["total"] == 1
    assert decisions(search="zz-no-such-supplier-zz")["total"] == 0


def test_undo_works_for_a_pair_no_longer_in_the_report():
    api.review_store.save_decision(api.DECISIONS_FILE, "collision", "OLD-UEI-1", "OLD-UEI-2", "same")
    assert decisions()["decisions"][0]["in_report"] is False

    decide({"uei_1": "OLD-UEI-1", "uei_2": "OLD-UEI-2"}, "pending", pair_type="collision")

    assert decisions()["total"] == 0
