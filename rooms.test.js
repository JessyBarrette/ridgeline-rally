import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { attachRaces } from './rooms.js'

test('room membership, host control, shared start, relay, finish and disconnect', { timeout: 5000 }, async t => {
  const server = createServer()
  let now = 100
  attachRaces(server, 3000, () => now)
  const clients = []
  t.after(() => {
    for (const ws of clients) ws.terminate()
    server.close()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const settings = { stage: 4, weather: 1, period: 'Night', difficulty: 'Rookie' }
  async function join(code) {
    const ws = new WebSocket('ws://127.0.0.1:' + server.address().port + '/race')
    clients.push(ws)
    const messages = []
    ws.on('message', data => messages.push(JSON.parse(data)))
    await once(ws, 'open')
    const send = (type, extra) => ws.send(JSON.stringify({ type, ...extra }))
    send('join', { name: '<Sam>', code, settings })
    async function next(type) {
      while (!messages.length) await once(ws, 'message')
      const msg = messages.shift()
      assert.equal(msg.type, type)
      return msg
    }
    return { ws, send, next }
  }
  const a = await join()
  assert.equal((await a.next('seat')).id, 0)
  const { code } = await a.next('lobby')
  const b = await join(code)
  assert.equal((await b.next('seat')).id, 1)
  const lobby = await b.next('lobby')
  assert.deepEqual(lobby.settings, settings)
  assert.equal(lobby.players[0].name, 'Sam')
  await a.next('lobby')
  b.send('difficulty', { difficulty: 'Pro' })
  a.send('difficulty', { difficulty: 'invalid' })
  a.send('difficulty', { difficulty: 'Sport' })
  for (const peer of [a,b]) assert.equal((await peer.next('lobby')).settings.difficulty, 'Sport')
  b.send('launch')
  const c = await join(code)
  await c.next('seat')
  await Promise.all([a,b,c].map(p => p.next('lobby')))
  a.send('launch')
  for (const p of [a,b,c]) {
    await p.next('load')
    p.send('ready')
  }
  for (const p of [a,b,c]) assert.equal((await p.next('start')).countdown, 3000)
  a.send('difficulty', { difficulty: 'Pro' })
  const late = await join(code)
  assert.equal((await once(late.ws, 'close'))[0], 4000)
  now += 4000
  const pose = [800, 1, 2, 0, 0, 0, 20, 0]
  b.send('drive', { pose })
  b.send('drive', { pose: [8, ...pose.slice(1)] })
  assert.equal((await a.next('drive')).pose[0], 8)
  const rows = [[7, -2.1, 45000, 3200, 60, 30000, -2300, 13000, 0, 0, -1, -200, 0, 0, 500]]
  b.send('strategy', { rows })
  a.send('strategy', { rows })
  assert.deepEqual((await b.next('strategy')).rows, rows)
  const hit = [1, 8, 2, 15, 3, 10, 60, 1]
  b.send('contact', { hit })
  a.send('contact', { hit })
  assert.deepEqual((await b.next('contact')).hit, hit)
  b.send('drive', { pose: [9, 2, 2, 0, 0, 0, 15, 0, 3, 0], revision: 1 })
  assert.equal((await a.next('drive')).revision, 1)
  now += 40000
  b.send('drive', { pose })
  assert.equal((await a.next('drive')).time, 41)
  assert.equal((await b.next('drive')).time, 41)
  c.ws.close()
  assert.equal((await a.next('out')).id, 2)
})
