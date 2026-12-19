import { sortOnlineNames } from './presence.js'

const statusMessages = {
  connecting: 'Connecting to the club…',
  disconnected: 'Connection lost. Reconnecting…',
  unavailable: 'The online roster is unavailable right now.',
  unsigned: 'The roster is available to signed-in club members.',
}

export function OnlineMembers({ users, status }) {
  const onlineNames =
    status === 'ready' && Array.isArray(users)
      ? sortOnlineNames(users.filter((name) => typeof name === 'string'))
      : []

  return (
    <section className="online-members" aria-labelledby="online-members-title">
      <div className="online-members-heading">
        <div>
          <div className="eyebrow">Around the club</div>
          <h2 id="online-members-title">Online now</h2>
        </div>
        {status === 'ready' && (
          <p className="online-members-count" role="status" aria-live="polite">
            {onlineNames.length} online
          </p>
        )}
      </div>
      {status === 'ready' ? (
        onlineNames.length ? (
          <ul className="online-member-list" aria-label="Online members" tabIndex={0}>
            {onlineNames.map((name, index) => (
              <li key={`${name}-${index}`}>
                <span className="online-member-dot" aria-hidden="true" />
                <span>{name}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="online-members-message">No members are online right now.</p>
        )
      ) : (
        <p className="online-members-message">
          {statusMessages[status] || statusMessages.connecting}
        </p>
      )}
    </section>
  )
}
