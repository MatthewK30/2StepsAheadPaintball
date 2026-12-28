const express = require('express')
const { createServer } = require('http')
const { randomBytes, randomInt } = require('crypto')
const { Server } = require('socket.io')
const path = require('path')

const app = express()
app.disable('x-powered-by')
const httpServer = createServer(app)
// Set ALLOWED_ORIGINS (comma separated) to limit which sites may connect. No cookies are used.
const allowed = String(process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean)
const io = new Server(httpServer, {
  cors: { origin: allowed.length ? allowed : '*', methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling'],
  maxHttpBufferSize: 16 * 1024
})

app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next() })
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, file) {
    if (/\.(glb|webp|woff2|png)$/.test(file)) res.set('Cache-Control', 'public, max-age=86400')
  }
}))
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
})

/* ---------------------------------------------------------------- rules -- */
// Keep skins and maps the same as in public/js/home.js and public/game.html.
const skins = [
  { id: 'ghost', file: 'ghost.png', name: 'Ghost' },
  { id: 'caine', file: 'caine.png', name: 'Caine' },
  { id: 'jungle', file: 'jungle.png', name: 'Jungle Fog' }
]
const MOVE_SPEED = 13 // metres a second, a little over a sprint
const MOVE_SAVED = 26
const maps = ['speedball', 'funland', 'ghosttown', 'rooftop', 'castle', 'beachmansion']
const levels = ['basic', 'pro', 'elite']
const MAX_ROOMS = 2000
// These match the constants in public/game.html.
const COUNTDOWN = 3000, ROUND_TIME = 60000, SD_ROUND_TIME = 90000, FUSE = 15000, PLANT = 2500, DEFUSE = 7000
const SHOT_GAP = 250, BALL_LIFE = 2600
const LOAD_WAIT = 30000, DROP_WAIT = 20000, EMPTY_WAIT = 60000

const rooms = Object.create(null)
const TEAMS = ['red', 'blue']
const other = team => team === 'red' ? 'blue' : 'red'
const oneOf = (list, value, fallback) => list.includes(value) ? value : fallback
const cleanCode = code => String(code || '').trim().toUpperCase().slice(0, 8)
const cleanName = name => String(name || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, 16) || 'Player'
const cleanTeam = team => team === 'blue' ? 'blue' : 'red'
const cleanSkin = ({ skinId } = {}) => {
  const skin = skins.find(s => s.id === skinId) || skins[0]
  return { skinId: skin.id, skinFile: skin.file, skinName: skin.name }
}
const num = (v, limit) => Number.isFinite(v) && Math.abs(v) <= limit ? v : null
const vec = (v, limit = 400) => {
  if (!v || typeof v !== 'object') return null
  const x = num(v.x, limit), y = num(v.y, limit), z = num(v.z, limit)
  return x === null || y === null || z === null ? null : { x, y, z }
}
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no 0/O or 1/I
  for (;;) {
    let code = ''
    for (let i = 0; i < 4; i++) code += letters[randomInt(letters.length)]
    if (!rooms[code]) return code
  }
}

/* ---------------------------------------------------------------- rooms -- */
const perTeam = room => room.gameMode === '2v2' ? 2 : 1
const slotTeam = slot => slot < 2 ? 'red' : 'blue'
const onTeam = (room, team) => room.players.filter(p => p.team === team)
const botsOn = (room, team) => room.bots.filter(b => b.team === team)
const filled = (room, team) => onTeam(room, team).length + botsOn(room, team).length

// What the players in a room may see. Rejoin tokens never leave through here.
function view(room) {
  const { code, host, gameMode, map, firstTo, matchType, attackingTeam, bots, state } = room
  return {
    code, host, gameMode, map, firstTo, matchType, attackingTeam, bots, state,
    players: room.players.map(({ id, username, team, ready, connected, skinId, skinFile, skinName }) => ({ id, username, team, ready, connected, skinId, skinFile, skinName }))
  }
}
const sendLobby = room => io.to(room.code).emit('lobby_update', view(room))

function openTeam(room, wanted) {
  if (wanted && filled(room, wanted) < perTeam(room)) return wanted
  const [first, second] = filled(room, 'red') <= filled(room, 'blue') ? ['red', 'blue'] : ['blue', 'red']
  return filled(room, first) < perTeam(room) ? first : filled(room, second) < perTeam(room) ? second : ''
}

// People take the first places of a team, so a bot never sits in a person's place.
function tidyBots(room) {
  if (room.gameMode !== '2v2') { room.bots = []; return }
  room.bots = room.bots.filter(b => b.slotIndex % 2 >= onTeam(room, b.team).length)
}

function addBot(room, slotIndex, difficulty) {
  const skin = skins[randomInt(skins.length)]
  room.bots.push({ slotIndex, team: slotTeam(slotIndex), difficulty: oneOf(levels, difficulty, 'pro'), skinId: skin.id, skinFile: skin.file, skinName: skin.name })
}

function addPlayer(room, socket, data, team) {
  const player = { id: socket.id, token: randomBytes(16).toString('hex'), username: cleanName(data.username), team, ready: false, connected: true, away: false, dropTimer: null, ...cleanSkin(data) }
  room.players.push(player)
  socket.data.code = room.code
  socket.join(room.code)
  return player
}

function closeRoom(room) {
  stopMatch(room)
  room.players.forEach(p => clearTimeout(p.dropTimer))
  delete rooms[room.code]
}

function pickHost(room) {
  const host = room.players.find(p => p.id === room.host)
  if (host && host.connected) return
  const next = room.players.find(p => p.connected) || room.players[0]
  if (!next || next.id === room.host) return
  room.host = next.id
  io.to(room.code).emit('host_changed', { host: room.host })
}

function removePlayer(room, player) {
  clearTimeout(player.dropTimer)
  const m = room.match
  if (m && !m.over) eliminate(room, player.id, '', null)
  room.players = room.players.filter(p => p !== player)
  if (!room.players.length) { closeRoom(room); return }
  pickHost(room)
  io.to(room.code).emit('player_disconnected', { id: player.id, gone: true })
  if (m && !m.over) {
    const empty = TEAMS.find(team => !filled(room, team))
    if (empty) { endMatch(room); io.to(room.code).emit('match_ended', { winner: other(empty), reason: 'left' }) }
  }
  sendLobby(room)
}

// A dropped player keeps their place for a short while, so a refresh or a bad connection is not a loss.
function dropPlayer(room, player, wait) {
  player.connected = false
  clearTimeout(player.dropTimer)
  player.dropTimer = setTimeout(() => { if (rooms[room.code] === room && !player.connected) removePlayer(room, player) }, wait)
  pickHost(room)
  io.to(room.code).emit('player_disconnected', { id: player.id })
}

function takeBack(room, player, socket, data) {
  const old = player.id
  clearTimeout(player.dropTimer)
  player.id = socket.id
  player.connected = true
  player.away = false
  Object.assign(player, cleanSkin(data))
  if (room.host === old) room.host = socket.id
  const m = room.match
  if (m) {
    for (const key of ['alive', 'actors']) if (m[key].has(old)) { const v = m[key].get(old); m[key].delete(old); m[key].set(socket.id, v) }
    if (m.sd && m.sd.carrierId === old) m.sd.carrierId = socket.id
  }
  socket.data.code = room.code
  socket.join(room.code)
  pickHost(room)
  return old
}

/* ---------------------------------------------------------------- match -- */
// The server owns rounds: who is out, the score, the clock and the bomb. Clients only report what they did.
function startMatch(room) {
  stopMatch(room)
  room.state = 'playing'
  room.match = {
    round: 0, score: { red: 0, blue: 0 }, live: false, over: false, loaded: new Set(), alive: new Map(), actors: new Map(), sd: null, roundTimer: null, nextTimer: null,
    firstAttack: room.attackingTeam === 'random' ? TEAMS[randomInt(2)] : cleanTeam(room.attackingTeam)
  }
  room.match.nextTimer = setTimeout(() => startRound(room), LOAD_WAIT)
}

function stopMatch(room) {
  if (!room.match) return
  clearTimeout(room.match.roundTimer)
  clearTimeout(room.match.nextTimer)
  room.match.live = false
}

function endMatch(room) {
  stopMatch(room)
  room.match.over = true
  room.players.forEach(p => { p.ready = false })
}

const roster = room => room.players.map(p => ({ id: p.id, team: p.team, name: p.username })).concat(room.bots.map(b => ({ id: 'bot-' + b.slotIndex, team: b.team, name: b.skinName })))

function startRound(room) {
  const m = room.match
  if (rooms[room.code] !== room || !m || m.over) return
  clearTimeout(m.nextTimer)
  clearTimeout(m.roundTimer)
  m.round += 1
  m.live = true
  m.liveAt = Date.now() + COUNTDOWN
  m.alive = new Map(roster(room).map(a => [a.id, a.team]))
  m.actors = new Map(roster(room).map(a => [a.id, { team: a.team, pos: null, shots: [], lastShot: 0 }]))
  // Someone who has not loaded in is not on the field.
  room.players.forEach(p => { if (!m.loaded.has(p.token)) m.alive.delete(p.id) })
  if (room.matchType === 'search_destroy') {
    const attackingTeam = Math.floor((m.round - 1) / 2) % 2 ? other(m.firstAttack) : m.firstAttack
    const group = roster(room).filter(a => a.team === attackingTeam && m.alive.has(a.id))
    const carrier = group[(m.round - 1) % Math.max(1, group.length)]
    m.sd = { state: carrier ? 'carried' : 'dropped', carrierId: carrier ? carrier.id : '', carrierName: carrier ? carrier.name : '', attackingTeam, pos: null, site: '', work: null }
  }
  m.roundTimer = setTimeout(() => finishRound(room, m.sd ? other(m.sd.attackingTeam) : 'Time', 'time'), COUNTDOWN + (m.sd ? SD_ROUND_TIME : ROUND_TIME))
  io.to(room.code).emit('round_start', roundInfo(room))
}

function roundInfo(room) {
  const m = room.match
  return { round: m.round, score: m.score, host: room.host, sd: m.sd && { attackingTeam: m.sd.attackingTeam, carrierId: m.sd.carrierId, carrierName: m.sd.carrierName } }
}

// Returns the result, so a hit and the round it decides can travel in one message.
function settleRound(room, winner, reason) {
  const m = room.match
  if (!m || !m.live) return null
  m.live = false
  clearTimeout(m.roundTimer)
  if (TEAMS.includes(winner)) m.score[winner] += 1
  const over = Math.max(m.score.red, m.score.blue) >= (room.matchType === 'search_destroy' ? 5 : room.firstTo)
  if (over) endMatch(room)
  else m.nextTimer = setTimeout(() => startRound(room), reason === 'elimination' && !m.sd ? 5200 : 2600)
  return { winner, reason, score: { ...m.score } }
}

function finishRound(room, winner, reason) {
  const result = settleRound(room, winner, reason)
  if (result) io.to(room.code).emit('round_ended', result)
}

function eliminate(room, victimId, shooterId, shot) {
  const m = room.match
  if (!m || !m.live || !m.alive.has(victimId)) return
  const team = m.alive.get(victimId)
  m.alive.delete(victimId)
  const sd = m.sd
  if (sd && sd.work && sd.work.id === victimId) sd.work = null
  if (sd && sd.state === 'carried' && sd.carrierId === victimId) {
    const at = m.actors.get(victimId)
    Object.assign(sd, { state: 'dropped', carrierId: '', pos: (at && at.pos) || { x: 0, y: 0, z: 0 } })
    io.to(room.code).emit('bomb_dropped', { bombPosition: sd.pos })
  }
  let result = null
  if (![...m.alive.values()].includes(team)) {
    // With the bomb down, the attackers still win if nobody is left to stop it, and lose only by a defuse.
    if (!(sd && team === sd.attackingTeam && sd.state === 'planted')) result = settleRound(room, other(team), 'elimination')
  }
  io.to(room.code).emit('hit_confirmed', { shooterId, victimId, shot, result })
}

/* ----------------------------------------------------------- connection -- */
io.on('connection', socket => {
  // Every message goes through here: a rate limit, a safe payload and no crash from bad input.
  let budget = 90, last = Date.now()
  const on = (name, handler) => socket.on(name, (data, ack) => {
    const now = Date.now()
    budget = Math.min(90, budget + (now - last) * 0.09)
    last = now
    if (budget < 1) return
    budget -= 1
    if (typeof data === 'function') { ack = data; data = {} }
    try { handler(data && typeof data === 'object' ? data : {}, typeof ack === 'function' ? ack : () => {}) } catch (err) { console.error(name, err.message) }
  })
  // The room this socket is really in, whatever code it sends.
  const seat = data => {
    const room = rooms[cleanCode(data.code)]
    const player = room && room.players.find(p => p.id === socket.id)
    return player ? { room, player, m: room.match } : null
  }
  const leaveOther = code => {
    const room = rooms[socket.data.code]
    const player = room && room.code !== code && room.players.find(p => p.id === socket.id)
    if (player) { socket.leave(room.code); removePlayer(room, player) }
  }
  // Who may act for a fighter: a player for themselves, and the host for the bots.
  const mayDrive = (room, id) => id === socket.id || (socket.id === room.host && /^bot-[0-3]$/.test(id) && room.bots.some(b => 'bot-' + b.slotIndex === id))

  let lastCreate = 0
  on('create_room', data => {
    if (Date.now() - lastCreate < 1000) return
    lastCreate = Date.now()
    if (Object.keys(rooms).length >= MAX_ROOMS) { socket.emit('join_error', 'The server is full. Try again soon.'); return }
    leaveOther('')
    const matchType = oneOf(['standard', 'search_destroy'], data.matchType, 'standard')
    const code = newCode()
    const room = rooms[code] = {
      code, host: socket.id, gameMode: oneOf(['1v1', '2v2'], data.gameMode, '1v1'), map: oneOf(maps, data.map, 'speedball'),
      firstTo: matchType === 'search_destroy' ? 5 : oneOf([5, 10], Number(data.firstTo), 5), matchType,
      attackingTeam: oneOf(['red', 'blue', 'random'], data.attackingTeam, 'red'), players: [], bots: [], state: 'lobby', match: null
    }
    const player = addPlayer(room, socket, data, 'red')
    socket.emit('room_created', { code, token: player.token, room: view(room) })
  })

  on('join_room', data => {
    const room = rooms[cleanCode(data.code)]
    if (!room) { socket.emit('join_error', 'Room not found'); return }
    if (room.players.some(p => p.id === socket.id)) { socket.emit('room_joined', { code: room.code, room: view(room) }); return }
    if (room.state !== 'lobby') { socket.emit('join_error', 'That match has already started.'); return }
    const team = openTeam(room)
    if (!team) { socket.emit('join_error', 'That room is full.'); return }
    leaveOther(room.code)
    const player = addPlayer(room, socket, data, team)
    tidyBots(room)
    socket.emit('room_joined', { code: room.code, token: player.token, room: view(room) })
    sendLobby(room)
  })

  const byToken = data => {
    const room = rooms[cleanCode(data.code)]
    const token = String(data.token || '')
    const player = room && token.length === 32 && room.players.find(p => p.token === token)
    return player ? { room, player } : null
  }

  on('rejoin_lobby', data => {
    const found = byToken(data)
    if (!found) { socket.emit('join_error', 'Room not found'); return }
    const { room, player } = found
    takeBack(room, player, socket, data)
    player.ready = false
    player.away = true // back in the lobby, not on the field
    if (room.state === 'playing') {
      const m = room.match
      if (m && !m.over) eliminate(room, player.id, '', null)
      if (!m || m.over || room.players.every(p => p.away || !p.connected)) { stopMatch(room); room.state = 'lobby'; room.match = null }
    }
    tidyBots(room)
    socket.emit('room_joined', { code: room.code, token: player.token, room: view(room) })
    sendLobby(room)
  })

  on('switch_team', data => {
    const s = seat(data)
    if (!s || s.room.state !== 'lobby') return
    const team = other(s.player.team)
    if (onTeam(s.room, team).length >= perTeam(s.room)) { socket.emit('switch_error', 'That team is full.'); return }
    s.player.team = team
    tidyBots(s.room)
    sendLobby(s.room)
  })

  on('update_room_settings', data => {
    const s = seat(data)
    if (!s) return
    const { room } = s
    if (room.host !== socket.id) { socket.emit('settings_error', 'Only the host can change this.'); return }
    if (room.state !== 'lobby') return
    const next = {}
    if (data.map !== undefined) next.map = oneOf(maps, data.map, room.map)
    if (data.gameMode !== undefined) next.gameMode = oneOf(['1v1', '2v2'], data.gameMode, room.gameMode)
    if (data.firstTo !== undefined) next.firstTo = oneOf([5, 10], Number(data.firstTo), room.firstTo)
    if (data.matchType !== undefined) next.matchType = oneOf(['standard', 'search_destroy'], data.matchType, room.matchType)
    if (data.attackingTeam !== undefined) next.attackingTeam = oneOf(['red', 'blue', 'random'], data.attackingTeam, room.attackingTeam)
    if (next.gameMode === '1v1' && room.players.length > 2) { socket.emit('settings_error', 'Too many players for 1v1.'); return }
    if (!Object.keys(next).some(key => room[key] !== next[key])) return
    Object.assign(room, next)
    if (room.matchType === 'search_destroy') room.firstTo = 5
    if (room.gameMode === '1v1' && room.players.length === 2) { room.players[0].team = 'red'; room.players[1].team = 'blue' }
    tidyBots(room)
    room.players.forEach(p => { p.ready = false })
    sendLobby(room)
  })

  on('set_ready', data => {
    const s = seat(data)
    if (!s || s.room.state !== 'lobby') return
    s.player.ready = data.ready === true
    sendLobby(s.room)
  })

  on('toggle_bot_slot', data => {
    const s = seat(data)
    if (!s || s.room.state !== 'lobby' || s.room.gameMode !== '2v2') return
    const { room } = s
    if (room.host !== socket.id) { socket.emit('bot_slot_error', 'Only the host can change bots.'); return }
    const slot = data.slotIndex
    if (!Number.isInteger(slot) || slot < 0 || slot > 3) return
    const bot = room.bots.find(b => b.slotIndex === slot)
    if (bot && data.action === 'difficulty') bot.difficulty = oneOf(levels, data.difficulty, 'pro')
    else if (bot) room.bots = room.bots.filter(b => b !== bot)
    else if (slot % 2 >= onTeam(room, slotTeam(slot)).length) addBot(room, slot, data.difficulty)
    sendLobby(room)
  })

  on('start_game', data => {
    const s = seat(data)
    if (!s || s.room.host !== socket.id || s.room.state !== 'lobby') return
    const { room } = s
    const late = room.players.find(p => !p.ready || !p.connected)
    if (late) { socket.emit('start_error', 'Waiting for ' + late.username + '.'); return }
    if (room.gameMode === '1v1' && TEAMS.some(t => !onTeam(room, t).length)) { socket.emit('start_error', 'You need one player on each team.'); return }
    tidyBots(room)
    if (room.gameMode === '2v2') {
      for (let slot = 0; slot < 4; slot++) if (slot % 2 >= onTeam(room, slotTeam(slot)).length && !room.bots.some(b => b.slotIndex === slot)) addBot(room, slot, 'pro')
    }
    room.players.forEach(p => { p.away = false })
    startMatch(room)
    io.to(room.code).emit('game_start', { room: view(room), bots: room.bots })
  })

  /* in a match */
  on('rejoin_room', data => {
    const found = byToken(data)
    if (!found || !found.room.match) { socket.emit('rejoin_error', 'This match has ended.'); return }
    const { room, player } = found
    const m = room.match
    const oldId = takeBack(room, player, socket, data)
    // A reloaded page has lost the round it was in. A dropped connection has not.
    if (data.fresh) { m.loaded.delete(player.token); eliminate(room, player.id, '', null) }
    socket.emit('game_ready', { room: view(room), myTeam: player.team, live: m.live, over: m.over, alive: [...m.alive.keys()], ...roundInfo(room) })
    socket.to(room.code).emit('player_in_game', { id: socket.id, oldId, username: player.username, team: player.team, skinId: player.skinId, skinFile: player.skinFile, skinName: player.skinName })
  })

  on('player_loaded', data => {
    const s = seat(data)
    if (!s || !s.m || s.m.over) return
    s.m.loaded.add(s.player.token)
    if (s.m.round === 0 && s.room.players.every(p => s.m.loaded.has(p.token))) startRound(s.room)
  })

  const readPose = d => {
    const position = vec(d.position)
    if (!position) return null
    return { position, yaw: num(d.yaw, 1e4) || 0, pitch: num(d.pitch, 1.6) || 0, moves: Number.isInteger(d.moves) ? d.moves & 63 : 0, reload: Math.max(0, Math.min(1, num(d.reload, 1) || 0)) }
  }
  // Sprinting is under 10 m/s. Unused distance is saved up, so a laggy connection that
  // sends nothing for two seconds can still catch up, but nobody can keep outrunning it.
  const mayMove = (m, actor, to) => {
    const now = Date.now()
    if (!m.live || actor.movedRound !== m.round || !actor.pos) { actor.movedRound = m.live ? m.round : null; actor.movedAt = now; actor.reach = MOVE_SAVED; return true }
    actor.reach = Math.min(MOVE_SAVED, actor.reach + (now - actor.movedAt) / 1000 * MOVE_SPEED)
    actor.movedAt = now
    const d = Math.hypot(to.x - actor.pos.x, to.z - actor.pos.z)
    if (d > actor.reach) return false
    actor.reach -= d
    return true
  }
  on('player_update', data => {
    const s = seat(data)
    if (!s || !s.m || s.m.over) return
    const out = { t: num(data.t, 1e12) || 0, actors: [] }
    const list = [{ ...data, id: socket.id }].concat(Array.isArray(data.bots) ? data.bots.slice(0, 3) : [])
    for (const item of list) {
      if (!item || typeof item !== 'object' || !mayDrive(s.room, item.id)) continue
      const pose = readPose(item), actor = s.m.actors.get(item.id)
      if (!pose) continue
      if (actor && !mayMove(s.m, actor, pose.position)) continue
      if (actor) actor.pos = pose.position
      out.actors.push({ id: item.id, ...pose })
    }
    if (out.actors.length) socket.to(s.room.code).volatile.emit('opponent_update', out)
  })

  on('player_shoot', data => {
    const s = seat(data)
    const id = String(data.id || socket.id)
    if (!s || !s.m || !s.m.live || !mayDrive(s.room, id) || !s.m.alive.has(id)) return
    const now = Date.now(), actor = s.m.actors.get(id), origin = vec(data.origin), direction = vec(data.direction, 1.01)
    if (!actor || !origin || !direction || now < s.m.liveAt - 500) return
    const length = Math.hypot(direction.x, direction.y, direction.z)
    if (Math.abs(length - 1) > 0.02) return
    // Shots may bunch up on a poor connection, so allow a few early ones but not a faster average.
    actor.lastShot = Math.max(actor.lastShot, now - SHOT_GAP * 4) + SHOT_GAP * 0.94
    if (actor.lastShot > now + 60) { actor.lastShot -= SHOT_GAP * 0.94; return }
    if (actor.pos && Math.hypot(origin.x - actor.pos.x, origin.z - actor.pos.z) > 4) return
    actor.shots = actor.shots.filter(shot => now - shot.at < BALL_LIFE)
    actor.shots.push({ at: now, origin, direction })
    socket.to(s.room.code).emit('opponent_shoot', { id, team: actor.team, origin, direction })
  })

  // A player reports the hits they made. A bot's hit is reported by the player it hit, or by the host for another bot.
  on('player_hit', data => {
    const s = seat(data)
    if (!s || !s.m || !s.m.live) return
    const { room, m } = s
    const shooterId = String(data.shooterId || socket.id), victimId = String(data.victimId || '')
    const byBot = shooterId.startsWith('bot-')
    if (byBot ? !(victimId === socket.id || (socket.id === room.host && victimId.startsWith('bot-'))) : shooterId !== socket.id) return
    const shooter = m.actors.get(shooterId), victim = m.actors.get(victimId), at = vec(data.at)
    if (!shooter || !victim || !at || shooter.team === victim.team || !m.alive.has(victimId)) return
    if (victim.pos && flatDistance(at, victim.pos) > 3) return
    // The hit has to lie on the path of a ball that was really fired, and each ball counts once.
    const now = Date.now()
    const index = shooter.shots.findIndex(({ at: when, origin, direction }) => {
      if (now - when > BALL_LIFE) return false
      const dx = at.x - origin.x, dz = at.z - origin.z, flat = Math.hypot(direction.x, direction.z) || 1e-6
      const along = (dx * direction.x + dz * direction.z) / flat, side = Math.abs(dx * direction.z - dz * direction.x) / flat
      return along > -1 && side < 0.8
    })
    if (index < 0) return
    const [ball] = shooter.shots.splice(index, 1)
    eliminate(room, victimId, shooterId, { origin: ball.origin, direction: ball.direction, impactPosition: at, shooterPosition: shooter.pos || ball.origin, team: shooter.team, shooterId })
  })

  /* search and destroy */
  const bomb = (name, handler) => on(name, data => {
    const s = seat(data)
    if (!s || !s.m || !s.m.live || !s.m.sd || Date.now() < s.m.liveAt - 500) return
    const id = String(data.id || socket.id)
    if (!mayDrive(s.room, id) || !s.m.alive.has(id)) return
    const team = s.m.alive.get(id), pos = s.m.actors.get(id).pos
    handler({ ...s, sd: s.m.sd, id, attacks: team === s.m.sd.attackingTeam, pos, data, tell: (extra = {}) => io.to(s.room.code).emit(name, { playerId: id, ...extra }) })
  })
  const site = value => value === 'alpha' || value === 'bravo' ? value : ''
  bomb('bomb_plant_start', ({ sd, id, tell }) => { if (sd.state === 'carried' && sd.carrierId === id) { sd.work = { id, kind: 'plant', at: Date.now() }; tell() } })
  bomb('bomb_defuse_start', ({ sd, id, attacks, tell }) => { if (sd.state === 'planted' && !attacks && (!sd.work || sd.work.id === id)) { sd.work = { id, kind: 'defuse', at: Date.now() }; tell() } })
  for (const name of ['bomb_plant_cancel', 'bomb_defuse_cancel']) bomb(name, ({ sd, id, tell }) => { if (sd.work && sd.work.id === id) { sd.work = null; tell() } })
  const worked = (sd, id, kind, time) => sd.work && sd.work.id === id && sd.work.kind === kind && Date.now() - sd.work.at > time - 400
  bomb('bomb_picked_up', ({ sd, id, attacks, pos, room, tell }) => {
    if (sd.state !== 'dropped' || !attacks || (pos && sd.pos && flatDistance(pos, sd.pos) > 3)) return
    Object.assign(sd, { state: 'carried', carrierId: id, carrierName: (roster(room).find(a => a.id === id) || {}).name || '' })
    tell({ bombCarrierId: id, carrierName: sd.carrierName })
  })
  bomb('bomb_planted', ({ sd, id, data, pos, room, m, tell }) => {
    const at = vec(data.bombPosition), where = site(data.plantedSiteId)
    if (sd.state !== 'carried' || sd.carrierId !== id || !where || !at || !worked(sd, id, 'plant', PLANT) || (pos && flatDistance(pos, at) > 4)) return
    Object.assign(sd, { state: 'planted', carrierId: '', pos: at, site: where, work: null })
    clearTimeout(m.roundTimer)
    m.roundTimer = setTimeout(() => { sd.state = 'exploded'; io.to(room.code).emit('bomb_exploded', {}); finishRound(room, sd.attackingTeam, 'bomb') }, FUSE)
    tell({ plantedSiteId: where, bombPosition: at })
  })
  bomb('bomb_defused', ({ sd, id, attacks, pos, room, tell }) => {
    if (sd.state !== 'planted' || attacks || !worked(sd, id, 'defuse', DEFUSE) || (pos && flatDistance(pos, sd.pos) > 4)) return
    sd.state = 'defused'
    tell()
    finishRound(room, other(sd.attackingTeam), 'defuse')
  })

  /* leaving */
  on('return_to_lobby', (data, ack) => {
    const s = seat(data)
    if (s) {
      s.player.away = true
      s.player.ready = false
      if (s.m && !s.m.over) eliminate(s.room, socket.id, '', null)
    }
    ack()
  })
  on('leave_room', (data, ack) => {
    const s = seat(data)
    if (s) { socket.leave(s.room.code); socket.data.code = ''; removePlayer(s.room, s.player) }
    ack()
  })
  on('ping_check', (data, ack) => ack())

  socket.on('disconnect', () => {
    const room = rooms[socket.data.code]
    const player = room && room.players.find(p => p.id === socket.id)
    if (!player) return
    // Starting a match changes the page, so everyone drops and comes back once.
    const loading = room.state === 'playing' && room.match && !room.match.loaded.has(player.token)
    dropPlayer(room, player, loading ? LOAD_WAIT : room.players.length === 1 ? EMPTY_WAIT : DROP_WAIT)
    if (room.state === 'lobby') sendLobby(room)
  })
})

const PORT = process.env.PORT || 3000
httpServer.listen(PORT, () => console.log(`Server running on port ${PORT}`))
