import { normalizeRouteOptions } from '../../../shared/staged-run.mjs'

const stageCount = 3

export function routeLengthOptions(startStage) {
  const route = normalizeRouteOptions({ startStage, routeLength: 1 }, stageCount)
  return Array.from({ length: stageCount - route.startStage }, (_, index) => index + 1)
}

export function updateRouteSettings(current, patch = {}) {
  const route = normalizeRouteOptions(current, stageCount)
  const startStage = patch.startStage === undefined ? route.startStage : patch.startStage
  const routeLength = patch.routeLength === undefined ? route.routeLength : patch.routeLength
  const validLengths = routeLengthOptions(startStage)
  const nextLength = patch.startStage === undefined
    ? routeLength
    : Math.min(routeLength, validLengths.at(-1))

  return normalizeRouteOptions({ startStage, routeLength: nextLength }, stageCount)
}
