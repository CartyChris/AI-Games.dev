/* ai-games.dev Game SDK v1 — auto-loaded into every hosted game.
   AIGames.submitScore(1234)            -> posts to the game's leaderboard (player must be signed in)
   AIGames.submitScore(99, 'speedrun')  -> named board
   AIGames.achievement('First Blood')   -> shows a toast on ai-games.dev
   AIGames.save('slot1', data) / AIGames.load('slot1') -> per-game local saves
   AIGames.on('pause', fn) / AIGames.on('resume', fn)    */
(function () {
  if (window.AIGames) return;
  var gid = window.__AIG_GAME || 'local';
  var handlers = {};
  function post(msg) { msg.__aigames = 1; try { parent.postMessage(msg, '*'); } catch (e) {} }
  var mem = {};
  function store() { try { var k = '__aig_t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch (e) { return null; } }
  var ls = store();
  window.AIGames = {
    version: 1,
    gameId: gid,
    submitScore: function (score, board) { score = Number(score); if (!isFinite(score)) return; post({ type: 'score', score: score, board: String(board || 'default').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'default' }); },
    achievement: function (name, icon) { post({ type: 'achievement', name: String(name).slice(0, 60), icon: String(icon || '🏆').slice(0, 4) }); },
    save: function (key, value) { var k = 'aig:' + gid + ':' + key, v = JSON.stringify(value); if (ls) ls.setItem(k, v); else mem[k] = v; },
    load: function (key) { var k = 'aig:' + gid + ':' + key, v = ls ? ls.getItem(k) : mem[k]; try { return v == null ? null : JSON.parse(v); } catch (e) { return null; } },
    on: function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
    ready: function () { post({ type: 'ready' }); }
  };
  addEventListener('message', function (e) {
    var d = e.data; if (!d || !d.__aigames_host) return;
    (handlers[d.type] || []).forEach(function (fn) { try { fn(d); } catch (err) {} });
  });
  addEventListener('load', function () { post({ type: 'loaded' }); });
})();
