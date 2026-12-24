const MAX_PREDICTION_EVENTS = 4096
const DISTANCE_EPSILON = 1e-10

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

/**
 * Invert the exact proportional-drag distance law.
 * Returns null when finite time cannot cover the requested distance.
 */
export function dragTravelTime(distance, speed, drag) {
  if (!isFiniteNumber(distance) || distance < 0
    || !isFiniteNumber(speed) || speed <= 0
    || !isFiniteNumber(drag) || drag < 0) return null
  if (distance === 0) return 0
  if (drag === 0) return distance / speed

  const ratio = drag * distance / speed
  if (!Number.isFinite(ratio) || ratio >= 1) return null
  return -Math.log1p(-ratio) / drag
}

function predictionParameters(config) {
  const table = config?.table
  const puckConfig = config?.puck
  const predictor = config?.predictor
  const bounds = table?.puckCenterBounds
  if (!bounds
    || !isFiniteNumber(bounds.xMin) || !isFiniteNumber(bounds.xMax)
    || !isFiniteNumber(bounds.yMin) || !isFiniteNumber(bounds.yMax)
    || !isFiniteNumber(table.yMin) || !isFiniteNumber(table.yMax)
    || !isFiniteNumber(table.goalXMin) || !isFiniteNumber(table.goalXMax)
    || bounds.xMax <= bounds.xMin || bounds.yMax <= bounds.yMin
    || table.yMax <= table.yMin || table.goalXMax <= table.goalXMin
    || !isFiniteNumber(puckConfig?.drag) || puckConfig.drag < 0
    || !isFiniteNumber(puckConfig?.wallRestitution)
    || puckConfig.wallRestitution < 0 || puckConfig.wallRestitution > 1
    || !isFiniteNumber(puckConfig?.maxSpeed) || puckConfig.maxSpeed <= 0
    || !isFiniteNumber(puckConfig?.radius) || puckConfig.radius <= 0
    || !isFiniteNumber(predictor?.horizon) || predictor.horizon <= 0
    || !Number.isSafeInteger(predictor?.maxEvents) || predictor.maxEvents <= 0) {
    return null
  }
  const maximumPathLength = puckConfig.maxSpeed * predictor.horizon
  const xWallBound = Math.ceil(maximumPathLength / (bounds.xMax - bounds.xMin)) + 1
  const yWallBound = Math.ceil(maximumPathLength / (bounds.yMax - bounds.yMin)) + 1
  const wallAndGoalBound = xWallBound + (2 * yWallBound)
  const derivedEventBound = (2 * wallAndGoalBound) + 1
  if (!Number.isSafeInteger(derivedEventBound)
    || derivedEventBound > MAX_PREDICTION_EVENTS
    || predictor.maxEvents < derivedEventBound) return null

  return {
    table,
    bounds,
    drag: puckConfig.drag,
    restitution: puckConfig.wallRestitution,
    maxSpeed: puckConfig.maxSpeed,
    puckRadius: puckConfig.radius,
    horizon: predictor.horizon,
    eventLimit: derivedEventBound,
  }
}

function foldUnfoldedX(unfoldedX, width) {
  const period = width * 2
  const phase = ((unfoldedX % period) + period) % period
  return phase <= width ? phase : period - phase
}

function solveBoundedAnalyticCrossings(puck, line, config) {
  const parameters = predictionParameters(config)
  if (!parameters) return null

  const { table, bounds, drag, restitution, maxSpeed, horizon, eventLimit } = parameters
  const { axis, value } = line
  if ((axis !== 'x' && axis !== 'y') || !isFiniteNumber(value)) {
    throw new TypeError("line must be { axis: 'x'|'y', value: finite number }")
  }
  const isTopScorePlane = axis === 'y' && value === table.yMin
  const isBottomScorePlane = axis === 'y' && value === table.yMax
  const minimum = axis === 'x' ? bounds.xMin : table.yMin
  const maximum = axis === 'x' ? bounds.xMax : table.yMax
  if (value < minimum || value > maximum) return []
  if (axis === 'y' && !isTopScorePlane && !isBottomScorePlane
    && (value < bounds.yMin || value > bounds.yMax)) return []

  const { px, py, pvx, pvy } = puck
  if (![px, py, pvx, pvy].every(isFiniteNumber)
    || px < bounds.xMin || px > bounds.xMax
    || py < bounds.yMin || py > bounds.yMax) return null
  const initialSpeed = Math.hypot(pvx, pvy)
  if (!Number.isFinite(initialSpeed) || initialSpeed > maxSpeed * (1 + 1e-12)) return null
  if (initialSpeed === 0) return []
  const puckRadius = isFiniteNumber(puck.radius) && puck.radius > 0
    ? puck.radius
    : parameters.puckRadius

  const crossings = []
  let x = px
  let y = py
  let vx = pvx
  let vy = pvy
  let elapsed = 0
  let bounceCount = 0
  let eventsUsed = 0
  let inGoalMouth = null
  const width = bounds.xMax - bounds.xMin
  const openingMin = table.goalXMin + puckRadius
  const openingMax = table.goalXMax - puckRadius
  const openingContains = (x) => x >= openingMin && x <= openingMax

  // Each iteration resolves one analytic wall/end event, never a frame step.
  // The derived event budget covers both wall families, score-plane checks,
  // and at most one requested-line crossing per resulting flight segment.
  for (let segment = 0; segment <= eventLimit && elapsed < horizon; segment += 1) {
    const speed = Math.hypot(vx, vy)
    if (!Number.isFinite(speed) || speed === 0) break
    const unitX = vx / speed
    const unitY = vy / speed
    const axisVelocity = axis === 'x' ? unitX : unitY
    const axisPosition = axis === 'x' ? x : y
    const delta = value - axisPosition
    const lineDistance = axisVelocity !== 0 && delta * axisVelocity > DISTANCE_EPSILON
      ? Math.abs(delta / axisVelocity)
      : Infinity
    const lineTime = Number.isFinite(lineDistance)
      ? dragTravelTime(lineDistance, speed, drag)
      : null

    const wallX = vx > 0 ? bounds.xMax : bounds.xMin
    const xWallDistance = vx === 0 ? Infinity : (wallX - x) / unitX
    if (xWallDistance < -DISTANCE_EPSILON) return null
    const distanceToXWall = Number.isFinite(xWallDistance) ? Math.max(0, xWallDistance) : Infinity
    const xWallTime = Number.isFinite(distanceToXWall)
      ? dragTravelTime(distanceToXWall, speed, drag)
      : null
    const yWall = vy > 0 ? bounds.yMax : bounds.yMin
    const scorePlane = vy > 0 ? table.yMax : table.yMin
    const yEventDistance = vy === 0
      ? Infinity
      : inGoalMouth
        ? Math.max(0, (scorePlane - y) / unitY)
        : Math.max(0, (yWall - y) / unitY)
    const yEventTime = Number.isFinite(yEventDistance)
      ? dragTravelTime(yEventDistance, speed, drag)
      : null
    const eventDistance = Math.min(distanceToXWall, yEventDistance)
    const eventTime = xWallTime === null && yEventTime === null
      ? null
      : Math.min(xWallTime ?? Infinity, yEventTime ?? Infinity)

    if (lineTime !== null
      && lineTime <= horizon - elapsed
      && lineDistance <= eventDistance + DISTANCE_EPSILON
      && !isTopScorePlane && !isBottomScorePlane) {
      if (eventsUsed >= eventLimit) return null
      const decay = drag === 0 ? 1 : Math.exp(-drag * lineTime)
      let hitX = x + unitX * lineDistance
      let hitY = y + unitY * lineDistance
      if (axis === 'x') hitX = value
      else hitY = value
      // For the elastic, drag-free baseline, use the unfolded x coordinate
      // across all analytically resolved side and end banks.
      if (axis === 'y' && drag === 0 && restitution === 1) {
        hitX = bounds.xMin + foldUnfoldedX(px - bounds.xMin + pvx * (elapsed + lineTime), width)
      }
      crossings.push({
        x: hitX,
        y: hitY,
        tHit: elapsed + lineTime,
        incomingVelocity: { vx: vx * decay, vy: vy * decay },
        bounceCount,
      })
      eventsUsed += 1
    }

    if (eventTime === null || eventTime > horizon - elapsed) break
    if (eventsUsed >= eventLimit) return null

    const decay = drag === 0 ? 1 : Math.exp(-drag * eventTime)
    const hitXWall = Math.abs(distanceToXWall - eventDistance) <= DISTANCE_EPSILON
    const hitYEvent = Math.abs(yEventDistance - eventDistance) <= DISTANCE_EPSILON
    x += unitX * eventDistance
    y += unitY * eventDistance
    if (hitXWall) x = wallX
    if (hitYEvent) y = inGoalMouth ? scorePlane : yWall
    vx *= decay
    vy *= decay
    elapsed += eventTime

    if (hitXWall) {
      vx = -vx * restitution
      bounceCount += 1
      eventsUsed += 1
    }

    if (hitYEvent) {
      eventsUsed += 1
      if (inGoalMouth) {
        if (openingContains(x)) {
          if ((isTopScorePlane && inGoalMouth === 'top')
            || (isBottomScorePlane && inGoalMouth === 'bottom')) {
            crossings.push({
              x,
              y: scorePlane,
              tHit: elapsed,
              incomingVelocity: { vx, vy },
              bounceCount,
            })
          }
          return crossings
        }
        y = inGoalMouth === 'top' ? bounds.yMin : bounds.yMax
        vy = -vy * restitution
        bounceCount += 1
        inGoalMouth = null
      } else if (openingContains(x)) {
        inGoalMouth = vy < 0 ? 'top' : 'bottom'
      } else {
        vy = -vy * restitution
        bounceCount += 1
      }
    }

    if (eventsUsed > eventLimit) return null
    if (elapsed >= horizon) break
  }
  if (elapsed < horizon && eventsUsed >= eventLimit) return null
  return crossings
}

export function predictLineCrossings(puck, line, config) {
  const crossings = solveBoundedAnalyticCrossings(puck, line, config)
  return { crossings: crossings ?? [], overflow: crossings === null }
}

export function predictGoalArrivals(puck, config, side) {
  const { table, puck: puckConfig } = config ?? {}
  const radius = isFiniteNumber(puck?.radius) && puck.radius > 0
    ? puck.radius
    : puckConfig?.radius
  const targetY = side === 'top'
    ? table?.yMin
    : side === 'bottom'
      ? table?.yMax
      : null
  if (targetY === null) throw new RangeError("side must be either 'top' or 'bottom'")
  if (!table?.puckCenterBounds
    || !isFiniteNumber(table?.goalXMin) || !isFiniteNumber(table?.goalXMax)
    || !isFiniteNumber(radius) || radius <= 0) return { arrivals: [], overflow: true }

  const result = predictLineCrossings(puck, { axis: 'y', value: targetY }, config)
  if (result.overflow) return { arrivals: [], overflow: true }
  const openingMin = table.goalXMin + radius
  const openingMax = table.goalXMax - radius
  return {
    arrivals: result.crossings.filter(({ x }) => x >= openingMin && x <= openingMax),
    overflow: false,
  }
}
