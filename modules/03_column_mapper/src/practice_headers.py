"""
Practice headers used while improving the rules in rule_based_matcher.py.

The rules were tuned on these and on the 20 generated files. The fair test is
new_test_files.py, whose headers were written after the rules were locked.
"""

PRACTICE_HEADERS = {
    "description": [
        "Item Details", "Product Info", "Material Text", "Description of Goods", "Line Description",
        "Product Title", "Commodity Description", "Item Name", "Article Description", "Service Description",
    ],
    "quantity": [
        "Quantity Ordered", "QTY", "Order Qty", "Number of Units", "Units Purchased",
        "Qty Received", "OrderQuantity", "Item Count", "Pieces", "Total Quantity",
    ],
    "unit_price": [
        "UnitPrice", "Price Per Unit", "Unit Cost (USD)", "Cost Each", "Item Price",
        "Unit Rate", "Price/Each", "Purchase Price", "Net Unit Price", "Item Cost",
    ],
    "total_spend": [
        "Total Price", "Total", "Line Total", "Extended Price", "Total Spend (USD)",
        "Invoice Amount", "Amount Paid", "Order Total", "Total Value", "Net Value",
    ],
    "supplier": [
        "Vendor_Name", "Supplier Company", "Vendor", "Sold By", "Merchant",
        "Supplier/Vendor", "Seller Name", "Vendor Company Name", "Purchased From", "Contractor Name",
    ],
    "manufacturer": [
        "Manufacturer Name", "MFG", "Brand Name", "Mfg Name", "Maker",
        "OEM Name", "Manufactured By", "Producer", "Mfr.", "Original Manufacturer",
    ],
    "part_number": [
        "Part #", "SKU", "Item No.", "Mfr Part #", "Item Code",
        "Part_No", "Material Number", "Model Number", "Product ID", "Catalog No.",
    ],
    "date": [
        "Date of Purchase", "Invoice Date", "OrderDate", "Date of Order", "Created Date",
        "Posting Date", "Buy Date", "Payment Date", "Date Purchased", "Order Placed On",
    ],
}

# Look like one of the eight fields but are not. They must not be mapped.
NOT_A_FIELD = [
    "PO Number", "Supplier ID", "Unit of Measure", "UOM", "Currency", "Invoice Number", "Buyer Name", "Department",
    "Cost Center", "Tax Amount", "Delivery Address", "Line Number", "Vendor Code", "Order Number", "Category",
    "Requested By", "Payment Terms", "Discount", "Contract Number", "Status",
]
