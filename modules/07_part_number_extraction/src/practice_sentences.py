"""
Building blocks for the PRACTICE descriptions.

Method B learns from these, and Method A's rules were adjusted on them.
In part number formats, # is a digit and @ is a letter.
In patterns: {b} brand, {p} part number, {i} item, {s} spec, {o} other brand,
{k} the real maker when an everyday word such as "crane" is also in the text.
"""

FORMATS = [
    "@@###@#", "@##-###", "####@", "@@@-####", "@###", "##@@####", "@@##-@##", "###-####-##",
    "@####@@", "#@###-@", "@@@####-##@@", "####@@-#", "@#@#@", "@@-####/@", "@@@@####", "###@###-##",
]

ITEMS = [
    "pressure sensor", "laptop", "network switch", "drill", "power supply", "multimeter", "vacuum pump",
    "printer", "microscope", "valve", "relay", "hard drive", "torque wrench", "filter", "cordless drill",
    "oscilloscope probe", "rack server", "thermal camera", "flow meter", "circuit breaker", "helium compressor",
    "accelerometer", "monitor", "tube fitting", "load cell", "barcode scanner", "heat exchanger",
    "calibration kit", "battery pack", "hardness tester", "tape drive", "waveguide", "refrigerator",
    "gas detector", "stepper motor", "hydraulic hose", "safety glasses", "label maker", "spectrometer",
    "extension cable", "wind tunnel balance", "laser source", "radio charger", "welding mask", "air compressor",
]

FOOD = ["coffee pods", "tea bags", "cereal bars", "instant soup", "pasta", "ground coffee", "green tea", "tomato soup", "sparkling water"]

SPECS = [
    "20V", "120VAC", "10mm", "500GB", "5A", "1/2in", "60Hz", "4K", "15kg", "IP65", "M6x20", "2.5L", "100W", "USB2",
    "24VDC", "1550nm", "2TB", "3/8in", "40lb", "750ml", "USB3", "CAT6A", "DDR5", "316SS", "RJ45", "50 ft", "10 kW", "0.5 micron",
]

SIMPLE = [
    "{b} {s} {i} {p}", "{b} {i} {p}", "{i}, {b} {p}", "purchase of {b} {p} {i}", "{b} {p} {i} with case",
    "{q} x {b} {i} {p}", "{i} {b} {p}", "{b} {p} {i}, {s}", "supply {q} {b} {i} {p}", "new {b} {i} ({p})",
    "{b} {p}", "{b} {p} {i} and installation", "repair of a {b} {p} {i}", "{i} - {b} {p}", "qty {q} {b} {p} {i}",
]

LABELLED = [
    "{b} {i} P/N {p}", "{b} {i}, part no. {p}", "{i} {b} model {p}", "{b} {i} PN: {p}", "P/N: {p} {b} {i} QTY {q}",
    "{i}, {b}, P/N: {p}", "{b} {i} part number {p}", "PN {p} - {b} {i}", "{q} EA {b} {i} model no. {p}",
    "{b} {i} (item # {p})", "{b} model {p} {i}", "P/N:{p} {i} by {b}", "{i} (P/N {p}), {b}",
]

SPECS_TEXT = [
    "{b} {i} {s} {s2} {p}", "{i} {s}, {s2}, {b} {p}", "{b} {p} {i} {s} {s2}", "{s} {i} {b} {p} rated {s2}",
    "{b} {s} {s2} {i} {p}", "{i}, {s} / {s2}, {b} {p}", "{b} {i} {p}, {s}, {s2}", "{s} {s2} {i} ({b} {p})",
]

OTHER_CODES = [
    "{b} {i} {p} PO {po}", "order {po}: {b} {i} {p}", "{b} {i} {p} S/N {sn}", "contract {c} {b} {p} {i}",
    "{b} {i} {p} FY{y}", "repair {b} {i} {p}, serial {sn}", "{b} {i} {p} against purchase order {po}",
    "requisition {po} - {b} {p} {i}", "{b} {i} {p} (serial no. {sn})", "{b} {p} {i} under GSA contract {c}",
    "FY{y} buy: {b} {i} {p}", "calibration of {b} {i} {p} S/N: {sn}",
]

DIGITS_ONLY = [
    "{b} {i} {p}", "{b} {i} P/N {p}", "{b} model {p} {i}", "{q} {b} {i} {p}", "{i}, {b} {p}",
    "{b} {i} PN {p}", "{b} {i} ({p})", "replacement {b} {i} {p}, {q} each",
]

# (pattern, is the everyday word the brand here?)
TWO_MEANINGS = [
    ("{b} {i} {p}", True), ("{i} by {b}, {p}", True), ("replacement {i} from {b} ({p})", True),
    ("tool carrier for {k} {i} {p}", False), ("crane inspection, {k} {i} {p}", False),
    ("{k} {i} {p} for waste waters", False), ("{k} {p} apple green {i}", False),
    ("overhead crane {i}, {k} {p}", False), ("{k} {i} {p} with carrier plate", False),
]

TWO_BRANDS = [
    "{b} {i} {p} for {o} unit", "{b} {i} {p} compatible with {o}", "{i} for {o} system, {b} {p}",
    "{b} {p} {i}, fits {o}", "{b} {p} {i} to replace {o} unit", "{b} {i} {p} to fit {o} equipment",
    "{o} compatible {i}, made by {b}, {p}", "{b} {p} {i} for use with {o}", "{i} {b} {p} (replaces {o})",
    "adapter for {o} rack: {b} {p}",
]

NO_PART = [
    "{b} {i} {s}", "{b} {i} maintenance FY{y}", "annual support for {b} {i}", "{q} {b} {i} {s}",
    "{b} {i} repair services", "{b} {s} {i}, {s2}", "{q} {b} {i} for FY{y}", "{b} {i} PO {po}",
]

NO_BRAND = [
    "{i} {p}", "{s} {i} P/N {p}", "{i} model {p} QTY {q}", "{s} {i} {p}", "{i}, part no. {p}", "{q} {i} ({p})",
]
