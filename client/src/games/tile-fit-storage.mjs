const LEGACY_TILE_FIT_BEST_KEY = 'afterhours-tile-fit-best-v1'
const BLOCK_BLAST_BEST_KEY = 'afterhours-block-blast-best-v1'

export function tileBestStorageKey(run) {
  return run?.version === 1 ? LEGACY_TILE_FIT_BEST_KEY : BLOCK_BLAST_BEST_KEY
}

export function updateTileBestScores(records, run) {
  const record = run?.version === 1 ? 'legacy' : 'blockBlast'
  const current = Number.isFinite(records?.[record]) ? records[record] : 0
  const score = Number.isFinite(run?.score) ? run.score : 0
  return { ...records, [record]: Math.max(current, score) }
}
