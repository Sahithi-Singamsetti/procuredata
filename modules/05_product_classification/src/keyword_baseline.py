"""
Step 3 baseline: simple keyword rules ("glove" means Safety).

Each category has a short list of words a person would expect in its
descriptions. A description gets the category whose words it contains most
often. With no keyword at all, it falls back to the most common category in
the training data, which is what a "guess the usual answer" rule would do.

The lists were written once from the category definitions (the PSC manual),
not tuned on the test set, so the baseline is an honest point of comparison.
"""

from product_categories import (
    AIRCRAFT_SPACE,
    ARCHITECTURE,
    CATEGORIES,
    CONSTRUCTION,
    EDUCATION,
    ELECTRONICS,
    EQUIPMENT_REPAIR,
    FACILITIES,
    INSTRUMENTS,
    IT_PRODUCTS,
    IT_SERVICES,
    MACHINERY,
    MATERIALS,
    OTHER_SERVICES,
    PROFESSIONAL,
    RESEARCH,
    TRANSPORT,
    UTILITIES,
)


KEYWORDS = {
    RESEARCH: [
        "RESEARCH", "SBIR", "STTR", "SCIENCE", "SCIENTIFIC", "STUDY",
        "INVESTIGATION", "EXPERIMENT", "PROTOTYPE", "DEVELOPMENT",
        "TECHNOLOGY", "MISSION", "SPACECRAFT", "INSTRUMENT",
    ],
    IT_SERVICES: [
        "SOFTWARE", "CLOUD", "HOSTING", "CYBERSECURITY", "CYBER", "HELP",
        "DESK", "NETWORK", "DATABASE", "APPLICATION", "SUBSCRIPTION",
        "SAAS", "IT",
    ],
    IT_PRODUCTS: [
        "LICENSE", "LICENSES", "SERVER", "SERVERS", "LAPTOP", "LAPTOPS",
        "COMPUTER", "COMPUTERS", "WORKSTATION", "MONITOR", "MONITORS",
        "STORAGE", "SWITCH", "ROUTER", "PRINTER", "DELL", "CISCO", "APPLE",
        "MICROSOFT", "ADOBE", "MATLAB",
    ],
    PROFESSIONAL: [
        "SUPPORT", "MANAGEMENT", "ADMINISTRATIVE", "CONSULTING", "ANALYSIS",
        "PROGRAM", "PROJECT", "LOGISTICS", "TECHNICAL", "ADVISORY",
        "COMMUNICATIONS", "OUTREACH",
    ],
    ARCHITECTURE: [
        "ARCHITECT", "ARCHITECTURAL", "ENGINEERING", "DESIGN", "SURVEY",
        "COMMISSIONING",
    ],
    CONSTRUCTION: [
        "CONSTRUCTION", "CONSTRUCT", "BUILD", "REPLACEMENT", "RENOVATION",
        "RENOVATE", "INSTALL", "DEMOLITION", "ROOF", "PAVING",
    ],
    FACILITIES: [
        "FACILITY", "FACILITIES", "BUILDING", "BLDG", "HVAC", "CHILLER",
        "ELEVATOR", "PLUMBING", "OPERATIONS",
    ],
    EQUIPMENT_REPAIR: [
        "REPAIR", "MAINTENANCE", "CALIBRATION", "INSPECTION", "OVERHAUL",
        "SERVICING", "PREVENTIVE", "TESTING",
    ],
    UTILITIES: [
        "UTILITY", "UTILITIES", "ELECTRIC", "ELECTRICITY", "GAS", "WATER",
        "SEWER", "CUSTODIAL", "JANITORIAL", "SECURITY", "GUARD",
        "PROTECTIVE", "WASTE", "HOUSEKEEPING",
    ],
    TRANSPORT: [
        "LAUNCH", "TRANSPORT", "TRANSPORTATION", "SHIPPING", "FREIGHT",
        "TRAVEL", "LODGING", "RELOCATION", "MOVING", "DELIVERY",
    ],
    EDUCATION: [
        "TRAINING", "COURSE", "EDUCATION", "CERTIFICATION", "WORKSHOP",
        "INTERNSHIP", "FELLOWSHIP", "STUDENT", "STUDENTS",
    ],
    INSTRUMENTS: [
        "MICROSCOPE", "SPECTROMETER", "OSCILLOSCOPE", "ANALYZER", "SENSOR",
        "CAMERA", "LASER", "OPTICAL", "LENS", "DETECTOR", "METER", "GAUGE",
    ],
    AIRCRAFT_SPACE: [
        "AIRCRAFT", "AIRFRAME", "WING", "LANDING", "ROTOR", "ENGINE",
        "THRUSTER", "SATELLITE", "ROCKET",
    ],
    ELECTRONICS: [
        "ELECTRONIC", "ELECTRONICS", "CIRCUIT", "CABLE", "CABLES",
        "CONNECTOR", "CONNECTORS", "ANTENNA", "RADIO", "POWER", "BATTERY",
        "GENERATOR", "TRANSMITTER",
    ],
    MATERIALS: [
        "HELIUM", "NITROGEN", "OXYGEN", "HYDROGEN", "FUEL", "PROPELLANT",
        "CHEMICAL", "CHEMICALS", "METAL", "METALS", "ALUMINUM", "STEEL",
        "TITANIUM", "SHEET", "PLATE", "PAINT", "FABRIC",
    ],
    MACHINERY: [
        "PUMP", "PUMPS", "VALVE", "VALVES", "COMPRESSOR", "TOOL", "TOOLS",
        "MACHINE", "FURNACE", "CRANE", "FORKLIFT", "TRAILER", "HARDWARE",
    ],
    OTHER_SERVICES: [
        "LEASE", "RENTAL", "ENVIRONMENTAL", "REMEDIATION", "MEDICAL",
        "HEALTH", "PRINTING", "PUBLICATION", "PHOTOGRAPHY",
    ],
}


def keyword_scores(cleaned_text):
    """Number of keyword hits per category for one cleaned description."""

    words = str(cleaned_text).split()

    return {
        category: sum(words.count(keyword) for keyword in keywords)
        for category, keywords in KEYWORDS.items()
    }


def predict_keyword(cleaned_text, fallback):
    """
    The category with the most keyword hits.

    Ties go to the category listed first in CATEGORIES; no hits at all
    returns ``fallback`` (the most common training category).
    """

    scores = keyword_scores(cleaned_text)
    best = max(scores.values())

    if best == 0:
        return fallback

    for category in CATEGORIES:
        if scores.get(category, 0) == best:
            return category

    return fallback
