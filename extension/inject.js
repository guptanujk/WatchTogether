// Runs in the PAGE context so it can use Netflix's own player API.
// (Setting video.currentTime directly makes Netflix throw error M7375.)
(function () {
  function getPlayer() {
    try {
      const vp = netflix.appContext.state.playerApp.getAPI().videoPlayer;
      const sid = vp.getAllPlayerSessionIds().find((id) => id.startsWith('watch-'));
      return vp.getVideoPlayerBySessionId(sid);
    } catch (e) { return null; }
  }
  window.addEventListener('message', (e) => {
    if (e.source !== window || !e.data || e.data.src !== 'np-content') return;
    const p = getPlayer();
    if (!p) return;
    if (e.data.cmd === 'seek') p.seek(Math.round(e.data.time * 1000)); // ms
  });
})();
