import enableWords from './data/enable2k.json' with { type: 'json' }

const legacyDailyFiveAnswers = Object.freeze([
  'APPLE',
  'BEACH',
  'BRAVE',
  'CLOUD',
  'DREAM',
  'FLAME',
  'GRAPE',
  'HOUSE',
  'LIGHT',
  'MOUSE',
  'OCEAN',
  'PLANT',
  'RIVER',
  'SMILE',
  'STONE',
  'TIGER',
  'TRAIN',
  'WATER',
  'WORLD',
  'ZEBRA',
])

const nicheDailyFiveAnswers = `
ABELE ACERB ADITS AERIE AGLET AGORA AITCH ALATE ALCID ALGIN ALULA AMICE ANENT ANILE ANISE ANTRE APERY AROID ARETE ASANA
ASPER ATONY AULIC AURIC AUXIN AVENS BAIZE BASAL BAYOU BEDEL BEZEL BIELD BILGE BIRSE BLENT BLITE BOLAR BONGO BOSUN
BOULE BOVID BRUME BUNYA CAIRN CALYX CANID CAPER CARAT CAULK CAVIE CECAL CERCI CHERT CHINE CHIRR CIRRI CLEFT CLINE
CLOZE COATI COBIA CODON COGON COPAL COPRA CORNU COTTA COVIN COWRY CRAPE CROUP CRURA CUMIN DHOLE DIODE DIPSO DRUPE
DULSE DURRA ECLAT EIDER ELAND ELIDE ELUDE ENATE ESKER ESTER EYRIE FETOR FICUS FJORD FLUME FOVEA FUGUE FURZE GAMIN
GAMUT GESSO GIRDS GLOAM GONAD GORAL GOURD GRAMA GROAT GRUME GUANO GULCH GULAR HAPAX HARPY HILUM HUMUS HYDRA ICHOR
ILEUM IMAGO INANE ISLET JACAL KARST KAVAS KEMPT KLOOF KRAIT KUDZU KYLIX LAGAN LAVER LEACH LENTO LIMEN LINAC LOESS
LORAN LUPIN MALIC MANNA MARLS MELIC MOTTE MUCRO MULCT MUREX MYRRH NACRE NADIR NIDUS NISEI NORIA NYALA OCHRE ODIUM
ORIEL OSIER OVINE PAPAW PAVAN PAVIS PENNA PHLOX PINNA PIPIT POTTO PRION QANAT QUOIN RATEL RHEUM RHUMB RILLE RUMEN
SABIR SAIGA SERAI SILEX SKINK SMALT SPOOR STELA STOAT STOMA STRIA TARGE TALUS TARSI THOLE TREEN TITER URIAL USNEA
VETCH VIREO WHELK XEBEC XYLEM YOGIC ZEBUS ZLOTY ZOOID
`.trim().split(/\s+/)

export const DAILY_FIVE_ANSWERS = Object.freeze([
  ...legacyDailyFiveAnswers,
  ...nicheDailyFiveAnswers,
])

const wordPattern = /^[A-Za-z]{5}$/

export function createDailyFiveLexicon(source) {
  if (!Array.isArray(source)) return new Set()
  return new Set(
    source
      .filter((word) => typeof word === 'string' && wordPattern.test(word))
      .map((word) => word.toUpperCase()),
  )
}

const dailyFiveLexicon = createDailyFiveLexicon(enableWords)
const dayLength = 86_400_000
const expandedCycleStartDay = Math.floor(Date.parse('2026-12-23T00:00:00Z') / dayLength)

function normalizedGuess(guess) {
  return typeof guess === 'string' && wordPattern.test(guess) ? guess.toUpperCase() : null
}

export function isDailyFiveGuess(guess, lexicon = dailyFiveLexicon) {
  const word = normalizedGuess(guess)
  return word !== null && lexicon instanceof Set && lexicon.has(word)
}

export function getDailyFiveAnswer(day) {
  if (typeof day !== 'string') return null
  const dayNumber = Math.floor(Date.parse(`${day}T00:00:00Z`) / dayLength)
  if (!Number.isFinite(dayNumber)) return null
  const answerCount =
    dayNumber < expandedCycleStartDay ? legacyDailyFiveAnswers.length : DAILY_FIVE_ANSWERS.length
  const index = ((dayNumber % answerCount) + answerCount) % answerCount
  return DAILY_FIVE_ANSWERS[index]
}

export function restoreDailyFiveGuesses(saved, lexicon = dailyFiveLexicon) {
  if (!Array.isArray(saved) || !(lexicon instanceof Set)) return []
  return saved
    .filter((guess) => isDailyFiveGuess(guess, lexicon))
    .slice(0, 6)
    .map((guess) => guess.toUpperCase())
}

export function appendDailyFiveGuess(guesses, guess, lexicon = dailyFiveLexicon) {
  const word = normalizedGuess(guess)
  if (
    !Array.isArray(guesses) ||
    guesses.length >= 6 ||
    word === null ||
    !isDailyFiveGuess(word, lexicon)
  ) {
    return null
  }
  return [...guesses, word]
}
