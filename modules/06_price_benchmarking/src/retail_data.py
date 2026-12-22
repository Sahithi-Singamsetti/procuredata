"""
Read and clean the UCI Online Retail II data (a UK gift wholesaler's sales,
December 2009 to December 2011). Each invoice line is one buyer's purchase.

Every cleaning step is counted, so the reports can show where rows went.
"""

import re
from concurrent.futures import ProcessPoolExecutor

import pandas as pd

from units import EACH, pack_size_from_name


SHEETS = (0, 1)

# Real products have a 5-digit code, sometimes with letters (85123A).
# Everything else is postage, bank charges, vouchers, tests ...
PRODUCT_CODE = re.compile(r"\d{5}[A-Z]{0,3}")

# Names where "S/3" is not a count of items: 82486 is ONE cabinet with three
# drawers (it is also listed as "3 DRAWER ANTIQUE WHITE WOOD CABINET").
PACK_SIZE_FIXES = {"82486": 1}


def read_sheet(path, sheet):
    return pd.read_excel(
        path,
        sheet_name=sheet,
        dtype={"Invoice": str, "StockCode": str, "Description": str, "Country": str},
    )


def load_raw(xlsx_path, cache_path):
    """Both sheets as one table. The first read takes a minute, then a cache is used."""

    if cache_path.exists() and cache_path.stat().st_mtime >= xlsx_path.stat().st_mtime:
        return pd.read_parquet(cache_path)

    with ProcessPoolExecutor(max_workers=len(SHEETS)) as pool:
        sheets = list(pool.map(read_sheet, [xlsx_path] * len(SHEETS), SHEETS))

    raw = pd.concat(sheets, ignore_index=True)
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    raw.to_parquet(cache_path, index=False)
    return raw


def product_pack_sizes(purchases):
    """
    One pack size per product code: the one most of its purchases state.

    The shop sells each code in one fixed unit but words the name loosely
    ("36 DOILIES" and "SET OF 36 DOILIES" are the same code at the same
    price). Reading the size line by line would make identical purchases look
    36 times apart, so it is decided once per code.
    """

    sizes = {name: pack_size_from_name(name) for name in purchases["Description"].dropna().unique()}
    stated = purchases["Description"].map(sizes).fillna(1).astype(int)
    counts = (
        pd.DataFrame({"StockCode": purchases["StockCode"], "size": stated})
        .value_counts()
        .reset_index(name="lines")
        .sort_values(["StockCode", "lines", "size"], ascending=[True, False, True])
        .drop_duplicates("StockCode")
        .set_index("StockCode")["size"]
    )

    for code, size in PACK_SIZE_FIXES.items():
        if code in counts.index:
            counts[code] = size

    return counts


def remove_cancelled(purchases, cancellations):
    """Drop each purchase that the same buyer later cancelled in full."""

    key = ["Customer ID", "StockCode", "Price", "Quantity"]
    purchases = purchases.sort_values(["InvoiceDate", "Invoice"], kind="stable").copy()
    cancelled = cancellations.assign(Quantity=-cancellations["Quantity"])

    # Number repeated identical orders 0, 1, 2 ... so one cancellation removes one order.
    purchases["nth"] = purchases.groupby(key).cumcount()
    cancelled["nth"] = cancelled.groupby(key).cumcount()

    matched = purchases.merge(cancelled[key + ["nth"]], on=key + ["nth"], how="left", indicator=True)
    return matched[matched["_merge"] == "left_only"].drop(columns=["nth", "_merge"])


def clean_purchases(raw):
    """Returns (purchases ready for calculate_savings, table of cleaning steps)."""

    steps = [{"step": "Rows in the file", "removed": 0, "left": len(raw), "why": "Both sheets of the Excel file"}]

    def record(step, before, after, why):
        steps.append({"step": step, "removed": before - after, "left": after, "why": why})

    data = raw.drop_duplicates()
    record("Repeated rows", len(raw), len(data), "The two sheets overlap for 1-9 December 2010; the same line must not count twice")

    data = data.assign(StockCode=data["StockCode"].str.strip().str.upper())
    before = len(data)
    data = data[data["StockCode"].str.fullmatch(PRODUCT_CODE.pattern)]
    record("Not a product", before, len(data), "Postage, bank charges, vouchers, manual adjustments")

    is_cancellation = data["Invoice"].str.startswith("C")
    cancellations = data[is_cancellation & data["Customer ID"].notna()]
    purchases = data[~is_cancellation]
    record("Cancellation lines", len(data), len(purchases), "Refunds, not purchases")

    before = len(purchases)
    purchases = purchases[(purchases["Quantity"] > 0) & (purchases["Price"] > 0)]
    record("Zero or negative quantity or price", before, len(purchases), "Stock corrections and free items")

    before = len(purchases)
    purchases = purchases[purchases["Customer ID"].notna()]
    record("No buyer", before, len(purchases), "Unknown buyers pay about twice the trade price, so they are not like-for-like")

    before = len(purchases)
    purchases = remove_cancelled(purchases, cancellations)
    record("Orders cancelled later", before, len(purchases), "The buyer got the money back, so there is nothing to save")

    pack_sizes = product_pack_sizes(purchases)
    # One clear name per product: the most common wording.
    names = (
        purchases.assign(name=purchases["Description"].fillna("").str.split().str.join(" "))
        .groupby("StockCode")["name"]
        .agg(lambda values: values.value_counts().index[0])
    )

    ready = pd.DataFrame(
        {
            "line_id": range(len(purchases)),
            "purchase_ref": purchases["Invoice"].to_numpy(),
            "item_key": purchases["StockCode"].to_numpy(),
            "item": purchases["StockCode"].map(names).to_numpy(),
            "base_unit": EACH,
            "year": purchases["InvoiceDate"].dt.year.to_numpy(),
            "purchase_date": purchases["InvoiceDate"].dt.strftime("%Y-%m-%d").to_numpy(),
            "buyer": purchases["Customer ID"].astype(int).astype(str).to_numpy(),
            "supplier": "",
            "order_quantity": purchases["Quantity"].astype(float).to_numpy(),
            "pack_size": purchases["StockCode"].map(pack_sizes).astype(float).to_numpy(),
            "order_price": purchases["Price"].astype(float).to_numpy(),
        }
    )

    return ready, pd.DataFrame(steps)
