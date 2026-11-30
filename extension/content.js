// ====== CONFIG ======
// Local testing: ws://localhost:8080  |  Real use: wss://your-deployed-server
const SERVER = 'ws://34.55.78.154:8080';

// Capture ?party=ROOM immediately, before Netflix's SPA rewrites the URL
const urlParty = new URLSearchParams(location.search).get('party');
if (urlParty) sessionStorage.setItem('np-join', urlParty);

// Inject page-context helper
const s = document.createElement('script');
s.src = chrome.runtime.getURL('inject.js');
(document.head || document.documentElement).appendChild(s);
const pageCmd = (cmd, time) => window.postMessage({ src: 'np-content', cmd, time }, '*');

let ws = null, room = null, video = null, panel = null, ignoreUntil = 0;

// ---------- 1. "Start Party" buttons on browse pages ----------
function addPartyButtons() {
  // Selector may need tweaking if Netflix changes its markup
  document.querySelectorAll('[data-uia="play-button"], [data-uia="episode-play"]').forEach((btn) => {
    if (btn.dataset.npDone) return;
    btn.dataset.npDone = '1';
    const b = document.createElement('button');
    b.className = 'np-btn';
    b.textContent = '🎉 Start Party';
    b.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      sessionStorage.setItem('np-create', '1');
      btn.click(); // trigger the normal Netflix play
    });
    btn.insertAdjacentElement('afterend', b);
  });
}

// ---------- 2. Watch page: create/join room ----------
function randomId() { return Math.random().toString(36).slice(2, 8); }
function getName() {
  let n = localStorage.getItem('np-name');
  if (!n) { n = prompt('Your name for the party chat?') || 'Guest'; localStorage.setItem('np-name', n); }
  return n;
}

function startSession(v) {
  video = v;
  const joinRoom = sessionStorage.getItem('np-join');
  const create = sessionStorage.getItem('np-create');
  sessionStorage.removeItem('np-join'); sessionStorage.removeItem('np-create');
  if (joinRoom) room = joinRoom;
  else if (create) room = randomId();
  else return; // plain watching, no party

  const videoId = location.pathname.split('/')[2];
  const link = `https://www.netflix.com/watch/${videoId}?party=${room}`;
  buildPanel(link);

  ws = new WebSocket(SERVER);
  ws.onopen = () => ws.send(JSON.stringify({ type: 'join', room }));
  ws.onmessage = (ev) => handleMsg(JSON.parse(ev.data));
  ws.onclose = () => addChat('system', 'Disconnected from party server.');

  ['play', 'pause', 'seeked'].forEach((evt) =>
    video.addEventListener(evt, () => {
      if (Date.now() < ignoreUntil) return; // ignore events we caused
      send({ type: 'ctrl', action: evt === 'seeked' ? 'seek' : evt, time: video.currentTime });
    })
  );
}

function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }

function handleMsg(m) {
  if (m.type === 'chat') addChat(m.name, m.text);
  else if (m.type === 'count') panel.querySelector('.np-count').textContent = `${m.n} watching`;
  else if (m.type === 'ctrl' && video) {
    ignoreUntil = Date.now() + 1200;
    if (m.action === 'seek' || Math.abs(video.currentTime - m.time) > 1.5) pageCmd('seek', m.time);
    if (m.action === 'play') video.play();
    if (m.action === 'pause') video.pause();
  }
}

// ---------- 3. Chat panel ----------
function buildPanel(link) {
  panel = document.createElement('div');
  panel.className = 'np-panel';
  panel.innerHTML = `
    <div class="np-head">
      <b>🎉 Watch Party</b> <span class="np-count">1 watching</span>
      <button class="np-copy">Copy link</button>
      <button class="np-min">–</button>
    </div>
    <div class="np-body">
      <div class="np-msgs"></div>
      <input class="np-input" placeholder="Say something…" />
    </div>`;
  const copy = panel.querySelector('.np-copy');
  copy.onclick = () => { navigator.clipboard.writeText(link); copy.textContent = 'Copied ✓'; setTimeout(() => (copy.textContent = 'Copy link'), 1500); };
  panel.querySelector('.np-min').onclick = () => panel.classList.toggle('np-collapsed');
  const input = panel.querySelector('.np-input');
  // Stop Netflix hotkeys (space, f, m...) from firing while typing
  ['keydown', 'keyup', 'keypress'].forEach((t) => input.addEventListener(t, (e) => e.stopPropagation()));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && input.value.trim()) {
      const name = getName();
      send({ type: 'chat', name, text: input.value.trim() });
      addChat(name, input.value.trim());
      input.value = '';
    }
  });
  mountPanel();
}
function mountPanel() { if (panel) (document.fullscreenElement || document.body).appendChild(panel); }
document.addEventListener('fullscreenchange', mountPanel); // keep chat visible in fullscreen

function addChat(name, text) {
  const box = panel.querySelector('.np-msgs');
  const d = document.createElement('div');
  d.innerHTML = `<b></b> <span></span>`;
  d.querySelector('b').textContent = name + ':';
  d.querySelector('span').textContent = text;
  box.appendChild(d); box.scrollTop = box.scrollHeight;
}

// ---------- 4. Main loop (Netflix is a SPA, so poll) ----------
setInterval(() => {
  addPartyButtons();
  const onWatch = location.pathname.startsWith('/watch/');
  const v = document.querySelector('video');
  if (onWatch && v && !video) startSession(v);
  if (!onWatch && video) { // left the player: tear down
    if (ws) ws.close();
    if (panel) panel.remove();
    ws = panel = video = room = null;
  }
}, 1000);
