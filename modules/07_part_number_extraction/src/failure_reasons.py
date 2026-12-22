"""Say in plain words why an answer was not right, so mistakes can be counted by cause."""

from brand_names import KNOWN_BRANDS
from scoring import normalise


KNOWN = {normalise(brand) for brand in KNOWN_BRANDS}


def explain_brand(answer, found, result):
    if result == "missed":
        if normalise(answer) not in KNOWN:
            return "New brand not recognised"
        return "Known brand not recognised"
    if normalise(found) in KNOWN:
        return "Two brands: picked the one the item is for"
    if normalise(answer) and normalise(answer) in normalise(found):
        return "Brand found, with extra words attached"
    return "Took an ordinary word as the brand"


def explain_part(description, answer, found, result):
    typed_in_one_piece = answer.lower() in description.lower()

    if answer and not typed_in_one_piece:
        return "Part number typed with a space inside"
    if result == "missed":
        if len(normalise(answer)) < 4:
            return "Very short part number"
        return "Part number not recognised"
    if normalise(answer) and normalise(answer) in normalise(found):
        return "Part number found, with extra words attached"
    return "Took a size or another word as the part number"


def list_failures(table, method):
    """One row per wrong value (a description can have two: brand and part number)."""

    rows = []
    for row in table.to_dict("records"):
        for field in ("brand", "part_number"):
            result = row[f"{method}_{field.replace('_number', '')}_result"]
            if result == "right":
                continue
            answer, found = row[field], row[f"{method}_{field}"]
            reason = (
                explain_brand(answer, found, result)
                if field == "brand"
                else explain_part(row["description"], answer, found, result)
            )
            rows.append(
                {
                    "method": method, "id": row["id"], "field": field, "reason": reason, "result": result,
                    "description": row["description"], "answer": answer, "found": found,
                }
            )
    return rows
