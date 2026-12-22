function isNonnegativeFinite(value) {
  return Number.isFinite(value) && value >= 0
}

function nearestRank(sorted, percentile) {
  return sorted.length === 0 ? null : sorted[Math.ceil(sorted.length * percentile) - 1]
}

export function createDuelProfiler({ capacity = 3600, budgetMs = 16.7 } = {}) {
  if (!Number.isSafeInteger(capacity) || capacity < 1) throw new RangeError('capacity must be positive')
  if (!Number.isFinite(budgetMs) || budgetMs <= 0) throw new RangeError('budgetMs must be positive')
  const frameInterval = new Float64Array(capacity)
  const work = new Float64Array(capacity)
  const controller = new Float64Array(capacity)
  const render = new Float64Array(capacity)
  const steps = new Float64Array(capacity)
  const capped = new Uint8Array(capacity)
  let cursor = 0
  let count = 0

  function recordFrame({ frameIntervalMs, workMs, controllerMs, renderMs, fixedSteps, catchUpCapped }) {
    if (!isNonnegativeFinite(frameIntervalMs) || !isNonnegativeFinite(workMs)
      || !isNonnegativeFinite(controllerMs) || !isNonnegativeFinite(renderMs)
      || !isNonnegativeFinite(fixedSteps)) {
      throw new RangeError('frame metrics must be finite nonnegative numbers')
    }
    if (typeof catchUpCapped !== 'boolean') throw new TypeError('catchUpCapped must be a boolean')

    frameInterval[cursor] = frameIntervalMs
    work[cursor] = workMs
    controller[cursor] = controllerMs
    render[cursor] = renderMs
    steps[cursor] = fixedSteps
    capped[cursor] = Number(catchUpCapped)
    cursor = (cursor + 1) % capacity
    count = Math.min(count + 1, capacity)
  }

  function snapshot() {
    let overBudgetFrames = 0
    let controllerShareSum = 0
    let catchUpCappedFrames = 0
    let maxFixedSteps = 0
    for (let index = 0; index < count; index += 1) {
      if (work[index] > budgetMs) {
        overBudgetFrames += 1
        controllerShareSum += controller[index] / work[index]
      }
      catchUpCappedFrames += capped[index]
      maxFixedSteps = Math.max(maxFixedSteps, steps[index])
    }

    const sortedIntervals = frameInterval.slice(0, count).sort()
    const sortedWork = work.slice(0, count).sort()
    const sortedController = controller.slice(0, count).sort()
    const sortedRender = render.slice(0, count).sort()
    return {
      sampleCount: count,
      frameIntervalP50Ms: nearestRank(sortedIntervals, 0.5),
      frameIntervalP95Ms: nearestRank(sortedIntervals, 0.95),
      workP50Ms: nearestRank(sortedWork, 0.5),
      workP95Ms: nearestRank(sortedWork, 0.95),
      controllerP50Ms: nearestRank(sortedController, 0.5),
      controllerP95Ms: nearestRank(sortedController, 0.95),
      renderP95Ms: nearestRank(sortedRender, 0.95),
      overBudgetFrames,
      controllerShareOfOverBudgetWork: overBudgetFrames === 0 ? null : controllerShareSum / overBudgetFrames,
      catchUpCappedFrames,
      maxFixedSteps,
    }
  }

  return { recordFrame, snapshot }
}
