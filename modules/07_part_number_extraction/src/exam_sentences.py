"""
Building blocks for the 300 TEST descriptions.

Written after both methods were finished. The wording, items and part number
shapes copy real NASA contract descriptions (Module 5's data), for example
"P/N: AA202-77-850A ALUMINUM HONEYCOMB PANEL QTY 10". See
practice_sentences.py for what the letters in curly brackets mean.
"""

FORMATS = [
    "####@", "@@###", "@##", "@@##@-@", "@@@-###@-#@#@", "@@@###@##", "@@###-##-###@", "######-####-####",
    "@@@###-####", "@-###-@", "@@####@@##", "@@####-@@@", "#@####", "@@@-##",
]

ITEMS = [
    "honeycomb panel", "calibrator", "motor controller", "turbo pumping station", "butterfly valve",
    "hydrocarbon analyzer", "heat flux sensor", "digital manometer", "storage array", "display",
    "fluorometer", "ball valve", "wheel assembly", "charge amplifier", "antenna bracket", "wire harness",
    "sourcemeter", "microscopy camera", "seismic accelerometer", "DC converter",
]

FOOD = ["hot chocolate", "soy sauce", "oat milk", "canned beans", "fruit juice", "decaf coffee"]

SPECS = [
    "30kW", "75in", "2K", "40A", "6 meter", "355nm", "1080p", "NEMA 4X", "802.11ac", "12-bit",
    "150 psi", "Cat7", "HDMI 2.1", "18 AWG", "1.5 mil", "256GB", "DN40", "60 Hz",
]

SIMPLE = [
    "{b} {p} {i}", "{b} {p} {i} QTY {q}", "procure {q} {b} {p} {i}s", "{b} {i} {p}, installation included",
    "{i} spares, {b} {p}", "replacement of {b} {p} {i}", "({q}) {b} {p}", "{b} {i} {p} and accessories",
]

LABELLED = [
    "P/N: {p} {b} {i} QTY {q}", "{b} {i} (PN: {p})", "model {p} {i}s, {b}", "{b} {i}, model {p}",
    "{q} ea {b} part #{p} {i}", "mfr {b} mfr part {p} {i}", "{i}, {b} P/N {p}", "exchange of {b} {i} P/N: {p}",
]

SPECS_TEXT = [
    "{s} {b} {p} {i}, {s2}", "{b} {p} {i} {s} with {s2}", "{i} {s} {s2} {b} {p}", "{b} {i} {s}, {s2}, {p}",
]

OTHER_CODES = [
    "call order #{q} - {b} {p} {i}", "{b} {p} {i} FWR {po}", "service {b} {p} {i} S/N {sn}",
    "contract # {c}, {b} {p} {i}", "FY{y} {b} {i} {p}", "PR {po} {b} {i} {p}",
    "{b} {i} {p}, serial number {sn}", "{b} {p} {i} bldg {q}, FY{y}",
]

DIGITS_ONLY = ["{b} {p} {i}", "{b} {i} P/N: {p}", "{i} {b} {p} QTY {q}", "{b} {i} ({p})", "repair {b} {p} {i}"]

TWO_MEANINGS = [
    ("{b} {p} {i}", True), ("{b} {i} P/N {p} QTY {q}", True), ("repair of {b} {i} {p}", True),
    ("DSC sample carrier, {k} {p}", False), ("crane hook {i} {k} {p}", False),
    ("{k} {p} {i} for ground waters study", False), ("aircraft carrier deck {i}, {k} {p}", False),
]

TWO_BRANDS = [
    "{b} {p} {i} for {o} server", "{i} for {o} analyzer, {b} P/N {p}", "{b} {p} replaces obsolete {o} {i}",
    "{o} system upgrade with {b} {p} {i}", "{b} {p} {i} (works with {o})", "{b} {i} {p}, {o} mount",
]

NO_PART = [
    "{b} {i} calibration services", "{b} service agreement FY{y}", "{q} {b} {i}s", "{b} {i} {s}", "{b} {i} S/N {sn}",
]

NO_BRAND = ["{p} {i}", "P/N: {p} {i} QTY {q}", "{i} {p} {s}", "{i}s, P/N {p}", "{s} {i} ({p})"]
