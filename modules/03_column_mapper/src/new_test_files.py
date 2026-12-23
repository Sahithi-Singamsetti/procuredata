"""
The fair test: 20 purchase files whose headers were written AFTER the rules in
word_rules.py were locked. Scored once. Don't tune the rules on them: to improve
the mapper, use practice_headers.py and then write new files.

Each file has the eight standard fields plus two or three other columns that the
mapper must leave alone, as real exports do.
"""

from pathlib import Path
import random

from faker import Faker
import pandas as pd


MODULE_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = MODULE_DIR / "data" / "new_test"
ANSWER_KEY = MODULE_DIR / "data" / "new_test_answer_key.csv"
FIELDS = ["description", "quantity", "unit_price", "total_spend", "supplier", "manufacturer", "part_number", "date"]
ROWS = 50

# One line per file: the eight headers in the order of FIELDS, then the other columns.
FILES = [
    ("Short Text|PO Quantity|Net Price|Net Order Value|Vendor Name|Mfr Name|Mfr Part No|Document Date", "Plant|Purchasing Group"),
    ("Item Description|Quantity|Price|Amount|Supplier|Manufacturer|Supplier Item|Creation Date", "Requisition|Ship To"),
    ("Line Item Description|Qty.|Unit Price|Line Amount|Supplier Name|Manufacturer Name|Manufacturer Part Number|Order Date", "Commodity Code|Cost Centre"),
    ("Product|Units Ordered|Cost/Unit|Total Cost|Vendor|Brand|SKU|Purchased On", "Warehouse|Notes"),
    ("Memo/Description|Qty|Sales Price|Amount|Name|Manufacturer|Item No|Date", "Balance|Class"),
    ("Title|Item Quantity|Purchase PPU|Item Net Total|Seller Name|Manufacturer|ASIN|Order Date", "Order ID|Account Group"),
    ("ITEM_DESC|ORDER_QTY|UNIT_COST|EXT_COST|VENDOR_NM|MFR_NM|MFR_PART_NBR|PO_DT", "BUYER_ID|DEPT_CD"),
    ("ProductName|QuantityOrdered|PricePerUnit|LineTotal|SupplierName|BrandName|PartNumber|PurchaseDate", "OrderId|IsActive"),
    ("What we bought|How many|Price each|Total paid|Bought from|Made by|Model no.|Date bought", "Paid by|Comments"),
    ("Goods/Services|No. of Units|Rate per Unit|Gross Amount|Name of Supplier|Make|Model|Bill Date", "GST %|Bill No."),
    ("Material Description|Ordered Quantity|Unit Price (USD)|Total Price (USD)|Vendor|MFG|Part No|Entry Date", "UOM|Vendor ID"),
    ("Item|Count|Unit Cost|Subtotal|Store|Brand|Item #|Date", "Payment Method|Receipt #"),
    ("Description of Item|Quantity Purchased|Item Unit Price|Extended Amt|Supplier Legal Name|Original Equipment Manufacturer|OEM Part Number|Award Date", "Contract Number|Agency"),
    ("Product Details|Order Quantity|Unit Value|Order Value|Supplier Name|Producer|Product Number|Date of Transaction", "Region|Supplier Country"),
    ("Item Specification|Total Units|Price per Piece|Overall Cost|Distributor|Manufacturer|Catalogue Number|Requisition Date", "Approved By|Delivery Date"),
    ("Long Description|Invoiced Qty|Invoiced Price|Invoice Line Amount|Remit To Vendor|Mfg Company|Stock Number|Invoice Date", "Tax Code|Invoice Number"),
    ("Part Description|Qty Purchased|Cost Per Item|Total Purchase Cost|Vendor Company|Manufacturer|Part Num|Date of PO", "Currency Code|PO Line Number"),
    ("Service or Product|Volume|Agreed Rate|Contract Value|Provider|Brand/Make|Reference Number|Signed Date", "Expiry Date|Owner"),
    ("Item Name|Quantity Bought|Each Price|Total Expenditure|Supplier Company Name|Manufacturer/Brand|Item ID|Transaction Date", "Category|Unit of Measure"),
    ("Commodity|Pack Qty|Unit Amount|Spend Amount (USD)|Vendor Name|Brand Name|Material No.|Fiscal Date", "Company Code|GL Account"),
]


def build():
    fake = Faker()
    Faker.seed(7)
    random.seed(7)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    answers = []

    for number, (headers, others) in enumerate(FILES, 1):
        names = headers.split("|") + others.split("|")
        assert len(names) == len(FIELDS) + len(others.split("|")) == len(set(names)), number
        rows = []

        for _ in range(ROWS):
            quantity, price = random.randint(1, 500), round(random.uniform(1, 900), 2)
            rows.append(
                [fake.catch_phrase(), quantity, price, round(quantity * price, 2), fake.company(), fake.company(),
                 fake.bothify("??-####-??"), fake.date_between("-2y", "today").isoformat()]
                + [fake.word() for _ in others.split("|")]
            )

        file_name = f"new_{number:02d}.csv"
        pd.DataFrame(rows, columns=names).to_csv(DATA_DIR / file_name, index=False)
        # An empty field means: the mapper must leave this column alone.
        for name, field in zip(names, FIELDS + [""] * len(others.split("|"))):
            answers.append({"file_name": file_name, "original_header": name, "standard_field": field})

    pd.DataFrame(answers).to_csv(ANSWER_KEY, index=False)


if __name__ == "__main__":
    build()
    print(f"Wrote {len(FILES)} files to {DATA_DIR}")
