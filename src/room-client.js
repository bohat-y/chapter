// HTTP acknowledgements and socket snapshots can arrive in either order.
export function latestSnapshot(onChange) {
  let revision = -1;
  let held = false;
  let pending;
  function receive(next) {
    if (next.revision <= revision) return false;
    revision = next.revision;
    if (held) pending = next;
    else onChange(next);
    return true;
  }
  return {
    receive,
    hold(value) {
      held = value;
      if (!held && pending) {
        const next = pending;
        pending = undefined;
        onChange(next);
      }
    },
  };
}

export function roomClient(room, identity, { onChange, onConnection, onAction }) {
  const path = '/api/rooms/' + room;
  const snapshots = latestSnapshot(onChange);
  let socket,
    retryTimer,
    heartbeat,
    retries = 0;

  async function load() {
    const response = await fetch(path);
    if (!response.ok)
      throw new Error(
        response.status === 404
          ? 'This group does not exist. Check your invitation link.'
          : 'The notebook couldn’t be opened.',
      );
    snapshots.receive(await response.json());
  }

  // Rooms where groups meet often have a weak signal: a request that hangs counts as no connection.
  const lost = () => Object.assign(new Error('No connection. Your text is still here — try again.'), { offline: true });
  async function memberRequest(endpoint, fields, patience = 30000) {
    const auth = { id: identity.id, token: identity.token };
    let response;
    try {
      response = await fetch(path + '/' + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auth, ...fields }),
        signal: AbortSignal.timeout?.(patience),
      });
    } catch {
      throw lost();
    }
    let data;
    try {
      data = await response.json();
    } catch {
      throw lost(); // not from us: the sign-in page of some Wi-Fi, or half an answer
    }
    if (!response.ok) throw new Error(data.error || 'Couldn’t save. Try again.');
    return data;
  }

  async function command(command, patience) {
    const data = await memberRequest('command', { command }, patience);
    snapshots.receive(data.state);
    return data.state;
  }

  function connect() {
    if (socket && socket.readyState < WebSocket.CLOSING) return;
    clearTimeout(retryTimer);
    const url = new URL(path + '/socket', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const active = (socket = new WebSocket(url));
    active.onopen = () => {
      retries = 0;
      onConnection('online');
      clearInterval(heartbeat);
      heartbeat = setInterval(() => {
        if (active.readyState === WebSocket.OPEN) active.send('ping');
      }, 25000);
    };
    active.onmessage = ({ data }) => {
      if (data === 'pong') return;
      let message;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      if (message.type === 'state' && snapshots.receive(message.state) && message.actor) {
        onAction(message.actor, message.action);
      }
    };
    active.onclose = () => {
      if (socket !== active) return;
      clearInterval(heartbeat);
      onConnection('offline');
      retryTimer = setTimeout(connect, Math.min(20000, 1000 * 2 ** retries++));
    };
    active.onerror = () => active.close();
  }
  return { load, command, memberRequest, connect, hold: snapshots.hold };
}
