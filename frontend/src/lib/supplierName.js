// Supplier names arrive in capitals: "THE BOEING COMPANY" -> "The Boeing Company".
// Display only. Filters, searches and exports must keep using the original name.

const SMALL_WORDS = new Set(['of', 'and', 'the', 'for', 'in', 'at', 'to', 'by', 'on', 'de', 'du'])

// Written a certain way, whatever the rules below would say.
const FIXED = {
  INC: 'Inc', CORP: 'Corp', CO: 'Co', LTD: 'Ltd', BROS: 'Bros', DR: 'Dr', ST: 'St', MR: 'Mr', FT: 'Ft', MT: 'Mt',
  GMBH: 'GmbH', CPAS: 'CPAs', PHD: 'PhD', L3HARRIS: 'L3Harris', TECH: 'Tech', LYNX: 'Lynx', MFG: 'Mfg', EX: 'Ex',
}

// Up to three letters is usually an abbreviation (KBR, LLC). These are ordinary words or names.
const SHORT_WORDS = new Set(
  ('NEW AIR GAS ONE ALL RED LAB LAW FED SAN EL LOS LAS TOM LEE KAY OAK OIL SEA SON JIG MAC SOL TRI TEK EVE BAY SKY ' +
    'SUN ICE BOX CAR KEY MAN MAX BIG TWO SIX TEN TOP ART AID DUN VAN VON LE LA AL ELI ANN BEN DAN JIM JOE RAY SAM ' +
    'TED ROY HUB NET WEB PRO BIO GEO ECO END OUR YOU MY WE GO NO SO UP PAC AVE ACE CAL JET CAP HUG OLD MID OFF FAB APP GAP FIR RAD KIN NOR OXY GON ESQ').split(' '),
)

// Four or more letters is usually a word. These are abbreviations.
const LONG_CODES = new Set(
  ('NASA ASRC CACI FLIR PLLC JEOL ADVR ATAC ATSP IRPI OGIS NREC ECSI MVLE KULR ERAI RELX AMIE ASCA MEMQ OPTX CAEN ' +
    'SAAZ GEXA AECOM SAIC LDRA RTCA OSHA EDAX AATD APCT APDM PTSI TVAR KMEL').split(' '),
)

const capitalise = (word) => word.charAt(0) + word.slice(1).toLowerCase()

function formatWord(word, isFirst) {
  const letters = word.replace(/[^A-Z]/g, '')

  if (FIXED[word]) return FIXED[word]
  if (!isFirst && SMALL_WORDS.has(word.toLowerCase())) return word.toLowerCase()
  // 3M, H2O, AT&T, U.S.A
  if (/[\d&]|\.\w/.test(word) || LONG_CODES.has(word)) return word
  if (letters.length <= 3 && !SHORT_WORDS.has(word) && !(isFirst && SMALL_WORDS.has(word.toLowerCase()))) return word
  if (!/[AEIOUY]/.test(word)) return word
  if (/^MC[A-Z]{4,}$/.test(word)) return `Mc${capitalise(word.slice(2))}`
  return capitalise(word)
}

export function formatSupplierName(name) {
  // Names that already have small letters were written that way on purpose.
  if (!name || name !== name.toUpperCase()) return name || ''

  let isFirst = true
  return name.replace(/[A-Z0-9&'.]+/g, (piece, at) => {
    // Keep a closing full stop out of the word: "INC." -> "Inc."
    const word = piece.replace(/\.$/, '')
    // "BOEING COMPANY, THE" -> "Boeing Company, The"
    const isLastThe = piece === 'THE' && at + 3 === name.length
    const result = formatWord(word, isFirst || isLastThe) + piece.slice(word.length)
    isFirst = false
    return result
  })
}
