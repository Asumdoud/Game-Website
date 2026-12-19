export default function LobbyVisibilitySetting({
  room,
  host,
  connected,
  action,
}) {
  const continuouslyListed = room.type === 'songless-multiplayer'
  const practice = room.type === 'cards' && room.cardOptions?.mode === 'practice'

  if (
    room.type === 'fermi' ||
    practice ||
    !(room.phase === 'lobby' || continuouslyListed)
  ) {
    return null
  }

  return (
    <div className="lobby-visibility-setting">
      <button
        className={`public-lobby-switch ${room.listed ? 'is-public' : ''}`}
        type="button"
        role="switch"
        aria-checked={room.listed}
        disabled={!host || !connected}
        onClick={() => action({ type: 'visibility', listed: !room.listed })}
      >
        <span aria-hidden="true"><i /></span>
        <span>
          <strong>{room.listed ? 'Public lobby' : 'Private lobby'}</strong>
          <small>
            {room.listed
              ? 'Visible on the home page'
              : host
                ? 'Show this room on the home page'
                : 'Only the host can change visibility'}
          </small>
        </span>
      </button>
    </div>
  )
}
