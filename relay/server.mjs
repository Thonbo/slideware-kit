/**
 * Slideware relay — links the deck (browser on the laptop) to the speaker app
 * (Android phone) over the local network.
 *
 *   deck  ── ws ──▶  relay  ◀── ws ──  phone
 *
 * The deck is the only writer of state; the phone sends commands. The relay is
 * dumb on purpose: it fans every message out to every other client and caches
 * the last `meta` and `state`, so a phone that joins late (or reconnects after
 * Wi-Fi drops) paints the right slide immediately.
 *
 * Run:   node relay/server.mjs            (port 8787, or PORT=…)
 * Deck:  http://localhost:5199/?relay=localhost:8787
 * Phone: enter the LAN address this prints.
 *
 * A PIN keeps a stranger on venue Wi-Fi from driving your deck: set PIN=1234 and
 * the phone must send it in its role message.
 */
import { WebSocketServer } from 'ws'
import { networkInterfaces } from 'node:os'

const PORT = Number(process.env.PORT ?? 8787)
const PIN = process.env.PIN ?? ''

const wss = new WebSocketServer({ port: PORT })
let lastMeta = null
let lastState = null

wss.on('connection', (ws, req) => {
  ws.role = 'unknown'
  ws.authed = PIN === ''

  ws.on('message', raw => {
    let msg
    try { msg = JSON.parse(String(raw)) } catch { return }

    if (msg.kind === 'role') {
      ws.role = msg.role
      if (PIN && msg.pin === PIN) ws.authed = true
      if (ws.role === 'deck') ws.authed = true // the deck runs on this machine
      if (!ws.authed) { ws.close(4001, 'bad pin'); return }
      log(`${ws.role} connected from ${req.socket.remoteAddress}`)
      if (ws.role !== 'deck') {
        if (lastMeta) ws.send(JSON.stringify(lastMeta))
        if (lastState) ws.send(JSON.stringify(lastState))
        broadcast(ws, { kind: 'hello' }) // ask the deck for fresh state
      }
      return
    }
    if (!ws.authed) return
    if (msg.kind === 'meta') lastMeta = msg
    if (msg.kind === 'state') lastState = msg
    broadcast(ws, msg)
  })

  ws.on('close', () => log(`${ws.role} disconnected`))
})

function broadcast(from, msg) {
  const data = JSON.stringify(msg)
  for (const c of wss.clients) if (c !== from && c.readyState === 1) c.send(data)
}

function log(s) {
  console.log(`[relay ${new Date().toLocaleTimeString()}] ${s}`)
}

const lan = Object.values(networkInterfaces()).flat()
  .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address)
console.log(`Slideware relay on port ${PORT}${PIN ? ' (PIN required)' : ''}`)
console.log(`  deck:  ?relay=localhost:${PORT}`)
for (const ip of lan) console.log(`  phone: ${ip}:${PORT}`)
