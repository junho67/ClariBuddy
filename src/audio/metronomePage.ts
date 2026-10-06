/**
 * The metronome's audio engine, as a self-contained page.
 *
 * It lives in a WebView because the app has no native audio playback module,
 * and adding one would mean a native rebuild. That turns out to be the better
 * engine anyway: Web Audio schedules on the sound card's own clock, so clicks
 * land where they were asked to land, whereas a JS timer in React Native
 * drifts by exactly as much as the bridge is busy — which, on the practice
 * screen, is whenever the 3D scene draws a frame.
 *
 * The classic lookahead scheduler: a coarse timer wakes up every 25ms and
 * schedules every click that falls inside the next 150ms. The timer may be
 * late; the clicks cannot be.
 */
export const METRONOME_PAGE_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}</style>
</head><body><script>
(function () {
  var ctx = null;
  var timer = null;
  var nextTime = 0;
  var beat = 0;
  var bpm = 90;
  var beatsPerBar = 4;
  var accent = true;
  var LOOKAHEAD_MS = 25;
  var SCHEDULE_AHEAD = 0.15;

  function post(msg) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }

  function ensureCtx() {
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    return ctx;
  }

  /** One click: a short sine burst with a fast decay, so it reads as a tick. */
  function click(time, strong) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = strong ? 1650 : 1050;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(strong ? 0.55 : 0.3, time + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + 0.06);
  }

  function schedule() {
    if (!ctx) return;
    while (nextTime < ctx.currentTime + SCHEDULE_AHEAD) {
      var inBar = beatsPerBar > 0 ? beat % beatsPerBar : 0;
      var strong = accent && inBar === 0;
      click(nextTime, strong);
      // The message is delayed to the moment the sound actually lands, so the
      // flash on screen is not up to 150ms early.
      (function (delay, b, s) {
        setTimeout(function () { post({ type: 'beat', beat: b, strong: s }); },
          Math.max(0, delay * 1000));
      })(nextTime - ctx.currentTime, inBar, strong);
      nextTime += 60 / bpm;
      beat++;
    }
  }

  function start() {
    var c = ensureCtx();
    if (!c) { post({ type: 'audio', state: 'unavailable' }); return; }
    var go = function () {
      beat = 0;
      nextTime = c.currentTime + 0.08;
      if (timer) clearInterval(timer);
      timer = setInterval(schedule, LOOKAHEAD_MS);
      schedule();
      post({ type: 'audio', state: c.state });
    };
    if (c.state === 'suspended' && c.resume) {
      c.resume().then(go, function () { post({ type: 'audio', state: c.state }); go(); });
    } else {
      go();
    }
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
  }

  window.__metro = {
    set: function (o) {
      if (typeof o.bpm === 'number') bpm = Math.max(30, Math.min(240, o.bpm));
      if (typeof o.beatsPerBar === 'number') beatsPerBar = o.beatsPerBar;
      if (typeof o.accent === 'boolean') accent = o.accent;
    },
    start: start,
    stop: stop
  };

  post({ type: 'ready' });
})();
</script></body></html>`;
