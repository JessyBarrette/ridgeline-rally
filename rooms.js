import { randomBytes } from 'node:crypto'
import { WebSocketServer } from 'ws'
import { lengths, periods, colors, humanSeats, difficulties, defaultDifficulty } from './grid.js'
import { conditions } from './weather.js'

export function attachRaces(server, countdown = 6500, now = () => performance.now()) {
  const rooms = new Map()
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/race') return
    const { origin, host } = request.headers
    if (origin && origin !== 'http://' + host && origin !== 'https://' + host &&
        origin !== process.env.RACE_ORIGIN) return socket.destroy()
    sockets.handleUpgrade(request, socket, head, connect)
  })
  const heartbeat = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
  }, 15000)
  server.on('close', () => clearInterval(heartbeat))
  function connect(ws) {
    ws.alive = true
    ws.on('pong', () => ws.alive = true)
    ws.on('error', () => ws.terminate())
    let room
    const reject = reason => ws.close(4000, reason)
    const timeout = setTimeout(() => reject('Connection timed out'), 10000)
    function broadcast(data, except) {
      const message = JSON.stringify(data)
      for (const peer of room.players) {
        if (peer !== except && peer.bufferedAmount < 65536) peer.send(message)
      }
    }
    function lobby() {
      broadcast({ type: 'lobby', code: room.code, settings: room.settings,
        players: room.players.map(p => ({ id: p.id, name: p.driver })) })
    }
    function startIfReady() {
      if (room.loading && room.players.every(p => p.loaded)) {
        room.loading = false
        room.start = now() + countdown
        broadcast({ type: 'start', countdown })
      }
    }
    ws.on('message', raw => {
      let msg
      try { msg = JSON.parse(raw) } catch { return reject('Invalid packet') }
      if (!msg || ws.readyState !== 1) return
      if (!room) {
        if (msg.type !== 'join') return reject('Join a room first')
        if (!msg.code) {
          const { stage, weather, period, difficulty = defaultDifficulty } = msg.settings ?? {}
          if (!Number.isInteger(stage) || !lengths[stage] || !Number.isInteger(weather) ||
              !conditions[weather] || !periods.includes(period) || !difficulties.includes(difficulty)) return reject('Invalid stage settings')
          let code
          do { code = randomBytes(2).toString('hex').toUpperCase() } while (rooms.has(code))
          rooms.set(code, { code, settings: { stage, weather, period, difficulty }, players: [] })
          msg.code = code
        }
        const target = rooms.get(msg.code)
        if (!target) return reject('Room not found')
        if (target.loading || target.start) return reject('Race already underway')
        if (target.players.length >= humanSeats) return reject('Room full')
        clearTimeout(timeout)
        room = target
        ws.id = colors.findIndex((_, i) => !room.players.some(p => p.id === i))
        ws.driver = String(msg.name ?? '').replace(/[^a-z0-9 _-]/gi, '').trim().slice(0, 12) || 'Driver ' + (ws.id + 1)
        room.players.push(ws)
        ws.send(JSON.stringify({ type: 'seat', id: ws.id }))
        lobby()
      } else if (msg.type === 'difficulty' && room.players[0] === ws && !room.loading && !room.start) {
        if (!difficulties.includes(msg.difficulty)) return
        room.settings.difficulty = msg.difficulty
        lobby()
      } else if (msg.type === 'launch' && room.players[0] === ws && !room.loading && !room.start) {
        room.loading = true
        broadcast({ type: 'load' })
        for (const peer of room.players) {
          peer.deadline = setTimeout(() => peer.close(4000, 'Loading timed out'), 60000)
        }
      } else if (msg.type === 'ready' && room.loading) {
        clearTimeout(ws.deadline)
        ws.loaded = true
        startIfReady()
      } else if (msg.type === 'strategy' && room.start && now() >= room.start && room.players[0] === ws) {
        const rows = msg.rows
        if (!Array.isArray(rows) || rows.length > colors.length ||
            !rows.every(row => Array.isArray(row) && row.length === 15 && row.every(Number.isFinite) &&
              Number.isInteger(row[0]) && colors[row[0]] && Math.abs(row[1]) === 2.1 &&
              row.slice(2).every(n => Number.isInteger(n) && Math.abs(n) < 10000000) &&
              row[2] >= 0 && row[2] <= 94000 && row[4] >= 0 && row[4] <= (now() - room.start) * 0.06 + 60 &&
              row[5] >= 0 && row[5] <= 1000 * lengths[room.settings.stage] && Math.abs(row[12]) <= 1 &&
              row[14] >= 0 && row[14] <= 1000)) return
        broadcast({ type: 'strategy', rows }, ws)
      } else if (msg.type === 'contact' && room.start && now() >= room.start && room.players[0] === ws) {
        // Only one simulation resolves a pair. Each participant acknowledges
        // the correction in its next drive packet, so stale poses can't undo it.
        const hit = msg.hit
        if (!Array.isArray(hit) || hit.length !== 8 || !hit.every(Number.isFinite)) return
        const [id, s, x, speed, shove, impact, tick, revision] = hit
        if (!Number.isInteger(id) || !colors[id] || s < 0 || s > lengths[room.settings.stage] ||
            Math.abs(x) > 10000 || Math.abs(speed) > 94 || Math.abs(shove) > 18 ||
            impact < 0 || impact > 250 || !Number.isSafeInteger(tick) || tick < 0 ||
            tick > (now() - room.start) * 0.06 + 60 || !Number.isSafeInteger(revision)) return
        broadcast({ type: 'contact', hit }, ws)
      } else if (msg.type === 'drive' && room.start && !ws.done) {
        const time = (now() - room.start) / 1000
        const p = msg.pose
        if (time < 0 || !Array.isArray(p) || ![8, 10].includes(p.length) ||
            !p.every(n => Number.isFinite(n) && Math.abs(n) < 10000)) return
        const end = lengths[room.settings.stage]
        if (p[0] < 0 || p[0] > end || p[0] > 10 + 100 * time) return
        ws.done = p[0] === end
        const revision = Number.isSafeInteger(msg.revision) ? msg.revision : 0
        broadcast({ type: 'drive', id: ws.id, pose: p, revision, stamp: time, time: ws.done ? time : null }, ws.done ? null : ws)
      }
    })
    ws.on('close', () => {
      clearTimeout(timeout)
      clearTimeout(ws.deadline)
      if (!room) return
      room.players.splice(room.players.indexOf(ws), 1)
      if (!room.players.length) rooms.delete(room.code)
      else if (!room.start && !room.loading) lobby()
      else {
        broadcast({ type: 'out', id: ws.id, finished: ws.done, host: room.players[0].id })
        startIfReady()
      }
    })
  }
}
