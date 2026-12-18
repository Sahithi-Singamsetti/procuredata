"""
The 17 product categories and how each official product code maps to one.

Every USAspending purchase has a Product and Service Code (PSC). The PSC
manual groups codes by their first character:

  - a letter  -> a service  (A = research, D = IT services, R = support ...)
  - a digit   -> a product  (two digits = the Federal Supply Group,
                             for example 66 = instruments, 7A-7K = IT products)

The 500+ detailed codes are too many to learn from ~9,000 examples, so they
are grouped into 17 plain categories. The grouping only uses the code
itself, never the description, so the labels stay independent of the text
the model reads.
"""


RESEARCH = "Research & development"
IT_SERVICES = "IT services"
IT_PRODUCTS = "IT hardware & software"
PROFESSIONAL = "Professional & admin support"
ARCHITECTURE = "Architecture & engineering"
CONSTRUCTION = "Construction"
FACILITIES = "Facility operations & repair"
EQUIPMENT_REPAIR = "Equipment repair & inspection"
UTILITIES = "Utilities, security & housekeeping"
TRANSPORT = "Transport & launch"
EDUCATION = "Education & training"
INSTRUMENTS = "Instruments & lab equipment"
AIRCRAFT_SPACE = "Aircraft & space parts"
ELECTRONICS = "Electronics & communications"
MATERIALS = "Materials, fuels & chemicals"
MACHINERY = "Machinery, tools & other goods"
OTHER_SERVICES = "Other services"

# Display order: services first, then products, then the catch-all.
CATEGORIES = [
    RESEARCH,
    IT_SERVICES,
    IT_PRODUCTS,
    PROFESSIONAL,
    ARCHITECTURE,
    CONSTRUCTION,
    FACILITIES,
    EQUIPMENT_REPAIR,
    UTILITIES,
    TRANSPORT,
    EDUCATION,
    INSTRUMENTS,
    AIRCRAFT_SPACE,
    ELECTRONICS,
    MATERIALS,
    MACHINERY,
    OTHER_SERVICES,
]

# Service codes: first letter -> category.
SERVICE_LETTERS = {
    "A": RESEARCH,            # Research and development
    "B": PROFESSIONAL,        # Special studies and analysis
    "C": ARCHITECTURE,        # Architect and engineering services
    "D": IT_SERVICES,         # IT and telecom services
    "H": EQUIPMENT_REPAIR,    # Quality control, testing, inspection
    "J": EQUIPMENT_REPAIR,    # Maintenance and repair of equipment
    "K": EQUIPMENT_REPAIR,    # Modification of equipment
    "L": EQUIPMENT_REPAIR,    # Technical representative services
    "M": FACILITIES,          # Operation of government facilities
    "N": EQUIPMENT_REPAIR,    # Installation of equipment
    "R": PROFESSIONAL,        # Professional, administrative, management support
    "S": UTILITIES,           # Utilities and housekeeping (incl. security)
    "U": EDUCATION,           # Education and training
    "V": TRANSPORT,           # Transportation, travel, space launch
    "Y": CONSTRUCTION,        # Construction of structures and facilities
    "Z": FACILITIES,          # Maintenance and repair of real property
}

# Product codes: first two digits (Federal Supply Group) -> category.
PRODUCT_GROUPS = {
    **{group: AIRCRAFT_SPACE for group in ("15", "16", "17", "18")},
    **{group: ELECTRONICS for group in ("58", "59", "60", "61", "62", "63")},
    **{group: INSTRUMENTS for group in ("65", "66", "67")},
    **{group: MATERIALS for group in ("68", "80", "83", "91", "93", "94", "95", "96")},
}


def category_for_code(code):
    """
    Return the category for one product or service code (PSC).

    Rules, in order:
      1. IT products: the letter groups 7A, 7B ... 7K and the old group 70.
         (Groups 71-79 are NOT IT: furniture, office supplies, books,
         sports and cleaning goods, so they fall through to rule 2.)
      2. Other product codes use their two-digit supply group; anything not
         listed is machinery, tools and other goods.
      3. Service codes use their first letter; letters not listed
         (environmental, medical, printing, leases ...) are other services.
    Returns None for an empty code.
    """

    if code is None:
        return None

    text = str(code).strip().upper()

    if not text or text == "NAN":
        return None

    first = text[0]

    if first == "7" and (text[:2] == "70" or text[1:2].isalpha()):
        return IT_PRODUCTS

    if first.isdigit():
        return PRODUCT_GROUPS.get(text[:2], MACHINERY)

    return SERVICE_LETTERS.get(first, OTHER_SERVICES)
