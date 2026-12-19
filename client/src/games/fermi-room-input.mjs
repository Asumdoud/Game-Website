export function getFermiRoomInput(saved, roundKey) {
  return saved?.roundKey === roundKey
    ? saved
    : { roundKey, value: '' }
}
