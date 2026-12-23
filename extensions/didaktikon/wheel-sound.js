/* =============================================================================
   Glücksrad: der Ton – `skr.ext.didaktikon.wheelSound`
   -----------------------------------------------------------------------------
   Web Audio für das Layout `wheel`: ein Klacken je Segment, im Browser in einen Puffer gerechnet,
   und beim Ergebnis Applaus – eine Aufnahme unter CC0 (files/sounds/applause.mp3, Herkunft unten).
   Alles läuft über einen gemeinsamen Ausgang: ein sanfter Kompressor, danach die Lautstärke des
   Schiebers. Ohne Web Audio bleibt es still. Nur für wheel.js.

     wheelSound.volume(wert)   setzt die Lautstärke (0…1)
     wheelSound.level()        die Lautstärke
     wheelSound.prepare()      vor der Drehung: Klacken rechnen, Applaus laden
     wheelSound.tick()         ein Klacken
     wheelSound.applause()     der Applaus, sobald er geladen ist
   ============================================================================= */
(function () {
  "use strict";

  /* Die Adresse dieses Skripts – daneben liegen die Klänge (files/sounds/). */
  var SCRIPT = (document.currentScript && document.currentScript.src) || location.href;

  var audio = null, out = null, master = null, level = 0.8;

  function volume(v) {
    level = Math.max(0, Math.min(1, v));
    if (master) { master.gain.value = 2.5 * level; }
  }

  /* Ein Kompressor fängt die Spitzen ab, danach die Lautstärke. */
  function chain(a) {
    if (!a.createDynamicsCompressor) { return a.destination; }
    var comp = a.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.25;
    master = a.createGain();
    master.gain.value = 2.5 * level;
    comp.connect(master);
    master.connect(a.destination);
    return comp;
  }

  function context() {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) { return null; }
    try {
      if (!audio) {
        audio = new C();
        out = chain(audio);
      }
      if (audio.state === "suspended" && audio.resume) { audio.resume(); }
    } catch (e) { return null; }
    return audio;
  }

  function bandpass(sr, f0, Q) {
    var w0 = 2 * Math.PI * f0 / sr, alpha = Math.sin(w0) / (2 * Q), a0 = 1 + alpha;
    return { b0: alpha / a0, b2: -alpha / a0, a1: -2 * Math.cos(w0) / a0, a2: (1 - alpha) / a0 };
  }

  /* Auf einen Mittelwert bringen und weich begrenzen: laut, ohne harte Spitzen. */
  function loud(channels, rms) {
    var sum = 0, count = 0;
    channels.forEach(function (c) { for (var i = 0; i < c.length; i++) { sum += c[i] * c[i]; count++; } });
    var g = sum > 0 ? rms / Math.sqrt(sum / count) : 1;
    channels.forEach(function (c) { for (var i = 0; i < c.length; i++) { c[i] = Math.tanh(c[i] * g); } });
  }

  /* Das Klacken beim Weiterdrehen: ein kurzer, heller Anschlag an einem Holzstift und ein
     gedämpfter Körper darunter – kein Piepton. */
  function tickSamples(sr) {
    var length = Math.floor(sr * 0.05), data = new Float32Array(length);
    var f = bandpass(sr, 2400, 1.1), x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (var i = 0; i < length; i++) {
      var t = i / sr;
      var x = (Math.random() * 2 - 1) * Math.exp(-t / 0.0025);
      var y = f.b0 * x + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      data[i] = 2.2 * y + 0.5 * Math.sin(2 * Math.PI * 520 * t) * Math.exp(-t / 0.012);
    }
    loud([data], 0.25);
    return data;
  }

  var buffers = {};
  function buffer(a, name, make) {
    if (!buffers[name]) {
      var channels = make(a.sampleRate);
      if (!(channels instanceof Array)) { channels = [channels]; }
      var b = a.createBuffer(channels.length, channels[0].length, a.sampleRate);
      channels.forEach(function (c, i) { b.getChannelData(i).set(c); });
      buffers[name] = b;
    }
    return buffers[name];
  }

  /* Einen Puffer über den gemeinsamen Ausgang abspielen. */
  function sound(a, b, gain, delay) {
    try {
      var src = a.createBufferSource(), g = a.createGain();
      src.buffer = b;
      g.gain.value = gain;
      src.connect(g);
      g.connect(out);
      src.start(a.currentTime + (delay || 0));
    } catch (e) { /* ohne Ton weiter */ }
  }

  function tick() {
    var a = context();
    if (!a || !a.createBuffer) { return; }
    try { sound(a, buffer(a, "tick", tickSamples), 0.7); } catch (e) { /* ohne Ton weiter */ }
  }

  /* Der Applaus ist eine Aufnahme: rund 40 Menschen, von BigSoundBank (LaSonotheque), Nr. 3518
     „Applause from 40 people 2“, CC0 (https://bigsoundbank.com/applause-from-40-people-2-s3518.html),
     auf gut fünf Sekunden gekürzt, mit Ausklingen und normalisierter Lautheit. Sie liegt neben
     diesem Skript (files/sounds/applause.mp3) und wird vor der ersten Drehung geladen. */
  var APPLAUSE = (function () {
    try { return new URL("sounds/applause.mp3", SCRIPT).href; } catch (e) { return null; }
  })();
  var clapping = null, loading = null;

  function loadApplause(a) {
    if (clapping || loading || !APPLAUSE || typeof window.fetch !== "function") { return; }
    loading = window.fetch(APPLAUSE)
      .then(function (r) { if (!r.ok) { throw new Error(String(r.status)); } return r.arrayBuffer(); })
      .then(function (data) {
        // decodeAudioData gibt es als Promise und, in älteren Browsern, nur mit Rückruf.
        return new Promise(function (resolve, reject) {
          var p = a.decodeAudioData(data, resolve, reject);
          if (p && typeof p.then === "function") { p.then(resolve, reject); }
        });
      })
      .then(function (b) { clapping = b; }, function () { loading = null; });
  }

  function applause() {
    var a = context();
    if (!a) { return; }
    function go() { if (clapping) { sound(a, clapping, 1, 0.02); } }
    if (clapping) { go(); return; }
    loadApplause(a);
    if (loading) { loading.then(go); }
  }

  /* Vor der Drehung laden und rechnen, damit der Applaus pünktlich kommt. */
  function prepare() {
    var a = context();
    if (!a || !a.createBuffer) { return; }
    try { buffer(a, "tick", tickSamples); } catch (e) { /* ohne Ton */ }
    loadApplause(a);
  }

  window.skr.ext.register("didaktikon", function () {
    return {
      wheelSound: Object.freeze({
        volume: volume, level: function () { return level; }, prepare: prepare, tick: tick, applause: applause
      })
    };
  });
})();
