export function sortOnlineNames(names) {
  return [...names].sort((left, right) =>
    left.localeCompare(right, undefined, { sensitivity: 'base' }),
  )
}
