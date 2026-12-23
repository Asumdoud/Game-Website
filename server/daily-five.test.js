import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DAILY_FIVE_ANSWERS,
  appendDailyFiveGuess,
  createDailyFiveLexicon,
  getDailyFiveAnswer,
  isDailyFiveGuess,
  restoreDailyFiveGuesses,
} from '../shared/daily-five-rules.mjs'

test('accepts listed common and less-common words but rejects unlisted letter strings', () => {
  assert.equal(isDailyFiveGuess('APPLE'), true)
  assert.equal(isDailyFiveGuess('XYLEM'), true)
  assert.equal(isDailyFiveGuess('apple'), true)
  assert.equal(isDailyFiveGuess('ZZZZZ'), false)
})

test('rejects guesses that are not exactly five ASCII letters', () => {
  for (const guess of ['APPL', 'APPLES', 'A1PLE', 'APPLE ', '', null, 123]) {
    assert.equal(isDailyFiveGuess(guess), false, String(guess))
  }
})

test('keeps all curated daily answers valid in the broader ENABLE2K guess list', () => {
  assert.ok(DAILY_FIVE_ANSWERS.length > 0)
  assert.ok(DAILY_FIVE_ANSWERS.every((answer) => isDailyFiveGuess(answer)))
  assert.equal(getDailyFiveAnswer('1970-01-01'), DAILY_FIVE_ANSWERS[0])
  assert.equal(getDailyFiveAnswer('1970-01-02'), DAILY_FIVE_ANSWERS[1])
})

test('adds a large niche answer set while preserving today and expanding tomorrow UTC', () => {
  const nicheAnswers = 'ABELE ACERB ADITS AERIE AGLET AGORA AITCH ALATE ALCID ALGIN ALULA AMICE ANENT ANILE ANISE ANTRE APERY AROID ARETE ASANA ASPER ATONY AULIC AURIC AUXIN AVENS BAIZE BASAL BAYOU BEDEL BEZEL BIELD BILGE BIRSE BLENT BLITE BOLAR BONGO BOSUN BOULE BOVID BRUME BUNYA CAIRN CALYX CANID CAPER CARAT CAULK CAVIE CECAL CERCI CHERT CHINE CHIRR CIRRI CLEFT CLINE CLOZE COATI COBIA CODON COGON COPAL COPRA CORNU COTTA COVIN COWRY CRAPE CROUP CRURA CUMIN DHOLE DIODE DIPSO DRUPE DULSE DURRA ECLAT EIDER ELAND ELIDE ELUDE ENATE ESKER ESTER EYRIE FETOR FICUS FJORD FLUME FOVEA FUGUE FURZE GAMIN GAMUT GESSO GIRDS GLOAM GONAD GORAL GOURD GRAMA GROAT GRUME GUANO GULCH GULAR HAPAX HARPY HILUM HUMUS HYDRA ICHOR ILEUM IMAGO INANE ISLET JACAL KARST KAVAS KEMPT KLOOF KRAIT KUDZU KYLIX LAGAN LAVER LEACH LENTO LIMEN LINAC LOESS LORAN LUPIN MALIC MANNA MARLS MELIC MOTTE MUCRO MULCT MUREX MYRRH NACRE NADIR NIDUS NISEI NORIA NYALA OCHRE ODIUM ORIEL OSIER OVINE PAPAW PAVAN PAVIS PENNA PHLOX PINNA PIPIT POTTO PRION QANAT QUOIN RATEL RHEUM RHUMB RILLE RUMEN SABIR SAIGA SERAI SILEX SKINK SMALT SPOOR STELA STOAT STOMA STRIA TARGE TALUS TARSI THOLE TREEN TITER URIAL USNEA VETCH VIREO WHELK XEBEC XYLEM YOGIC ZEBUS ZLOTY ZOOID'.split(' ')
  assert.equal(nicheAnswers.length, 200)
  assert.equal(new Set(nicheAnswers).size, nicheAnswers.length)
  assert.equal(DAILY_FIVE_ANSWERS.length, 220)
  assert.ok(nicheAnswers.every((word) => DAILY_FIVE_ANSWERS.includes(word)))
  const todayNumber = Math.floor(Date.parse('2026-12-22T00:00:00Z') / 86_400_000)
  const tomorrowNumber = Math.floor(Date.parse('2026-12-23T00:00:00Z') / 86_400_000)
  assert.equal(getDailyFiveAnswer('2026-12-22'), DAILY_FIVE_ANSWERS[todayNumber % 20])
  assert.equal(getDailyFiveAnswer('2026-12-23'), DAILY_FIVE_ANSWERS[tomorrowNumber % 220])
})

test('normalizes valid entries and safely ignores malformed word-list data', () => {
  const lexicon = createDailyFiveLexicon([
    'apple',
    'APPLE',
    'xyLEM',
    'four',
    'TOOLONG',
    'A1PLE',
    null,
    {},
  ])
  assert.deepEqual([...lexicon].sort(), ['APPLE', 'XYLEM'])
  assert.deepEqual([...createDailyFiveLexicon(null)], [])
  assert.deepEqual([...createDailyFiveLexicon({ words: ['APPLE'] })], [])
})

test('restores only valid saved guesses and retains the six-guess limit', () => {
  assert.deepEqual(
    restoreDailyFiveGuesses(['APPLE', 'ZZZZZ', 'xylem', null, 'RIVER']),
    ['APPLE', 'XYLEM', 'RIVER'],
  )
  assert.deepEqual(
    restoreDailyFiveGuesses(['APPLE', 'RIVER', 'SMILE', 'STONE', 'TIGER', 'WATER', 'WORLD']),
    ['APPLE', 'RIVER', 'SMILE', 'STONE', 'TIGER', 'WATER'],
  )
  assert.deepEqual(restoreDailyFiveGuesses({ guesses: ['APPLE'] }), [])
})

test('does not add invalid guesses to the saved run', () => {
  assert.deepEqual(appendDailyFiveGuess(['APPLE'], 'RIVER'), ['APPLE', 'RIVER'])
  assert.equal(appendDailyFiveGuess(['APPLE'], 'ZZZZZ'), null)
})
