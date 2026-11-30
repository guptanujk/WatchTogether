const { WebSocketServer } = require('ws');
const wss = new WebSocketServer({ port: process.env.PORT || 8080 });
const rooms = new Map(); // roomId -> { clients:Set, state:{playing,time,at} }

function count(r) {
  const msg = JSON.stringify({ type: 'count', n: r.clients.size });
  r.clients.forEach((c) => c.readyState === 1 && c.send(msg));
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.type === 'join' && typeof m.room === 'string') {
      ws.room = m.room;
      if (!rooms.has(m.room)) rooms.set(m.room, { clients: new Set(), state: null });
      const r = rooms.get(m.room);
      r.clients.add(ws);
      if (r.state) { // catch the newcomer up
        const t = r.state.time + (r.state.playing ? (Date.now() - r.state.at) / 1000 : 0);
        ws.send(JSON.stringify({ type: 'ctrl', action: r.state.playing ? 'play' : 'pause', time: t }));
      }
      count(r);
    } else if (ws.room && rooms.has(ws.room)) {
      const r = rooms.get(ws.room);
      if (m.type === 'ctrl') {
        const playing = m.action === 'play' ? true : m.action === 'pause' ? false : r.state?.playing ?? false;
        r.state = { playing, time: m.time, at: Date.now() };
      }
      r.clients.forEach((c) => c !== ws && c.readyState === 1 && c.send(JSON.stringify(m)));
    }
  });
  ws.on('close', () => {
    const r = rooms.get(ws.room);
    if (!r) return;
    r.clients.delete(ws);
    r.clients.size ? count(r) : rooms.delete(ws.room);
  });
});
console.log('Party server on', process.env.PORT || 8080);
