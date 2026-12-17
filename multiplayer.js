export function joinRoom(settings, code, name, receive, failed) {
  const url = import.meta.env.VITE_RACE_URL || new URL('/race', location.href).href.replace(/^http/, 'ws')
  const socket = new WebSocket(url)
  const send = data => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
  }
  const timeout = setTimeout(() => socket.close(), 10000)
  socket.onopen = () => send({ type: 'join', settings, code, name })
  socket.onmessage = event => {
    clearTimeout(timeout)
    receive(JSON.parse(event.data))
  }
  socket.onclose = event => {
    clearTimeout(timeout)
    failed(event.reason || 'Race server unavailable. Open the address from npm run race on the host computer.')
  }
  return {
    send,
    close() {
      clearTimeout(timeout)
      socket.onmessage = socket.onclose = null
      socket.close()
    },
  }
}
