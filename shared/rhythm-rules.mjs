export const HIT_WINDOWS = Object.freeze({ perfect: 0.045, great: 0.09, good: 0.135 })
export const RHYTHM_POINTS = Object.freeze({ perfect: 1000, great: 700, good: 400, miss: 0 })
export function validateChart(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.notes) || value.notes.length > 20000)
    throw Error('Use a version 1 chart with at most 20,000 notes.')
  const notes = value.notes
    .map((n, i) => {
      if (
        !n ||
        !Number.isInteger(n.lane) ||
        n.lane < 0 ||
        n.lane > 3 ||
        !Number.isFinite(n.time) ||
        n.time < 0 ||
        n.time > 7200 ||
        !Number.isFinite(n.duration ?? 0) ||
        (n.duration ?? 0) < 0 ||
        (n.duration ?? 0) > 60
      )
        throw Error(`Invalid note ${i + 1}.`)
      return { lane: n.lane, time: n.time, duration: n.duration || 0 }
    })
    .sort((a, b) => a.time - b.time || a.lane - b.lane)
  const until = [-1, -1, -1, -1]
  notes.forEach((n) => {
    if (n.time < until[n.lane] + 0.015) throw Error('Notes on one lane must not overlap.')
    until[n.lane] = n.time + n.duration
  })
  return {
    version: 1,
    title: typeof value.title === 'string' ? value.title.slice(0, 100) : 'Untitled chart',
    artist: typeof value.artist === 'string' ? value.artist.slice(0, 100) : '',
    notes,
  }
}
export function chartKey(chart) {
  let hash = 2166136261
  for (const c of JSON.stringify(chart)) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619)
  return `rhythm-best-${hash >>> 0}`
}
export function createRun(chart) {
  return {
    chart,
    states: chart.notes.map((n) => ({ head: 'pending', tail: n.duration ? 'pending' : null })),
    held: [null, null, null, null],
    score: 0,
    combo: 0,
    bestCombo: 0,
    judged: 0,
    ghosts: 0,
    counts: { perfect: 0, great: 0, good: 0, miss: 0 },
    offsets: [],
    last: null,
  }
}
function judgment(delta) {
  const error = Math.abs(delta)
  if (error <= HIT_WINDOWS.perfect + 1e-9) return 'perfect'
  if (error <= HIT_WINDOWS.great + 1e-9) return 'great'
  if (error <= HIT_WINDOWS.good + 1e-9) return 'good'
  return 'miss'
}
function award(run, index, part, result, delta, time) {
  const states = [...run.states],
    held = [...run.held]
  states[index] = { ...states[index], [part]: result }
  if (part === 'tail') held[run.chart.notes[index].lane] = null
  const combo = result === 'miss' ? 0 : run.combo + 1
  return {
    ...run,
    states,
    held,
    score: run.score + RHYTHM_POINTS[result],
    combo,
    bestCombo: Math.max(run.bestCombo, combo),
    judged: run.judged + 1,
    counts: { ...run.counts, [result]: run.counts[result] + 1 },
    offsets: result === 'miss' ? run.offsets : [...run.offsets, delta],
    last: { result, delta, time, lane: run.chart.notes[index].lane },
  }
}
export function advanceRun(run, time) {
  let next = run
  run.chart.notes.forEach((note, index) => {
    if (next.states[index].head === 'pending' && time > note.time + HIT_WINDOWS.good) {
      next = award(next, index, 'head', 'miss', null, time)
      if (note.duration) next = award(next, index, 'tail', 'miss', null, time)
    } else if (
      note.duration &&
      next.states[index].tail === 'pending' &&
      next.states[index].head !== 'pending' &&
      time > note.time + note.duration + HIT_WINDOWS.good
    )
      next = award(next, index, 'tail', 'miss', null, time)
  })
  return next
}
export function pressLane(run, lane, time) {
  if (!Number.isInteger(lane) || lane < 0 || lane > 3 || !Number.isFinite(time)) return run
  let next = advanceRun(run, time)
  if (next.held[lane] !== null) return next
  let index = -1,
    closest = Infinity
  next.chart.notes.forEach((n, i) => {
    const delta = Math.abs(n.time - time)
    if (
      n.lane === lane &&
      next.states[i].head === 'pending' &&
      delta <= HIT_WINDOWS.good + 1e-9 &&
      delta < closest
    ) {
      index = i
      closest = delta
    }
  })
  if (index < 0)
    return { ...next, ghosts: next.ghosts + 1, combo: 0, last: { result: 'ghost', time, lane } }
  const n = next.chart.notes[index],
    delta = time - n.time
  next = award(next, index, 'head', judgment(delta), delta, time)
  if (n.duration) {
    const held = [...next.held]
    held[lane] = index
    next = { ...next, held }
  }
  return next
}
export function releaseLane(run, lane, time) {
  if (!Number.isInteger(lane) || lane < 0 || lane > 3 || !Number.isFinite(time)) return run
  const next = advanceRun(run, time),
    index = next.held[lane]
  if (index === null) return next
  const note = next.chart.notes[index],
    delta = time - note.time - note.duration
  return award(next, index, 'tail', judgment(delta), delta, time)
}
export function rhythmSummary(run) {
  const total = run.chart.notes.reduce((sum, n) => sum + 1 + Number(n.duration > 0), 0)
  return {
    score: run.score,
    maxScore: total * 1000,
    accuracy:
      run.judged + run.ghosts ? (100 * run.score) / ((run.judged + run.ghosts) * 1000) : 100,
    bestCombo: run.bestCombo,
    counts: run.counts,
    ghosts: run.ghosts,
    complete: run.judged === total,
    meanOffsetMs: run.offsets.length
      ? (1000 * run.offsets.reduce((a, b) => a + b, 0)) / run.offsets.length
      : 0,
  }
}
export const practiceChart = validateChart({
  version: 1,
  title: 'Afterhours Timing Lab',
  artist: 'Afterhours · original practice audio',
  notes: Array.from({ length: 32 }, (_, i) => ({
    lane: i % 4,
    time: 2 + i * 0.6,
    duration: i % 8 === 3 ? 1.2 : 0,
  })),
})
