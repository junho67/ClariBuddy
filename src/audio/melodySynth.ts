/**
 * A tiny clarinet-ish synth for the "Listen" step.
 *
 * Web Audio with a custom waveform that is mostly odd harmonics — the closed-
 * pipe colour a clarinet has — through a soft low-pass and a quick envelope.
 * Written as a plain script so it can run either straight in the page (web)
 * or inside a WebView (native), exactly as the metronome engine does.
 *
 * window.__synth.play(events, bpm)  events: [{ midi: number|null, beats }]
 * window.__synth.stop()
 * Reports progress through window.__synthNote(i) / postMessage({type:'note', i});
 * i = -1 when finished.
 */
export const SYNTH_JS = `
(function () {
  if (window.__synth) return;
  var ctx = null, timers = [], nodes = [];
  function report(i) {
    if (window.__synthNote) window.__synthNote(i);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'note', i: i }));
  }
  function ensure() {
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function wave(c) {
    var amps = [0, 1, 0.06, 0.5, 0.05, 0.28, 0.04, 0.14, 0.03, 0.08, 0.02, 0.04];
    var real = new Float32Array(amps.length), imag = new Float32Array(amps);
    return c.createPeriodicWave(real, imag);
  }
  function stop() {
    timers.forEach(clearTimeout); timers = [];
    nodes.forEach(function (n) { try { n.stop(); } catch (e) {} }); nodes = [];
  }
  function play(events, bpm) {
    stop();
    var c = ensure();
    if (!c) return false;
    var w = wave(c), spb = 60 / bpm, t = c.currentTime + 0.12, start = c.currentTime;
    var out = c.createGain(); out.gain.value = 0.8; out.connect(c.destination);
    events.forEach(function (e, i) {
      var dur = e.beats * spb;
      if (e.midi !== null) {
        var o = c.createOscillator();
        o.setPeriodicWave(w);
        // Written pitch for B-flat clarinet sounds a whole step lower.
        o.frequency.value = 440 * Math.pow(2, (e.midi - 2 - 69) / 12);
        var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400; f.Q.value = 0.6;
        var g = c.createGain();
        var end = t + Math.max(0.06, dur * 0.92);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.28, t + 0.035);
        g.gain.setValueAtTime(0.24, Math.max(t + 0.04, end - 0.05));
        g.gain.linearRampToValueAtTime(0, end);
        o.connect(f); f.connect(g); g.connect(out);
        o.start(t); o.stop(end + 0.02);
        nodes.push(o);
      }
      (function (i, at) { timers.push(setTimeout(function () { report(i); }, at)); })(i, (t - start) * 1000);
      t += dur;
    });
    timers.push(setTimeout(function () { report(-1); }, (t - start) * 1000));
    return true;
  }
  window.__synth = { play: play, stop: stop };
})();
`;

export const SYNTH_PAGE_HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>${SYNTH_JS}
if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));
</script></body></html>`;
