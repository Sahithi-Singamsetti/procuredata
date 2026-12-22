"""
Which NASA contracts are worth a second look because suppliers did not compete?

The NASA data has no quantities or unit prices, so a price per item can't be
compared. It does record how each contract was bought. A contract that only one
supplier could win is a good place to ask for a better deal next time.

Every contract gets exactly one label. The rules are checked in this order:

  1. Special reason   not competed, for a reason a buyer can't simply change
                      (a law, a utility, NASA's sponsored research centres ...)
  2. Not competed     one supplier was chosen without competition
  3. One offer        open to everyone, but only one supplier made an offer
  4. Competed         two or more offers
  5. Not recorded     open to competition, number of offers left blank

"Not competed" and "One offer" are worth reviewing. This does NOT prove that
NASA paid too much.
"""

import pandas as pd


SPECIAL = "Special reason"
NOT_COMPETED = "Not competed"
ONE_OFFER = "One offer"
COMPETED = "Competed"
NOT_RECORDED = "Not recorded"

GROUPS = [NOT_COMPETED, ONE_OFFER, SPECIAL, NOT_RECORDED, COMPETED]
REVIEW_GROUPS = [NOT_COMPETED, ONE_OFFER]

# Official reason for not competing a contract -> (label, plain words).
# Keys are the start of the text in other_than_full_and_open_competition.
CONTRACT_REASONS = {
    "ONLY ONE SOURCE": (NOT_COMPETED, "Only one supplier could do it"),
    "UNIQUE SOURCE": (NOT_COMPETED, "Only one supplier could do it"),
    "FOLLOW-ON CONTRACT": (NOT_COMPETED, "Continues earlier work"),
    "BRAND NAME": (NOT_COMPETED, "A specific brand was needed"),
    "SAP NON-COMPETITION": (NOT_COMPETED, "Small purchase, bought directly"),
    "MOBILIZATION, ESSENTIAL R&D": (SPECIAL, "Essential research centre"),
    "AUTHORIZED BY STATUTE": (SPECIAL, "Set by law"),
    "UTILITIES": (SPECIAL, "Utility company"),
    "NATIONAL SECURITY": (SPECIAL, "National security"),
    "URGENCY": (SPECIAL, "Urgent need"),
    "UNSOLICITED RESEARCH": (SPECIAL, "Supplier's own research idea"),
    "LESS THAN OR EQUAL TO THE MICRO": (SPECIAL, "Very small purchase"),
}

# Orders under a shared contract: the contract was competed, but this order may
# have gone straight to one supplier (fair_opportunity_limited_sources).
ORDER_REASONS = {
    "ONLY ONE SOURCE": (NOT_COMPETED, "Only one supplier could do this order"),
    "SOLE SOURCE": (NOT_COMPETED, "Only one supplier could do this order"),
    "FOLLOW-ON ACTION": (NOT_COMPETED, "Continues an earlier order"),
    "MINIMUM GUARANTEE": (SPECIAL, "Minimum order promised in the contract"),
    "OTHER STATUTORY AUTHORITY": (SPECIAL, "Set by law"),
}

REQUIRED_COLUMNS = [
    "contract_award_unique_key",
    "award_id_piid",
    "federal_action_obligation",
    "action_date",
    "recipient_name",
    "recipient_uei",
    "product_or_service_code",
    "extent_competed",
    "fair_opportunity_limited_sources",
    "other_than_full_and_open_competition",
    "number_of_offers_received",
    "period_of_performance_current_end_date",
    "prime_award_base_transaction_description",
    "usaspending_permalink",
]


def _look_up(text, reasons):
    for start, answer in reasons.items():
        if text.startswith(start):
            return answer
    return None


def how_bought(extent, order_rule, contract_rule, offers):
    """The label and the reason in plain words for one contract."""

    extent, order_rule, contract_rule = (
        "" if pd.isna(value) else str(value).strip().upper() for value in (extent, order_rule, contract_rule)
    )

    if extent.startswith("NOT AVAILABLE FOR COMPETITION"):
        found = _look_up(contract_rule, CONTRACT_REASONS)
        return SPECIAL, found[1] if found else "Not open to competition"

    if extent.startswith("NOT COMPETED"):
        return _look_up(contract_rule, CONTRACT_REASONS) or (NOT_COMPETED, "No reason recorded")

    found = _look_up(order_rule, ORDER_REASONS)
    if found:
        return found

    if pd.isna(offers):
        return NOT_RECORDED, "Number of offers left blank"

    if offers <= 1:
        return ONE_OFFER, "Only one supplier made an offer"

    return COMPETED, f"{int(offers)} offers"


def one_row_per_contract(transactions, category_for_code, master_names):
    """
    Add up each contract's payments for the year and label how it was bought.

    category_for_code  Module 5's rule: product code -> category
    master_names       Module 4's result: supplier id (UEI) -> one clean name
    """

    missing = [column for column in REQUIRED_COLUMNS if column not in transactions.columns]
    if missing:
        raise ValueError(f"Missing columns: {', '.join(missing)}")

    # The latest transaction has the current name and end date.
    ordered = transactions.sort_values("action_date", kind="stable")
    groups = ordered.groupby("contract_award_unique_key", sort=False)
    contracts = groups.last()
    contracts["spend"] = groups["federal_action_obligation"].sum().round(2)
    contracts = contracts.reset_index()

    labels = [
        how_bought(*values)
        for values in zip(
            contracts["extent_competed"],
            contracts["fair_opportunity_limited_sources"],
            contracts["other_than_full_and_open_competition"],
            contracts["number_of_offers_received"],
        )
    ]

    return pd.DataFrame({
        "contract": contracts["award_id_piid"],
        "supplier": contracts["recipient_uei"].map(master_names).fillna(contracts["recipient_name"]),
        "category": contracts["product_or_service_code"].map(category_for_code),
        "description": contracts["prime_award_base_transaction_description"].map(tidy_description),
        "spend": contracts["spend"],
        "how_bought": [label for label, _ in labels],
        "reason": [reason for _, reason in labels],
        "offers": contracts["number_of_offers_received"].astype("Int64"),
        "end_date": contracts["period_of_performance_current_end_date"].str[:10],
        "source_url": contracts["usaspending_permalink"],
    })


def tidy_description(text):
    """Remove the IGF::OT::IGF style codes and extra spaces."""

    if pd.isna(text):
        return ""

    words = [word for word in str(text).split() if not word.upper().startswith("IGF::")]
    return " ".join(words)[:300]


def review_list(contracts):
    """The contracts worth reviewing, most money first."""

    rows = contracts[contracts["how_bought"].isin(REVIEW_GROUPS) & (contracts["spend"] > 0)]
    rows = rows.sort_values(["spend", "contract"], ascending=[False, True]).reset_index(drop=True)
    rows.insert(0, "rank", rows.index + 1)
    return rows


def spend_by(contracts, column):
    """Spend per label for every value of a column, most money to review first."""

    table = contracts[contracts["spend"] > 0].pivot_table(
        index=column, columns="how_bought", values="spend", aggfunc="sum", fill_value=0.0
    ).reindex(columns=GROUPS, fill_value=0.0)
    table["total"] = table.sum(axis=1)
    table["to_review"] = table[REVIEW_GROUPS].sum(axis=1)
    return table.round(2).sort_values("to_review", ascending=False).reset_index().rename_axis(columns=None)
