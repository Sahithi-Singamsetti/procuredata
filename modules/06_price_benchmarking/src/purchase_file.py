"""
Read any purchase file (CSV) so it can go through the same savings steps.

Needed columns: an item (name or product code), a quantity and a price.
Optional: unit or pack size, date, supplier, buyer, order number. Common
spellings are recognised, including the headers written by Module 2 (data
quality files) and Module 3 (the column mapper's standard schema).
"""

import re

import pandas as pd

from units import EACH, name_without_pack, pack_size_from_name, read_unit


# Standard name -> headers that mean the same thing (compared in lower case,
# without spaces or punctuation). First match wins.
HEADERS = {
    "item_code": ("productid", "itemid", "sku", "partnumber", "partno", "itemcode", "productcode", "stockcode"),
    "item": ("item", "itemname", "description", "product", "productname", "itemdescription", "productdescription"),
    "quantity": ("quantity", "qty", "orderquantity", "unitsordered"),
    "price": ("unitprice", "price", "priceeach", "unitcost", "pricepaid"),
    "unit": ("unit", "uom", "unitofmeasure", "priceunit", "soldas"),
    "pack_size": ("packsize", "unitsperpack", "itemsperpack", "packquantity"),
    "date": ("date", "purchasedate", "orderdate", "invoicedate"),
    "supplier": ("supplier", "suppliername", "vendor", "vendorname", "seller"),
    "buyer": ("buyer", "customer", "customerid", "department", "requester"),
    "reference": ("invoice", "invoicenumber", "invoiceno", "orderid", "ordernumber", "ponumber", "po"),
}

CURRENCY_SYMBOLS = "£$€₹"


def match_headers(columns):
    """{standard name: column in the file} for every header that is recognised."""

    simple = {}
    for column in columns:
        simple.setdefault(re.sub(r"[^a-z0-9]", "", str(column).lower()), column)

    return {
        standard: next(simple[name] for name in names if name in simple)
        for standard, names in HEADERS.items()
        if any(name in simple for name in names)
    }


def read_numbers(values):
    """'$1,200.50' -> 1200.5; anything that is not a number becomes empty."""

    text = values.fillna("").astype(str).str.replace(rf"[{CURRENCY_SYMBOLS},\s]", "", regex=True)
    return pd.to_numeric(text, errors="coerce")


def read_dates(values):
    """ISO dates first, then day/month/year. Impossible dates become empty."""

    text = values.fillna("").astype(str).str.strip()
    dates = pd.to_datetime(text, format="%Y-%m-%d", errors="coerce")
    return dates.fillna(pd.to_datetime(text, format="%d/%m/%Y", errors="coerce"))


def find_currency(values):
    """The currency symbol used in the price column, if there is one."""

    for value in values.dropna().astype(str).head(200):
        for symbol in CURRENCY_SYMBOLS:
            if symbol in value:
                return symbol
    return ""


def prepare_purchases(table):
    """
    Turn a CSV read as text into the columns calculate_savings needs.

    Returns (purchases, info) where info lists the columns used and how many
    rows were skipped, and why. Raises ValueError when a needed column is
    missing.
    """

    found = match_headers(table.columns)
    missing = [
        label
        for label, present in (
            ("an item name or product code", "item" in found or "item_code" in found),
            ("a quantity", "quantity" in found),
            ("a unit price", "price" in found),
        )
        if not present
    ]

    if missing:
        raise ValueError(
            f"The file needs {', '.join(missing)}. Rename the columns to item, quantity and unit_price "
            "(the Column Mapper page can do it)."
        )

    def text(name):
        if name not in found:
            return pd.Series("", index=table.index)
        return table[found[name]].fillna("").astype(str).str.strip()

    names, codes, units = text("item"), text("item_code"), text("unit")
    # A product code is the safest way to know two rows are the same item.
    keys = codes.str.upper().where(codes != "", names.map(name_without_pack))

    stated = names.map(pack_size_from_name).astype(float)
    if "item_code" in found:
        # One size per code: names of the same code are often worded differently.
        usual = stated.groupby(keys).agg(lambda sizes: sizes.value_counts().index[0])
        stated = stated.where(codes == "", keys.map(usual))

    parsed = units.map(read_unit)
    base_unit = parsed.map(lambda unit: unit[0])
    pack_size = parsed.map(lambda unit: unit[1]).astype(float)
    # No unit given: use the pack size in the name ("GLOVES BOX OF 12").
    pack_size = pack_size.where(units != "", stated)

    if "pack_size" in found:
        given = read_numbers(table[found["pack_size"]])
        use = given > 0
        pack_size = pack_size.where(~use, given)
        # "box" + pack size 12 is now a known number of items.
        measure = base_unit.isin(["kg", "litre", "metre"])
        base_unit = base_unit.where(~use | measure, EACH)

    dates = read_dates(table[found["date"]]) if "date" in found else pd.Series(pd.NaT, index=table.index)

    purchases = pd.DataFrame(
        {
            "line_id": range(len(table)),
            "purchase_ref": text("reference").where(text("reference") != "", [f"row {n + 2}" for n in range(len(table))]),
            "item_key": keys,
            "item": names.where(names != "", codes),
            "base_unit": base_unit,
            "year": dates.dt.year.astype("Int64"),
            "purchase_date": dates.dt.strftime("%Y-%m-%d"),
            "buyer": text("buyer"),
            "supplier": text("supplier"),
            "order_quantity": read_numbers(table[found["quantity"]]),
            "pack_size": pack_size,
            "order_price": read_numbers(table[found["price"]]),
        }
    )

    no_item = purchases["item_key"] == ""
    bad_number = ~((purchases["order_quantity"] > 0) & (purchases["order_price"] > 0))
    repeated = table.duplicated() if "reference" in found else pd.Series(False, index=table.index)
    skipped = {
        "No item": int(no_item.sum()),
        "Quantity or price missing, zero or negative": int((bad_number & ~no_item).sum()),
        "Repeated row": int((repeated & ~bad_number & ~no_item).sum()),
    }

    info = {
        "columns_used": found,
        "currency": find_currency(table[found["price"]]),
        "skipped": {reason: count for reason, count in skipped.items() if count},
    }

    return purchases[~(no_item | bad_number | repeated)].reset_index(drop=True), info
