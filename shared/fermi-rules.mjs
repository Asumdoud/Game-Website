const suffixMultipliers = new Map([
  ['k', 1e3],
  ['thousand', 1e3],
  ['m', 1e6],
  ['million', 1e6],
  ['b', 1e9],
  ['billion', 1e9],
  ['t', 1e12],
  ['trillion', 1e12],
])
const tiers = new Set(['easy', 'medium', 'hard'])

function checkedFinite(value) {
  if (!Number.isFinite(value)) throw Error('Expression result must be finite.')
  return value
}

function tokenizeFermiExpression(input) {
  if (typeof input !== 'string') throw Error('Enter an arithmetic expression.')
  if (input.length > 256) throw Error('Expression is too long.')

  const tokens = []
  let cursor = 0
  const add = (token) => {
    tokens.push(token)
    if (tokens.length > 128) throw Error('Expression is too complex.')
  }

  while (cursor < input.length) {
    const character = input[cursor]
    if (/\s/.test(character)) {
      cursor++
      continue
    }

    if (/[0-9]/.test(character) || (character === '.' && /[0-9]/.test(input[cursor + 1] ?? ''))) {
      const start = cursor
      const integerStart = cursor
      while (/[0-9,]/.test(input[cursor] ?? '')) cursor++
      const integerPart = input.slice(integerStart, cursor)
      const hasInteger = integerPart.length > 0
      if (input[cursor] === '.') {
        cursor++
        const decimalStart = cursor
        while (/[0-9]/.test(input[cursor] ?? '')) cursor++
        if (decimalStart === cursor && !hasInteger) throw Error('Malformed number.')
      }

      const numberEnd = cursor
      if (integerPart.includes(',') && !/^\d{1,3}(?:,\d{3})+$/.test(integerPart)) {
        throw Error('Malformed thousands grouping.')
      }

      if (input[cursor] === 'e' || input[cursor] === 'E') {
        cursor++
        if (input[cursor] === '+' || input[cursor] === '-') cursor++
        const exponentStart = cursor
        while (/[0-9]/.test(input[cursor] ?? '')) cursor++
        if (exponentStart === cursor) throw Error('Malformed scientific exponent.')
      }

      const value = checkedFinite(Number(input.slice(start, cursor).replaceAll(',', '')))
      if (numberEnd === start) throw Error('Malformed number.')
      add({ type: 'number', value })
      continue
    }

    if (/[a-z]/i.test(character)) {
      const start = cursor
      while (/[a-z]/i.test(input[cursor] ?? '')) cursor++
      const word = input.slice(start, cursor).toLowerCase()
      const multiplier = suffixMultipliers.get(word)
      if (multiplier === undefined) throw Error('Unknown expression token.')
      add({ type: 'suffix', value: multiplier })
      continue
    }

    if ('+-*/×÷'.includes(character)) {
      cursor++
      add({ type: 'operator', value: character })
      continue
    }
    if (character === '(') {
      cursor++
      add({ type: 'left-paren' })
      continue
    }
    if (character === ')') {
      cursor++
      add({ type: 'right-paren' })
      continue
    }

    throw Error('Unknown expression token.')
  }

  if (tokens.length === 0) throw Error('Enter an arithmetic expression.')
  return tokens
}

export function parseFermiExpression(input) {
  const tokens = tokenizeFermiExpression(input)
  let cursor = 0
  const peek = () => tokens[cursor]
  const take = () => tokens[cursor++]

  function primary() {
    const token = take()
    if (token?.type === 'operator' && (token.value === '+' || token.value === '-')) {
      const value = primary()
      return token.value === '-' ? -value : value
    }
    if (token?.type === 'left-paren') {
      const value = sum()
      if (take()?.type !== 'right-paren') throw Error('Expected closing parenthesis.')
      return value
    }
    if (token?.type !== 'number') throw Error('Expected a number.')
    let value = token.value
    if (peek()?.type === 'suffix') value = checkedFinite(value * take().value)
    return value
  }

  function product() {
    let value = primary()
    while (peek()?.type === 'operator' && ['*', '/', '×', '÷'].includes(peek().value)) {
      const operator = take().value
      const right = primary()
      if ((operator === '/' || operator === '÷') && right === 0) throw Error('Cannot divide by zero.')
      value = checkedFinite(operator === '*' || operator === '×' ? value * right : value / right)
    }
    return value
  }

  function sum() {
    let value = product()
    while (peek()?.type === 'operator' && ['+', '-'].includes(peek().value)) {
      const operator = take().value
      const right = product()
      value = checkedFinite(operator === '+' ? value + right : value - right)
    }
    return value
  }

  const value = sum()
  if (cursor !== tokens.length) throw Error('Unexpected input.')
  if (!(value > 0)) throw Error('Estimate must be positive.')
  return value
}

export function evaluateFermiGuess(guess, answer) {
  if (!(Number.isFinite(guess) && guess > 0 && Number.isFinite(answer) && answer > 0)) {
    throw Error('Guess and answer must be positive and finite.')
  }
  const errorLog10 = Math.abs(Math.log10(guess) - Math.log10(answer))
  const direction = guess === answer ? 'exact' : guess < answer ? 'low' : 'high'
  const includesBoundary = (factor) => errorLog10 <= Math.log10(factor) + Number.EPSILON * 4
  const bullseye = includesBoundary(1.1)
  const close = includesBoundary(2)
  const survives = includesBoundary(10)
  return {
    errorLog10,
    verdict: bullseye ? 'bullseye' : close ? 'close' : survives ? 'in-range' : 'out',
    survives,
    direction,
  }
}

export function formatFermiFactor(errorLog10) {
  if (!Number.isFinite(errorLog10) || errorLog10 < 0) throw Error('Invalid multiplicative error.')
  if (errorLog10 >= Math.log10(Number.MAX_VALUE)) return `10^${errorLog10.toFixed(2)}×`
  return `${Number((10 ** errorLog10).toPrecision(3))}×`
}

export function fermiTierForRound(roundNumber) {
  if (!Number.isSafeInteger(roundNumber) || roundNumber < 1) throw Error('Round numbers start at 1.')
  return roundNumber <= 3 ? 'easy' : roundNumber <= 8 ? 'medium' : 'hard'
}

export function fermiGeometricMean(values) {
  if (!Array.isArray(values) || values.length === 0) throw Error('At least one estimate is required.')
  const meanLog = values.reduce((sum, value) => {
    if (!(Number.isFinite(value) && value > 0)) throw Error('Estimates must be positive and finite.')
    return sum + Math.log(value)
  }, 0) / values.length
  const result = Math.exp(meanLog)
  if (!(Number.isFinite(result) && result > 0)) throw Error('Geometric mean is outside the finite number range.')
  return result
}

function hashSeed(seed) {
  let hash = 2166136261
  for (let index = 0; index < seed.length; index++) {
    hash = Math.imul(hash ^ seed.charCodeAt(index), 16777619)
  }
  return hash >>> 0
}

function seededRandom(seed) {
  let state = hashSeed(seed)
  return () => {
    let value = state += 0x6D2B79F5
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function shuffledTierQuestions(questions, seed, tier, cycle) {
  const shuffled = [...questions]
  const random = seededRandom(`${seed}:${tier}:${cycle}`)
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1))
    ;[shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]]
  }
  return shuffled
}

export function createFermiSequence(seed, count, questions) {
  if (typeof seed !== 'string' || seed.length === 0 || seed.length > 64) throw Error('Invalid Fermi seed.')
  if (!Number.isSafeInteger(count) || count < 0) throw Error('Sequence count must be a non-negative integer.')
  if (!Array.isArray(questions)) throw Error('Fermi questions must be an array.')

  const ids = new Set()
  const byTier = { easy: [], medium: [], hard: [] }
  for (const question of questions) {
    if (
      !question ||
      typeof question.id !== 'string' ||
      question.id.length === 0 ||
      !tiers.has(question.tier) ||
      ids.has(question.id)
    ) {
      throw Error('Invalid Fermi question.')
    }
    ids.add(question.id)
    byTier[question.tier].push(question.id)
  }

  const cycles = { easy: 0, medium: 0, hard: 0 }
  const bags = { easy: [], medium: [], hard: [] }
  const cursors = { easy: 0, medium: 0, hard: 0 }
  const sequence = []
  for (let round = 1; round <= count; round++) {
    const tier = fermiTierForRound(round)
    if (byTier[tier].length === 0) throw Error(`No ${tier} Fermi questions are available.`)
    if (cursors[tier] >= bags[tier].length) {
      bags[tier] = shuffledTierQuestions(byTier[tier], seed, tier, cycles[tier]++)
      cursors[tier] = 0
    }
    sequence.push(bags[tier][cursors[tier]++])
  }
  return sequence
}
