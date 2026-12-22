"""
The brand names used in Module 7.

KNOWN_BRANDS is the brand list Method A looks names up in. The practice
sentences for Method B use the same names, so both methods start with the
same knowledge.

NEW_BRANDS appear only in the 300 test descriptions. Neither method has seen
them, just like the first purchase from a new supplier.

Sources, all real brands:
- EQUIPMENT: brands that appear in NASA's FY2025 contract descriptions (Module 5).
- FOOD: Open Food Facts brand list, https://static.openfoodfacts.org/data/taxonomies/brands.json
  (Open Database License, https://openfoodfacts.org)
"""

KNOWN_EQUIPMENT = [
    "Dell", "Cisco", "Siemens", "HPE", "NetApp", "Keysight", "Fluke", "Motorola",
    "Hexagon", "Supermicro", "Schneider", "Edwards", "Vaisala", "Bruker", "Xerox",
    "Samsung", "Instron", "Seagate", "FLIR", "TSI", "TE Connectivity", "Nikon",
    "Moog", "Leica", "Zeiss", "Swagelok", "Rosemount", "Pfeiffer", "Kulite",
    "Honeywell", "Allen-Bradley", "ABB", "3M", "Shimadzu", "Setra", "Parker",
    "Mitutoyo", "Linde", "Garmin", "Flowserve", "Emerson", "Canon", "Bosch",
    "National Instruments",
]

# Brand names that are also everyday words. "CARRIER" may be the air
# conditioning company or "tool carrier", so the words around it matter.
TWO_MEANINGS = ["Apple", "Carrier", "Crane", "Waters"]

KNOWN_FOOD = [
    "Nescafé", "Lavazza", "Lipton", "Nestlé", "Heinz", "Kellogg's", "Barilla",
    "McCain", "Danone", "Twinings", "Quaker", "Knorr",
]

NEW_EQUIPMENT = [
    "Tektronix", "Keithley", "Trane", "Stratasys", "Mensor", "Ametek",
    "Hardinge", "Hubbell", "Cryomech", "Teledyne",
]

NEW_FOOD = ["Starbucks", "Tetley", "Kikkoman", "Oatly", "Perrier"]

KNOWN_BRANDS = KNOWN_EQUIPMENT + TWO_MEANINGS + KNOWN_FOOD
NEW_BRANDS = NEW_EQUIPMENT + NEW_FOOD
