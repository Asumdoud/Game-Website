const GEOMETRY_EPSILON = 1e-8
const VECTOR_EPSILON = 1e-12
const MAX_ARC_STEP = Math.PI / 18
const TAU = Math.PI * 2

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function limitVector(vx, vy, maximum) {
  const speed = Math.hypot(vx, vy)
  if (speed <= maximum || speed === 0) return { vx, vy }
  const scale = maximum / speed
  return { vx: vx * scale, vy: vy * scale }
}

function malletPosition(mallet) {
  if (!finite(mallet?.mx) || !finite(mallet?.my)) return null
  return { x: mallet.mx, y: mallet.my }
}

function malletVelocity(mallet) {
  const vx = mallet?.mvx ?? 0
  const vy = mallet?.mvy ?? 0
  if (!finite(vx) || !finite(vy)) return null
  return { vx, vy }
}

/**
 * Estimates the earliest one-dimensional arrival along the target bearing.
 * Acceleration is applied toward the target until the speed cap, then travel
 * continues at that cap. A negative projected velocity is therefore first
 * brought through zero rather than being treated as forward travel.
 */
export function timeToTarget(mallet, target, limits) {
  const position = malletPosition(mallet)
  const velocity = malletVelocity(mallet)
  if (!position || !velocity || !finite(target?.x) || !finite(target?.y)) return Infinity

  const dx = target.x - position.x
  const dy = target.y - position.y
  const distance = Math.hypot(dx, dy)
  if (!finite(distance)) return Infinity
  if (distance === 0) return 0

  const maxSpeed = limits?.maxSpeed
  const acceleration = limits?.maxAcceleration
  if (!finite(maxSpeed) || maxSpeed <= 0 || !finite(acceleration) || acceleration < 0) return Infinity

  const initialSpeed = Math.hypot(velocity.vx, velocity.vy)
  if (!finite(initialSpeed) || initialSpeed > maxSpeed + GEOMETRY_EPSILON) return Infinity
  const directionX = dx / distance
  const directionY = dy / distance
  const projectedSpeed = clamp(velocity.vx * directionX + velocity.vy * directionY, -maxSpeed, maxSpeed)

  if (acceleration === 0) {
    return projectedSpeed > VECTOR_EPSILON ? distance / projectedSpeed : Infinity
  }

  const transitionTime = (maxSpeed - projectedSpeed) / acceleration
  const transitionDistance = (maxSpeed * maxSpeed - projectedSpeed * projectedSpeed) / (2 * acceleration)
  if (distance <= transitionDistance) {
    const discriminant = projectedSpeed * projectedSpeed + (2 * acceleration * distance)
    if (!finite(discriminant) || discriminant < 0) return Infinity
    const root = Math.sqrt(discriminant)
    // Avoid cancellation when the mallet is already moving toward the target.
    const time = projectedSpeed >= 0
      ? (2 * distance) / (root + projectedSpeed)
      : (root - projectedSpeed) / acceleration
    return finite(time) && time >= 0 ? time : Infinity
  }

  const time = transitionTime + (distance - transitionDistance) / maxSpeed
  return finite(time) && time >= 0 ? time : Infinity
}

/**
 * Places the mallet behind the puck relative to the shot direction. A
 * dedicated contactGap can override the configured safety margin; the latter
 * is the default gap for the current duel config.
 */
export function createContactTarget(puck, shotNormal, config) {
  const px = puck?.px
  const py = puck?.py
  const puckRadius = puck?.radius ?? config?.puck?.radius
  const malletRadius = config?.mallet?.radius
  const gap = config?.mallet?.contactGap
    ?? config?.controller?.contactGap
    ?? config?.mallet?.safetyMargin
  const normalX = shotNormal?.x
  const normalY = shotNormal?.y
  const normalLength = Math.hypot(normalX, normalY)
  const maxSpeed = config?.mallet?.maxSpeed
  const configuredFollowThrough = config?.mallet?.followThroughSpeed
    ?? config?.controller?.followThroughSpeed
  const followThroughSpeed = configuredFollowThrough ?? (maxSpeed * 0.5)

  if (![px, py, puckRadius, malletRadius, gap, normalLength, maxSpeed, followThroughSpeed].every(finite)
    || puckRadius <= 0 || malletRadius <= 0 || gap < 0 || normalLength <= VECTOR_EPSILON
    || maxSpeed <= 0 || followThroughSpeed <= 0) {
    throw new RangeError('contact target requires finite puck, normal, and actuator parameters')
  }

  const nx = normalX / normalLength
  const ny = normalY / normalLength
  const offset = puckRadius + malletRadius + gap
  const speed = Math.min(maxSpeed, followThroughSpeed)
  return {
    x: px - nx * offset,
    y: py - ny * offset,
    followThrough: { vx: nx * speed, vy: ny * speed },
  }
}

/**
 * Creates a velocity request for the physics layer. Near a contact waypoint,
 * a supplied follow-through direction replaces the usual arrival braking
 * target; the same acceleration and speed caps still apply.
 */
export function targetVelocityForWaypoint(mallet, waypoint, limits, dt, followThrough = null) {
  const position = malletPosition(mallet)
  const current = malletVelocity(mallet)
  const maxSpeed = limits?.maxSpeed
  const maxAcceleration = limits?.maxAcceleration
  if (!position || !current || !finite(waypoint?.x) || !finite(waypoint?.y)
    || !finite(maxSpeed) || maxSpeed <= 0 || !finite(maxAcceleration) || maxAcceleration < 0
    || !finite(dt) || dt <= 0) return { vx: 0, vy: 0 }

  const currentSpeed = Math.hypot(current.vx, current.vy)
  if (!finite(currentSpeed) || currentSpeed > maxSpeed + GEOMETRY_EPSILON) return { vx: 0, vy: 0 }

  const dx = waypoint.x - position.x
  const dy = waypoint.y - position.y
  const distance = Math.hypot(dx, dy)
  if (!finite(distance)) return { vx: 0, vy: 0 }

  let desired
  const followX = followThrough?.vx
  const followY = followThrough?.vy
  const followSpeed = Math.hypot(followX, followY)
  const contactNeighborhood = Math.max(VECTOR_EPSILON, maxSpeed * dt)
  if (finite(followSpeed) && followSpeed > VECTOR_EPSILON && distance <= contactNeighborhood) {
    const speed = Math.min(maxSpeed, followSpeed)
    desired = { vx: followX / followSpeed * speed, vy: followY / followSpeed * speed }
  } else if (distance === 0) {
    desired = { vx: 0, vy: 0 }
  } else {
    const speed = Math.min(maxSpeed, distance / dt)
    desired = { vx: (dx / distance) * speed, vy: (dy / distance) * speed }
  }

  const maximumDelta = maxAcceleration * dt
  const delta = limitVector(desired.vx - current.vx, desired.vy - current.vy, maximumDelta)
  return limitVector(current.vx + delta.vx, current.vy + delta.vy, maxSpeed)
}

function normalizeAngle(angle) {
  const normalized = angle % TAU
  return normalized < 0 ? normalized + TAU : normalized
}

function tangentAngles(point, center, radius) {
  const dx = point.x - center.x
  const dy = point.y - center.y
  const distance = Math.hypot(dx, dy)
  if (!finite(distance) || distance < radius - GEOMETRY_EPSILON) return []
  const base = Math.atan2(dy, dx)
  const offset = Math.acos(clamp(radius / Math.max(radius, distance), -1, 1))
  if (offset <= VECTOR_EPSILON) return [normalizeAngle(base)]
  return [normalizeAngle(base + offset), normalizeAngle(base - offset)]
}

function pointOnCircle(center, radius, angle) {
  return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) }
}

function directedAngleDelta(from, to, direction) {
  if (direction > 0) return normalizeAngle(to - from)
  return -normalizeAngle(from - to)
}

function tangentIntersection(center, radius, fromAngle, toAngle) {
  const halfDelta = (toAngle - fromAngle) / 2
  const cosine = Math.cos(halfDelta)
  if (cosine <= VECTOR_EPSILON) return null
  const midpoint = (fromAngle + toAngle) / 2
  const distance = radius / cosine
  return { x: center.x + distance * Math.cos(midpoint), y: center.y + distance * Math.sin(midpoint) }
}

function compactPath(path) {
  const compact = []
  for (const point of path) {
    const previous = compact.at(-1)
    if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) > VECTOR_EPSILON) {
      compact.push(point)
    }
  }
  return compact
}

function buildRoute(start, target, center, radius, startAngle, targetAngle, direction) {
  const startTouch = pointOnCircle(center, radius, startAngle)
  const targetTouch = pointOnCircle(center, radius, targetAngle)
  const delta = directedAngleDelta(startAngle, targetAngle, direction)
  const steps = Math.ceil(Math.abs(delta) / MAX_ARC_STEP)
  const path = [start, startTouch]

  for (let index = 1; index <= steps; index += 1) {
    const previousAngle = startAngle + (delta * (index - 1)) / steps
    const nextAngle = startAngle + (delta * index) / steps
    const vertex = tangentIntersection(center, radius, previousAngle, nextAngle)
    if (!vertex) return null
    path.push(vertex)
  }
  path.push(targetTouch, target)
  const compact = compactPath(path)
  compact[compact.length - 1] = target
  return compact
}

function buildClockwiseAndCounterClockwiseRoutes(start, target, center, radius) {
  const starts = tangentAngles(start, center, radius)
  const ends = tangentAngles(target, center, radius)
  if (starts.length === 0 || ends.length === 0) return []

  const routes = []
  for (const startAngle of starts) {
    for (const targetAngle of ends) {
      for (const direction of [-1, 1]) {
        const route = buildRoute(start, target, center, radius, startAngle, targetAngle, direction)
        if (route) routes.push(route)
      }
    }
  }
  return routes
}

function pointSegmentDistance(point, start, end) {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y)
  const t = clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1)
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy))
}

function pointInsideBounds(point, bounds) {
  return point.x >= bounds.xMin - GEOMETRY_EPSILON
    && point.x <= bounds.xMax + GEOMETRY_EPSILON
    && point.y >= bounds.yMin - GEOMETRY_EPSILON
    && point.y <= bounds.yMax + GEOMETRY_EPSILON
}

function sweptPathHasClearance(route, puck, clearance, bounds) {
  if (route.length < 2 || route.some((point) => !finite(point.x) || !finite(point.y)
    || !pointInsideBounds(point, bounds))) return false

  for (let index = 1; index < route.length; index += 1) {
    const start = route[index - 1]
    const end = route[index]
    // The exact closest point on each straight swept segment is checked, not
    // just the waypoint endpoints or a finite sample of the path.
    if (pointSegmentDistance({ x: puck.px, y: puck.py }, start, end) < clearance - GEOMETRY_EPSILON) {
      return false
    }
  }
  return true
}

function routeLength(route) {
  let length = 0
  for (let index = 1; index < route.length; index += 1) {
    length += Math.hypot(route[index].x - route[index - 1].x, route[index].y - route[index - 1].y)
  }
  return length
}

function shortestRoute(routes) {
  let best = null
  let bestLength = Infinity
  for (const route of routes) {
    const length = routeLength(route)
    if (length < bestLength) {
      best = route
      bestLength = length
    }
  }
  return best
}

/**
 * Plans a tangent-segment detour around the puck's inflated clearance disc.
 * Every returned segment is checked analytically for closest-point clearance
 * and against the radius-inset bot rectangle before it can be selected.
 */
export function planSafeDetour(mallet, puck, contactPoint, config) {
  const start = malletPosition(mallet)
  const px = puck?.px
  const py = puck?.py
  const table = config?.table
  const botHalf = table?.botHalf
  const malletRadius = config?.mallet?.radius
  const puckRadius = puck?.radius ?? config?.puck?.radius
  const safetyMargin = config?.mallet?.safetyMargin
  const bounds = {
    xMin: table?.xMin + malletRadius,
    xMax: table?.xMax - malletRadius,
    yMin: Math.max(table?.yMin, botHalf?.yMin) + malletRadius,
    yMax: Math.min(table?.yMax, botHalf?.yMax) - malletRadius,
  }

  if (!start || !finite(px) || !finite(py) || !finite(contactPoint?.x) || !finite(contactPoint?.y)
    || ![malletRadius, puckRadius, safetyMargin, ...Object.values(bounds)].every(finite)
    || malletRadius <= 0 || puckRadius <= 0 || safetyMargin < 0
    || bounds.xMax < bounds.xMin || bounds.yMax < bounds.yMin) {
    return { waypoints: [], safe: false }
  }

  const puckCenter = { x: px, y: py }
  const target = { x: contactPoint.x, y: contactPoint.y }
  const clearance = puckRadius + malletRadius + safetyMargin
  if (!finite(clearance) || clearance <= 0) return { waypoints: [], safe: false }

  const direct = [start, target]
  if (sweptPathHasClearance(direct, puck, clearance, bounds)) {
    return { waypoints: [target], safe: true }
  }

  const candidates = buildClockwiseAndCounterClockwiseRoutes(start, target, puckCenter, clearance)
  const safeRoutes = candidates.filter((route) => sweptPathHasClearance(route, puck, clearance, bounds))
  const chosen = shortestRoute(safeRoutes)
  return chosen
    ? { waypoints: chosen.slice(1), safe: true }
    : { waypoints: [], safe: false }
}
