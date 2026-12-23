"""
Decide a header's field from what its words mean.

"Mfr Part #" has a part word and a number word, so it is a part number, even
though "Mfr" alone means manufacturer. Rules run from most to least specific.
"""

SUPPLIER = {"supplier", "vendor", "seller", "merchant", "contractor", "payee"}
MAKER = {"manufacturer", "manufacturing", "manufactured", "mfr", "mfg", "maker", "producer", "oem", "brand"}
ITEM = {"item", "items", "product", "material", "goods", "article", "commodity", "part", "service"}
TEXT = {"details", "detail", "information", "info", "text", "title", "name", "specification", "specifications"}
DESCRIPTION = {"description", "desc", "descr"}
NUMBER = {"number", "no", "num", "nbr", "code", "id", "ref", "reference"}
PART = {"part", "model", "catalog", "catalogue", "item", "product", "material", "article", "mfr", "mfg", "manufacturer"}
QUANTITY = {"qty", "quantity", "pieces", "pcs", "units"}
PRICE = {"price", "cost", "rate"}
ONE = {"unit", "each", "per", "ea"}
WHOLE = {"total", "extended", "ext", "line", "overall", "grand", "order", "invoice", "subtotal"}
MONEY = {"amount", "amt", "value", "spend", "spent", "paid"}
DATE = {"date", "timestamp", "datetime"}

SOLD_BY = ("sold by", "purchased from", "bought from", "supplied by")
MADE_BY = ("made by", "produced by", "manufactured by")
HOW_MANY = ("no of", "number of", "count of")

# Columns about something else, even when a known word is also there.
OTHER = {
    "address", "city", "state", "country", "zip", "phone", "email", "contact", "status", "category", "type",
    "department", "center", "centre", "buyer", "requester", "requested", "currency", "exchange", "tax", "vat",
    "discount", "freight", "shipping", "uom", "measure", "terms", "account", "budget", "warranty", "class",
}
# Not the day of the purchase, not the amount bought, not the price paid.
OTHER_DATE = {"delivery", "delivered", "due", "expiry", "expiration", "required", "ship", "shipped", "start", "end"}
OTHER_QUANTITY = {"stock", "hand", "reorder", "minimum", "min", "max", "maximum", "backordered", "available"}
OTHER_PRICE = {"list", "retail", "msrp", "previous", "old", "target", "standard"}

SCORE = 85


def word_rules_match(header):
    """header is already normalised. Returns (field, score, status)."""

    words = set(header.split())
    review = (None, 0, "needs_review")

    def found(field):
        return field, SCORE, "matched"

    if words & OTHER:
        return review

    if words & DATE or header.endswith("placed on"):
        return review if words & OTHER_DATE else found("date")

    if header.startswith(HOW_MANY):
        return found("quantity") if words & (ITEM | QUANTITY) else review

    if words & {"sku", "mpn"}:
        return found("part_number")

    if words & NUMBER:
        return found("part_number") if words & PART else review

    if words & PRICE:
        if words & OTHER_PRICE:
            return review
        if words & ONE:
            return found("unit_price")
        if words & WHOLE:
            return found("total_spend")
        # "Item Price", but not a bare "Cost".
        return found("unit_price") if len(words) > 1 else review

    if words & QUANTITY or ("count" in words and words & ITEM):
        return review if words & OTHER_QUANTITY else found("quantity")

    if words & MONEY and words & ONE:
        return found("unit_price")

    if header == "total" or (words & (MONEY | {"total"}) and words & (WHOLE | {"net", "purchase", "paid", "spend"})):
        return found("total_spend")

    supplier = bool(words & SUPPLIER) or header.startswith(SOLD_BY)
    maker = bool(words & MAKER) or header.startswith(MADE_BY)

    if supplier and maker:
        return review
    if supplier or maker:
        return found("supplier" if supplier else "manufacturer")

    if words & DESCRIPTION or (words & ITEM and words & TEXT):
        return found("description")

    return None, 0, "unmatched"
