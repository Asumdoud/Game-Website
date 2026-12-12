export function routeOptionsAction(type, routeOptions, fields = {}) {
  return {
    type,
    ...fields,
    routeOptions: {
      startStage: routeOptions.startStage,
      routeLength: routeOptions.routeLength,
    },
  }
}

export function routeProgressLabel(run, stage = run.stage) {
  const startStage = run.startStage ?? 0
  const routeLength = run.routeLength ?? run.puzzleIds.length
  const routeStage = Math.min(stage, routeLength - 1)
  return `Tier ${startStage + routeStage + 1} / 3 · Route ${routeStage + 1} / ${routeLength}`
}
