// Home page: pick a fighter, practise, or play a friend online.
import { loadSettings, bindSettings } from './settings.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k != null)); return n; };

// Keep these lists the same as in game.html and server.js.
const SKINS = [
  { id: 'ghost', file: 'ghost.png', name: 'Ghost' },
  { id: 'caine', file: 'caine.png', name: 'Caine' },
  { id: 'jungle', file: 'jungle.png', name: 'Jungle Fog' }
];
const MAPS = [['speedball', 'Speedball'], ['funland', 'Funland'], ['ghosttown', 'Ghost Town'], ['rooftop', 'Rooftop'], ['castle', 'Castle'], ['beachmansion', 'Beach Mansion']];
const BOT_LEVELS = { basic: 'Easy', pro: 'Medium', elite: 'Hard' };
const CHOICES = [
  { key: 'matchType', label: 'Mode', options: [['standard', 'Elimination'], ['search_destroy', 'Search and Destroy']] },
  { key: 'gameMode', label: 'Players', options: [['1v1', '1v1'], ['2v2', '2v2']] },
  { key: 'attackingTeam', label: 'Attacks first', options: [['red', 'Red'], ['blue', 'Blue'], ['random', 'Random']], when: (o) => o.matchType === 'search_destroy' },
  { key: 'firstTo', label: 'Rounds to win', options: [[5, '5'], [10, '10']], when: (o) => o.matchType !== 'search_destroy' },
  { key: 'difficulty', label: 'Bots', options: Object.entries(BOT_LEVELS), when: (o, online) => !online }
];
const SOCKET_URL = location.hostname === 'localhost' ? location.origin : 'https://two-steps-ahead-paintball.onrender.com';

const read = (store, key) => { try { return window[store].getItem(key) || ''; } catch (_) { return ''; } };
const write = (store, key, value) => { try { window[store].setItem(key, value); } catch (_) { /* private mode */ } };
const forget = (key) => { try { sessionStorage.removeItem(key); } catch (_) { /* private mode */ } };

/* ---------------------------------------------------------------- views -- */
const VIEWS = ['home', 'practice', 'online', 'lobby', 'options'];
let view = 'home', before = 'home';
function show(name) {
  if (name === 'options') before = view;
  view = name; document.body.dataset.view = name;
  VIEWS.forEach((v) => { $(v).hidden = v !== name; });
  $('backBtn').hidden = name === 'home'; $('settingsBtn').hidden = name === 'options';
  scrollTo(0, 0);
}
$('backBtn').onclick = () => { if (view === 'options') show(before); else if (view === 'lobby') leaveRoom(); else show('home'); };
$('settingsBtn').onclick = () => show('options');
addEventListener('keydown', (e) => { if (e.key === 'Escape' && view !== 'home' && view !== 'lobby') $('backBtn').click(); });

let layer = 0, shownMap = '';
function backdrop(map) {
  if (map === shownMap) return; shownMap = map;
  const img = new Image(); img.src = 'img/maps/' + map + '.webp';
  const swap = () => { if (map !== shownMap) return; const [a, b] = $('backdrop').children; layer ^= 1; const on = layer ? a : b, off = layer ? b : a; on.style.backgroundImage = `url(${img.src})`; on.classList.add('on'); off.classList.remove('on'); };
  img.decode().then(swap, swap);
}
if (matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches) {
  let queued = false;
  addEventListener('pointermove', (e) => {
    if (queued) return; queued = true;
    requestAnimationFrame(() => { queued = false; const s = document.documentElement.style; s.setProperty('--mx', (e.clientX / innerWidth * 2 - 1).toFixed(3)); s.setProperty('--my', (e.clientY / innerHeight * 2 - 1).toFixed(3)); });
  }, { passive: true });
}

/* -------------------------------------------------------------- fighter -- */
let skin = SKINS.find((s) => s.id === read('localStorage', 'selectedSkin')) || SKINS[0];
const skinFields = () => ({ skinId: skin.id, skinFile: skin.file, skinName: skin.name });
function pickFighter(step) {
  skin = SKINS[(SKINS.indexOf(skin) + step + SKINS.length) % SKINS.length];
  write('localStorage', 'selectedSkin', skin.id); write('localStorage', 'selectedSkinFile', skin.file); write('localStorage', 'selectedSkinName', skin.name);
  $('fighterImg').src = 'img/fighters/' + skin.id + '.webp'; $('fighterName').textContent = skin.name;
  const f = $('fighter'); f.style.setProperty('--dir', step || 1); f.classList.remove('swap'); void f.offsetWidth; f.classList.add('swap');
}
$('fighterPrev').onclick = () => pickFighter(-1); $('fighterNext').onclick = () => pickFighter(1);
pickFighter(0);
addEventListener('load', () => SKINS.forEach((s) => { new Image().src = 'img/fighters/' + s.id + '.webp'; }));

/* -------------------------------------------------------- match choices -- */
// Builds the map row and option groups once, then only updates what changed.
function setupPanel(root, online, change) {
  const maps = el('div', { className: 'maps' }), groups = el('div', { className: 'choices' });
  const mapButtons = MAPS.map(([id, name]) => { const b = el('button', { type: 'button', className: 'map', onclick: () => change('map', id) }, el('img', { src: 'img/maps/' + id + '.webp', alt: '', loading: 'lazy' }), el('span', { textContent: name })); b.dataset.map = id; return b; });
  maps.append(...mapButtons);
  const rows = CHOICES.map((c) => {
    const seg = el('div', { className: 'seg' }, ...c.options.map(([value, label]) => { const b = el('button', { type: 'button', textContent: label, onclick: () => change(c.key, value) }); b.dataset.value = value; return b; }));
    seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', c.label);
    const box = el('div', { className: 'choice' }, el('span', { textContent: c.label }), seg); groups.append(box); return { c, box, seg };
  });
  root.append(maps, groups);
  return (o, locked = false) => {
    mapButtons.forEach((b) => { const on = b.dataset.map === o.map; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', on); b.disabled = locked; });
    rows.forEach(({ c, box, seg }) => { box.hidden = !!c.when && !c.when(o, online); [...seg.children].forEach((b) => { const on = b.dataset.value === String(o[c.key]); b.classList.toggle('selected', on); b.setAttribute('aria-pressed', on); b.disabled = locked; }); });
    backdrop(o.map);
  };
}

/* ------------------------------------------------------------- practice -- */
const setup = { map: 'speedball', gameMode: '1v1', matchType: 'standard', attackingTeam: 'red', firstTo: 5, difficulty: 'pro' };
try {
  const saved = JSON.parse(read('localStorage', 'pbSetup') || '{}');
  if (MAPS.some(([id]) => id === saved.map)) setup.map = saved.map;
  CHOICES.forEach((c) => { if (c.options.some(([v]) => v === saved[c.key])) setup[c.key] = saved[c.key]; });
} catch (_) { /* start from the defaults */ }
const drawPractice = setupPanel($('practiceSetup'), false, (key, value) => { setup[key] = value; write('localStorage', 'pbSetup', JSON.stringify(setup)); drawPractice(setup); });
drawPractice(setup);
$('practiceBtn').onclick = () => { drawPractice(setup); show('practice'); };
$('startPractice').onclick = (e) => leaveFor('./game.html?' + new URLSearchParams({
  practice: '1', map: setup.map, mode: setup.gameMode, match: setup.matchType, attacking: setup.attackingTeam, difficulty: setup.difficulty, firstto: String(setup.firstTo), skin: skin.id, skinFile: skin.file, skinName: skin.name
}), e);

// A burst of paint covers the page, then the match loads.
function leaveFor(url, e) {
  const w = $('wipe'); if (w.classList.contains('go')) return;
  if (!w.firstChild) {
    let d = ''; const n = 64;
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r = 34 + (i % 2 ? 0 : 7 + Math.abs(Math.sin(i * 2.7)) * 9); d += (i ? 'L' : 'M') + (50 + Math.cos(a) * r).toFixed(1) + ' ' + (50 + Math.sin(a) * r).toFixed(1); }
    w.innerHTML = `<svg viewBox="0 0 100 100"><path d="${d}Z"/></svg>`;
  }
  if (e?.clientX) { w.style.setProperty('--x', e.clientX + 'px'); w.style.setProperty('--y', e.clientY + 'px'); }
  w.classList.add('go'); setTimeout(() => { location.href = url; }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 560);
}
addEventListener('pageshow', (e) => { if (e.persisted) $('wipe').classList.remove('go'); });

/* --------------------------------------------------------------- online -- */
let socket = null, room = null, code = '', wakeTimer = 0;
const invited = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
let name = read('sessionStorage', 'paintballUsername') || read('localStorage', 'pbName');
$('nameInput').value = name; $('codeInput').value = invited;
const note = (id, text = '', bad = false, busy = false) => { const n = $(id); n.textContent = text; n.classList.toggle('bad', bad); n.classList.toggle('busy', busy); };

function connect() {
  if (socket) return true;
  if (typeof io !== 'function') { note('onlineNote', 'Online play did not load. Refresh the page to try again.', true); return false; }
  socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
  wakeTimer = setTimeout(() => { if (!socket.connected) note('onlineNote', 'Starting the server. This can take a minute.', false, true); }, 2500);
  socket.on('connect', () => {
    clearTimeout(wakeTimer); note('onlineNote');
    const token = read('sessionStorage', 'paintballToken'), last = read('sessionStorage', 'paintballRoom');
    const back = code || (token && last && (!invited || invited === last) ? last : '');
    if (back && token) socket.emit('rejoin_lobby', { code: back, token, username: name, team: read('sessionStorage', 'paintballTeam'), ...skinFields() });
  });
  socket.on('disconnect', () => { if (view === 'lobby') note('lobbyNote', 'Reconnecting', false, true); });
  socket.on('room_created', enter); socket.on('room_joined', enter);
  socket.on('lobby_update', (r) => { if (r && r.code === code) { room = r; drawRoom(); } });
  socket.on('join_error', (m) => { if (view === 'lobby') { code = ''; room = null; } forget('paintballRoom'); forget('paintballToken'); if (view !== 'home') show('online'); note('onlineNote', m === 'Room not found' ? 'That room is not open. Check the code.' : m, true); });
  ['switch_error', 'settings_error', 'start_error', 'bot_slot_error'].forEach((k) => socket.on(k, (m) => note('lobbyNote', m, true)));
  socket.on('game_start', startOnline);
  return true;
}
function enter(d) {
  code = d.code; room = d.room;
  if (d.token) write('sessionStorage', 'paintballToken', d.token);
  write('sessionStorage', 'paintballRoom', code); write('sessionStorage', 'paintballUsername', name);
  history.replaceState(null, '', './?room=' + code); note('lobbyNote'); drawRoom(); show('lobby');
}
function needName() {
  name = $('nameInput').value.trim().slice(0, 16);
  if (!name) { note('onlineNote', 'Type a name first.', true); $('nameInput').focus(); return false; }
  write('localStorage', 'pbName', name); write('sessionStorage', 'paintballUsername', name); return connect();
}
$('onlineBtn').onclick = () => { show('online'); connect(); if (!name) $('nameInput').focus(); };
$('nameForm').onsubmit = (e) => { e.preventDefault(); $('nameInput').blur(); };
$('createBtn').onclick = () => { if (!needName()) return; note('onlineNote', 'Creating the room', false, true); socket.emit('create_room', { username: name, gameMode: setup.gameMode, map: setup.map, firstTo: setup.firstTo, matchType: setup.matchType, attackingTeam: setup.attackingTeam, ...skinFields() }); };
$('joinForm').onsubmit = (e) => {
  e.preventDefault(); const c = $('codeInput').value.trim().toUpperCase();
  if (c.length !== 4) { note('onlineNote', 'A room code has 4 characters.', true); return; }
  if (!needName()) return; note('onlineNote', 'Joining', false, true); socket.emit('join_room', { code: c, username: name, ...skinFields() });
};

/* ----------------------------------------------------------------- room -- */
const isHost = () => !!room && room.host === socket.id;
const me = () => room?.players.find((p) => p.id === socket.id);
const drawSetup = setupPanel($('lobbySetup'), true, (key, value) => { if (isHost()) { note('lobbyNote'); socket.emit('update_room_settings', { code, [key]: value }); } });
function slotCard(team, index) {
  const players = room.players.filter((p) => p.team === team), slot = team === 'red' ? index : index + 2, p = players[index];
  if (p) {
    const ready = p.id === room.host ? 'Host' : !p.connected ? 'Reconnecting' : p.ready ? 'Ready' : 'Not ready';
    return el('div', { className: 'slot' }, el('img', { src: 'img/fighters/' + p.skinId + '.webp', alt: '' }), el('b', { textContent: p.username }), el('small', { textContent: ready, className: p.ready && p.id !== room.host ? 'ok' : '' }));
  }
  const bot = (room.bots || []).find((b) => Number(b.slotIndex) === slot);
  if (bot) {
    const send = (extra) => socket.emit('toggle_bot_slot', { code, slotIndex: slot, ...extra }), order = Object.keys(BOT_LEVELS);
    return el('div', { className: 'slot' }, el('img', { src: 'img/fighters/' + bot.skinId + '.webp', alt: '' }), el('b', { textContent: 'Bot' }), isHost()
      ? el('div', { className: 'row' }, el('button', { type: 'button', className: 'link', textContent: BOT_LEVELS[bot.difficulty], title: 'Change level', onclick: () => send({ action: 'difficulty', difficulty: order[(order.indexOf(bot.difficulty) + 1) % 3] }) }), el('button', { type: 'button', className: 'link', textContent: 'Remove', onclick: () => send({ action: 'remove' }) }))
      : el('small', { textContent: BOT_LEVELS[bot.difficulty] }));
  }
  const mine = me();
  return el('div', { className: 'slot empty' }, el('span', { textContent: 'Open spot' }), el('div', { className: 'row' },
    mine && mine.team !== team ? el('button', { type: 'button', className: 'link', textContent: 'Move here', onclick: () => { note('lobbyNote'); socket.emit('switch_team', { code }); } }) : null,
    isHost() && room.gameMode === '2v2' ? el('button', { type: 'button', className: 'link', textContent: 'Add bot', onclick: () => socket.emit('toggle_bot_slot', { code, slotIndex: slot, difficulty: 'pro' }) }) : null));
}
let drawn = '';
function drawRoom() {
  if (!room) return;
  const mine = me(); if (mine) write('sessionStorage', 'paintballTeam', mine.team);
  $('roomCode').textContent = room.code; drawSetup(room, !isHost());
  const key = JSON.stringify([room.players, room.bots, room.host, room.gameMode, socket.id]);
  if (key !== drawn) { drawn = key; const n = room.gameMode === '2v2' ? 2 : 1; for (const t of ['red', 'blue']) $(t === 'red' ? 'teamRed' : 'teamBlue').replaceChildren(...Array.from({ length: n }, (_, i) => slotCard(t, i))); }
  const others = room.players.filter((p) => p.id !== room.host), waiting = others.find((p) => !p.ready), go = $('goBtn');
  if (isHost()) {
    const alone = room.gameMode === '1v1' && !others.length;
    go.textContent = 'Start match'; go.disabled = alone || !!waiting;
    note('lobbyNote', alone ? 'Send the code to a friend.' : waiting ? 'Waiting for ' + waiting.username + '.' : room.gameMode === '2v2' && room.players.length + (room.bots || []).length < 4 ? 'Bots fill the open spots.' : '');
  } else { go.disabled = false; go.textContent = mine?.ready ? 'Not ready' : 'Ready'; go.classList.toggle('ghost', !!mine?.ready); note('lobbyNote', mine?.ready ? 'Waiting for the host to start.' : ''); }
  if (isHost()) go.classList.remove('ghost');
}
$('goBtn').onclick = () => { if (isHost()) { socket.emit('set_ready', { code, ready: true }); socket.emit('start_game', { code }); } else socket.emit('set_ready', { code, ready: !me()?.ready }); };
$('copyBtn').onclick = async () => {
  const b = $('copyBtn'), link = new URL('./', location.href).href + '?room=' + code;
  try { await navigator.clipboard.writeText(link); b.textContent = 'Copied'; } catch (_) { b.textContent = 'Code: ' + code; }
  setTimeout(() => { b.textContent = 'Copy invite link'; }, 1600);
};
function startOnline(d) {
  const r = d?.room || d, mine = r?.players?.find((p) => p.id === socket.id); if (!mine) return;
  write('sessionStorage', 'paintballBots', JSON.stringify(d.bots || r.bots || [])); write('sessionStorage', 'paintballRoomInfo', JSON.stringify(r)); write('sessionStorage', 'paintballTeam', mine.team);
  leaveFor('./game.html?' + new URLSearchParams({ room: r.code, team: mine.team, username: mine.username, mode: r.gameMode, map: r.map, firstto: String(r.firstTo || 5), match: r.matchType || 'standard', attacking: r.attackingTeam || 'red', skin: mine.skinId, skinFile: mine.skinFile, skinName: mine.skinName }));
}
function leaveRoom() {
  if (socket?.connected) socket.emit('leave_room', { code });
  code = ''; room = null; drawn = ''; forget('paintballRoom'); forget('paintballToken'); forget('paintballTeam');
  history.replaceState(null, '', './'); note('onlineNote'); show('home');
}

/* ------------------------------------------------------------- settings -- */
bindSettings($('settings'), loadSettings());
const SHAPES = { cross: 'M12 3v5M12 16v5M3 12h5M16 12h5', dot: 'M12 12h.01', circle: 'M12 5a7 7 0 1 0 .01 0M12 12h.01', crossdot: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 12h.01', x: 'M6 6l4 4M18 6l-4 4M6 18l4-4M18 18l-4-4', t: 'M12 16v5M3 12h5M16 12h5' };
const COLORS = { white: '#ffffff', red: '#ff3333', green: '#00ff88', cyan: '#00e5ff', yellow: '#ffe600', orange: '#ff8800', pink: '#ff44cc' };
function picker(root, key, fallback, items, make) {
  let now = read('localStorage', key); if (!items.includes(now)) now = fallback;
  const buttons = items.map((id) => { const b = make(id); b.type = 'button'; b.setAttribute('aria-label', id); b.onclick = () => { now = id; write('localStorage', key, id); mark(); }; return b; });
  const mark = () => { buttons.forEach((b, i) => { b.classList.toggle('selected', items[i] === now); b.setAttribute('aria-pressed', items[i] === now); }); if (key === 'chColor') $('crosshairs').style.setProperty('--ch', COLORS[now]); };
  root.append(...buttons); mark();
}
picker($('crosshairs'), 'chStyle', 'cross', Object.keys(SHAPES), (id) => { const b = el('button', { className: 'pick' }); b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${SHAPES[id]}"${id === 'dot' ? ' stroke-width="6"' : ''}/></svg>`; return b; });
picker($('colors'), 'chColor', 'white', Object.keys(COLORS), (id) => { const b = el('button', { className: 'dot' }); b.style.setProperty('--v', COLORS[id]); return b; });

// Coming back from a match, or opening an invite link, goes straight to online play.
if (invited) { show('online'); connect(); if (!name) $('nameInput').focus(); } else show('home');
