/* =============================================================================
   Regie: der Zustand – `skr.ext.didaktikon.directionState`
   -----------------------------------------------------------------------------
   Was in der Regie gerade gilt, und die Rechnung damit. OHNE DOM. Nur für die Teile der Regie
   (direction.js).

     directionState.create(ablauf, optionen)   ein Zustand, siehe unten

   DER ABLAUF (`ablauf`) liest direction.js aus der Seite: `units` in der Reihenfolge des Kurses
   (je Einheit id, index, entry, day, kind, minutes, last), `entries` je id mit ihren `units`,
   `order` der Einträge und `days` mit ihrem Budget.

   DIE OPTIONEN: `store` (`skr.storage`), `key` des Stands, `days` des Kurses, `testClock` (die
   Testuhr der lokalen Vorschau), `repo` (die Zeitschemas der Schulung, directionSchedule.fromRepo).

   DER STAND (`data`) liegt im Browser unter `key` – `{course, day, dayStart, dayRunning, paused,
   pauseStart, status, current, since, started, unitPaused, log, notes, schedule, scheduleEdited,
   dayLog, onBreak, breakPrompt, breakAfter, total, days}`; `total` und `days` liest der Knopf auf
   der Startseite (training-start.js). Die Darstellung liest ihn, geändert wird er nur über die
   Methoden.

   DER STAND GEGENÜBER DEM PLAN (`delta`): Die Position ist die geplante Zeit aller erledigten
   und ausgelassenen Einheiten, dazu die laufende Einheit bis zu ihrer Dauer. Sie sollte bei der
   geplanten Zeit der Tage davor plus der Nettozeit des Tages stehen (ohne Pausen). Ist sie
   weiter, liegt die Trainer:in voraus, sonst hinterher.

   DIE PAUSEN DES ZEITSCHEMAS sind Vorschläge, keine Automatik. Nach „Erledigt“ (`done`) steht
   `breakPrompt`, wenn am Ende eines Moduls die nächste offene Pause in weniger als BREAK_WINDOW
   Minuten beginnt oder schon fällig ist, oder wenn die Trainer:in sie auf „nach dieser Einheit“
   geschoben hat (`breakAfter`). Je Tag merkt das Protokoll (`dayLog[tag].breaks`, nach der Stelle
   der Pause im Zeitschema) Beginn und Ende einer genommenen und jede ausgelassene Pause, dazu die
   spontanen kurzen (`shortBreaks`).

   DIE TESTUHR (nur in der lokalen Vorschau): Die Uhrzeit steht still, bis die Trainer:in sie
   weiterstellt (`skr-didaktikon:direction-clock`). Jede Handlung merkt sich vorher den Stand
   mit der Uhrzeit (`snapshot`, höchstens HISTORY_MAX); wird die Uhr zurückgestellt, gilt wieder
   der Stand vor der ersten Handlung nach der neuen Uhrzeit. Die Notizen bleiben, wie sie sind.
   ============================================================================= */
(function () {
  "use strict";

  var S = window.skr.ext.didaktikon.directionSchedule;
  var MINUTE = S.MINUTE;
  var CLOCK = "skr-didaktikon:direction-clock";
  var HISTORY_MAX = 300;
  var BREAK_WINDOW = 30, FIT_TOLERANCE = 5;

  function sum(list) { return list.reduce(function (s, u) { return s + u.minutes; }, 0); }

  function fresh() {
    return { course: null, day: 0, dayStart: null, dayRunning: false, paused: 0, pauseStart: null, status: {}, current: null, since: null, started: null, unitPaused: 0, log: {}, notes: {} };
  }

  function State(plan, options) {
    this.plan = plan;
    this.store = options.store;
    this.key = options.key;
    this.history = options.key + ":test-history";
    this.days = options.days;
    this.testClock = !!options.testClock;
    this.repo = options.repo || [];
    this.half = this.budgetOf(1) <= 240;
    var s = this.store.get(this.key);
    this.data = s && typeof s === "object" && s.status ? s : fresh();
  }
  var p = State.prototype;

  /* --- Uhr und Speicher ------------------------------------------------------- */
  p.fixedClock = function () {
    if (!this.testClock) return null;
    var c = this.store.get(CLOCK);
    return c && typeof c.at === "number" && isFinite(c.at) ? c.at : null;
  };
  p.now = function () { var at = this.fixedClock(); return at === null ? Date.now() : at; };
  p.setClock = function (at) {
    if (at !== null && at < this.now()) this.rewind(at);
    this.store.set(CLOCK, at === null ? null : { at: at });
  };
  p.snapshots = function () { var h = this.testClock ? this.store.get(this.history) : null; return Array.isArray(h) ? h : []; };
  p.snapshot = function () {
    if (!this.testClock) return;
    var h = this.snapshots();
    h.push({ at: this.now(), state: JSON.parse(JSON.stringify(this.data)) });
    this.store.set(this.history, h.slice(-HISTORY_MAX));
  };
  p.rewind = function (at) {
    var h = this.snapshots();
    var i = -1;
    for (var k = 0; k < h.length; k++) if (h[k].at > at) { i = k; break; }
    if (i < 0) return;
    var notes = this.data.notes;
    this.data = h[i].state;
    this.data.notes = notes;
    this.store.set(this.history, h.slice(0, i));
    this.save();
  };
  /* Mit der Zahl der Einheiten und Tage – der Knopf auf der Startseite beschriftet sich danach. */
  p.save = function () { this.data.total = this.plan.units.length; this.data.days = this.days; this.store.set(this.key, this.data); };
  /* Kurs beenden oder zurücksetzen: Stand, Notizen und Verlauf der Testuhr gehen verloren. */
  p.forget = function () { this.store.remove(this.key); this.store.remove(this.history); this.data = fresh(); };

  /* --- Abfragen --------------------------------------------------------------- */
  p.isOpen = function (u) { return !this.data.status[u.id]; };
  p.byId = function (id) { var units = this.plan.units; for (var i = 0; i < units.length; i++) if (units[i].id === id) return units[i]; return null; };
  p.firstOpen = function (from) {
    var units = this.plan.units;
    for (var i = from || 0; i < units.length; i++) if (this.isOpen(units[i])) return units[i];
    for (var j = 0; j < (from || 0); j++) if (this.isOpen(units[j])) return units[j];
    return null;
  };
  /* Die laufende Einheit – ist die gemerkte erledigt, die erste offene. */
  p.current = function () {
    var u = this.data.current ? this.byId(this.data.current) : null;
    if (u && this.isOpen(u)) return u;
    u = this.firstOpen(0);
    this.data.current = u ? u.id : null;
    return u;
  };
  p.firstOfDay = function (day) {
    var units = this.plan.units;
    for (var i = 0; i < units.length; i++) if (units[i].day === day && this.isOpen(units[i])) return units[i];
    return null;
  };
  p.upcoming = function (u, n) {
    var list = [], units = this.plan.units;
    for (var i = u.index + 1; i < units.length && list.length < n; i++) if (this.isOpen(units[i])) list.push(units[i]);
    return list;
  };
  p.pausedNow = function (now) { return this.data.paused + (this.data.pauseStart ? now - this.data.pauseStart : 0); };
  /* Nettominuten seit Beginn des Tages, ohne Pausen. */
  p.elapsed = function (now) { var d = this.data; return d.dayStart ? Math.max(0, (now - d.dayStart - this.pausedNow(now)) / MINUTE) : 0; };
  /* Nettominuten in der laufenden Einheit. */
  p.running = function (now) {
    var d = this.data;
    if (!d.since) return 0;
    var since = d.since + (d.pauseStart && d.pauseStart > d.since ? now - d.pauseStart : 0);
    return Math.max(0, (now - since) / MINUTE);
  };
  p.budgetOf = function (day) {
    var days = this.plan.days;
    for (var i = 0; i < days.length; i++) if (days[i].day === day) return days[i].budget;
    return 360;
  };
  /* Minuten voraus (positiv) oder hinterher (negativ). */
  p.delta = function (now) {
    var self = this, u = this.current();
    var position = sum(this.plan.units.filter(function (x) { return !self.isOpen(x); }));
    if (u) position += Math.min(this.running(now), u.minutes);
    var before = sum(this.plan.units.filter(function (x) { return x.day < self.data.day; }));
    return Math.round(position - (before + this.elapsed(now)));
  };
  /* Was bis heute offen ist. */
  p.today = function () { var self = this; return this.plan.units.filter(function (x) { return self.isOpen(x) && x.day <= self.data.day; }); };
  p.plannedOn = function (day) { return sum(this.plan.units.filter(function (u) { return u.day === day; })); };
  /* Die offenen Minuten des Moduls einer Einheit, ab ihr. */
  p.openMinutesFrom = function (u) { var self = this; return sum(this.plan.entries[u.entry].units.filter(function (x) { return self.isOpen(x) && x.index >= u.index; })); };
  p.notesList = function () { var n = this.data.notes; return this.plan.units.filter(function (u) { return n[u.id] && n[u.id].trim(); }); };
  p.notesCount = function () { var n = this.data.notes; return Object.keys(n).filter(function (k) { return n[k].trim(); }).length; };
  /* Erledigte und offene Einheiten bis zu einem Tag. */
  p.countUpTo = function (day) {
    var self = this, units = this.plan.units.filter(function (x) { return x.day <= day; });
    var done = units.filter(function (x) { return !self.isOpen(x); }).length;
    return { done: done, open: units.length - done };
  };

  /* --- Zeitschema --------------------------------------------------------------- */
  /* Das Schema des laufenden oder nächsten Tages – vor dem Kurs das erste der Schulung, sonst
     das Raster für 09:00 Uhr. */
  p.schedule = function () {
    if (this.data.schedule && S.valid(this.data.schedule)) return S.tidy(this.data.schedule);
    return this.repo.length ? this.repo[0].schedule : S.pattern("09:00", this.half);
  };
  /* Das Protokoll je Tag (`dayLog`): Zeitschema, Beginn, Ende, Pausen. */
  p.logDay = function () {
    var d = this.data;
    d.dayLog = d.dayLog || {};
    return d.dayLog[d.day] = d.dayLog[d.day] || {};
  };
  /* Ändert sich das Schema im laufenden Tag, gilt das neue. */
  p.setSchedule = function (s) {
    this.data.schedule = S.tidy(s);
    if (this.data.dayRunning) this.logDay().schedule = this.data.schedule;
    this.save();
  };
  /* Von Hand bearbeitet: Ein Klick auf ein Zeitschema fragt dann erst nach. */
  p.markEdited = function (edited) { this.data.scheduleEdited = edited; };
  p.setNote = function (id, text) {
    if (text.trim()) this.data.notes[id] = text; else delete this.data.notes[id];
    this.save();
  };

  /* --- Pausen ----------------------------------------------------------------- */
  p.breaksToday = function (now) {
    var taken = (((this.data.dayLog || {})[this.data.day] || {}).breaks) || {};
    return this.schedule().breaks.map(function (b, i) {
      var from = S.todayAt(b.at, now);
      return { index: i, at: b.at, minutes: b.minutes, from: from, to: from + b.minutes * MINUTE, log: taken[i] || null };
    });
  };
  p.openBreak = function (now) {
    var list = this.breaksToday(now);
    for (var i = 0; i < list.length; i++) if (!list[i].log) return list[i];
    return null;
  };
  /* Die vorgeschlagene Pause (`breakPrompt`) – ist sie inzwischen genommen oder ausgelassen,
     entfällt der Vorschlag: null. */
  p.proposedBreak = function (now) {
    var d = this.data;
    if (d.breakPrompt === null || d.breakPrompt === undefined) return null;
    var b = this.breaksToday(now)[d.breakPrompt];
    if (!b || b.log) { d.breakPrompt = null; return null; }
    return b;
  };
  /* Passt der Rest des Moduls ab u noch vor die Pause b? */
  p.fitsBefore = function (u, b, now) { return now + this.openMinutesFrom(u) * MINUTE <= b.from + FIT_TOLERANCE * MINUTE; };
  p.breakLog = function () { var log = this.logDay(); log.breaks = log.breaks || {}; return log.breaks; };
  /* Das Zeitschema des Tages, wie er läuft: genommene Pausen dort, wo sie lagen, mit ihrer
     Länge (die laufende bis zu ihrem geplanten Ende oder länger), ausgelassene ohne Platz, dazu
     die spontanen kurzen. */
  p.scheduleToday = function (now) {
    var d = this.data, s = this.schedule(), breaks = [];
    this.breaksToday(now).forEach(function (b) {
      if (b.log && b.log.skipped) return;
      if (!b.log || !b.log.start) { breaks.push({ at: b.at, minutes: b.minutes }); return; }
      var end = b.log.end || Math.max(now, d.onBreak && d.onBreak.index === b.index ? d.onBreak.until : b.log.start + b.minutes * MINUTE);
      breaks.push({ at: S.fmt(Math.round(S.minuteOf(b.log.start))), minutes: Math.max(1, Math.round((end - b.log.start) / MINUTE)) });
    });
    ((((d.dayLog || {})[d.day] || {}).shortBreaks) || []).forEach(function (x) {
      var end = x.end || Math.max(now, x.until || now);
      breaks.push({ at: S.fmt(Math.round(S.minuteOf(x.start))), minutes: Math.max(1, Math.round((end - x.start) / MINUTE)) });
    });
    return S.tidy({ start: s.start, end: s.end, breaks: breaks });
  };
  /* Was am Tag noch kommt, in Minuten je Eintrag: der Rest der laufenden Einheit und die offenen
     Einheiten ihres Moduls, dann die übrigen offenen Module des Tages. `since` ist die Minute,
     zu der das laufende Modul heute begann. */
  p.restOfDay = function (u, now) {
    var self = this, d = this.data, day = new Date(now).toDateString();
    var current = { id: u.entry, minutes: Math.max(0, u.minutes - this.running(now)) };
    this.plan.units.forEach(function (x) { if (x.entry === u.entry && x.id !== u.id && self.isOpen(x) && x.index > u.index) current.minutes += x.minutes; });
    var rest = [current];
    this.plan.order.forEach(function (id) {
      if (id === u.entry) return;
      var n = sum(self.plan.entries[id].units.filter(function (x) { return x.day === d.day && self.isOpen(x); }));
      if (n) rest.push({ id: id, minutes: n });
    });
    var since = S.minuteOf(now) - this.running(now);
    this.plan.units.forEach(function (x) {
      var l = (d.log || {})[x.id];
      if (x.entry === u.entry && l && l.started && d.status[x.id] && new Date(l.started).toDateString() === day) since = Math.min(since, S.minuteOf(l.started));
    });
    return { rest: rest, since: since };
  };

  /* --- Handlungen ------------------------------------------------------------- */
  /* Eine Einheit beginnt: `since` rückt bei jeder Pause nach (für die laufende Zeit), `started`
     bleibt die Uhrzeit des Beginns, `unitPaused` sammelt ihre Pausen. */
  p.beginUnit = function (now) { this.data.since = now; this.data.started = now; this.data.unitPaused = 0; };
  /* Kurs beginnen beginnt zugleich Tag 1. Das gewählte Zeitschema bleibt. */
  p.startCourse = function () {
    var chosen = this.schedule();
    this.data = fresh();
    this.data.schedule = chosen;
    this.data.course = { started: this.now() };
    this.beginDay();
  };
  /* Ein neuer Tag beginnt an seiner ersten offenen Einheit, auch wenn vom Tag davor etwas offen
     blieb. Sein Zeitschema: das eingestellte, sonst das vom Vortag. */
  p.beginDay = function () {
    var d = this.data, now = this.now();
    d.day = Math.min((d.day || 0) + 1, Math.max(this.days, 1));
    d.dayStart = now; d.dayRunning = true; d.paused = 0; d.pauseStart = null;
    this.beginUnit(now);
    d.schedule = this.schedule();
    var log = this.logDay();
    log.schedule = d.schedule;
    log.started = now;
    var u = this.firstOfDay(d.day) || this.current();
    d.current = u ? u.id : null;
  };
  p.endDay = function () {
    var d = this.data, now = this.now(), log = this.logDay();
    log.ended = now;
    log.paused = this.pausedNow(now);
    if (d.onBreak && log.breaks && log.breaks[d.onBreak.index]) log.breaks[d.onBreak.index].end = now;
    if (d.onBreak && d.onBreak.short && log.shortBreaks && log.shortBreaks.length) log.shortBreaks[log.shortBreaks.length - 1].end = now;
    d.dayRunning = false; d.pauseStart = null;
    d.onBreak = null; d.breakPrompt = null; d.breakAfter = null;
  };
  /* Pause und Weiter. */
  p.togglePause = function () {
    var d = this.data, now = this.now();
    if (d.pauseStart) {
      d.paused += now - d.pauseStart;
      if (d.since) {
        d.unitPaused = (d.unitPaused || 0) + now - Math.max(d.pauseStart, d.started || d.since);
        d.since += now - Math.max(d.pauseStart, d.since);
      }
      d.pauseStart = null;
    } else d.pauseStart = now;
  };
  p.advance = function (u, status) {
    this.data.status[u.id] = status;
    var next = this.firstOpen(u.index + 1);
    this.data.current = next ? next.id : null;
    this.beginUnit(this.now());
  };
  /* Erledigt merkt die Durchführung: begonnen, beendet, davon pausiert (ms) – eine laufende
     Pause zählt bis jetzt mit. Danach steht, wenn fällig, der Vorschlag einer Pause. */
  p.done = function (u) {
    var d = this.data, now = this.now();
    var started = d.started || d.since || now;
    var paused = (d.unitPaused || 0) + (d.pauseStart ? now - Math.max(d.pauseStart, started) : 0);
    d.log = d.log || {};
    d.log[u.id] = { started: started, ended: now, paused: paused };
    this.advance(u, "done");
    if (this.current()) this.promptBreak(u, now);
  };
  /* Überspringen heißt „nicht durchgeführt“: keine Ist-Zeit. */
  p.skip = function (u) { this.advance(u, "skipped"); };
  p.skipEntry = function (id) {
    var self = this, u = this.current();
    this.plan.entries[id].units.forEach(function (x) { if (self.isOpen(x)) self.data.status[x.id] = "skipped"; });
    if (!u || u.entry === id) {
      var next = this.firstOpen(u ? u.index + 1 : 0);
      this.data.current = next ? next.id : null;
      this.beginUnit(this.now());
    }
  };
  /* Springen: erledigte und ausgelassene Einheiten bleiben es, nur die gewählte wird wieder offen. */
  p.jump = function (id) {
    var u = this.byId(id);
    if (!u) return false;
    if (!this.isOpen(u)) delete this.data.status[u.id];
    this.data.current = u.id;
    this.beginUnit(this.now());
    return true;
  };
  p.promptBreak = function (u, now) {
    var d = this.data, b = this.openBreak(now);
    var deferred = b && d.breakAfter === b.index;
    d.breakAfter = null;
    var next = this.current();
    if (!b || !d.dayRunning || !next || next.day !== d.day) return;
    if (deferred || (u.last && now >= b.from - BREAK_WINDOW * MINUTE)) d.breakPrompt = b.index;
  };
  /* Pause beginnen: an einer Grenze beginnt danach die nächste Einheit neu, mitten in einer
     Einheit läuft sie nach der Pause weiter. Die Pause hält die Uhr an. */
  p.startBreak = function (b, boundary) {
    var d = this.data, now = this.now();
    if (d.pauseStart) this.togglePause();
    if (boundary) this.beginUnit(now);
    this.togglePause();
    d.onBreak = { index: b.index, until: now + b.minutes * MINUTE, boundary: !!boundary };
    this.breakLog()[b.index] = { start: now };
    d.breakPrompt = null; d.breakAfter = null;
  };
  p.endBreak = function () {
    var d = this.data, now = this.now(), b = d.onBreak;
    if (d.pauseStart) this.togglePause();
    if (b && b.short) {
      var shorts = this.logDay().shortBreaks || [];
      if (shorts.length) shorts[shorts.length - 1].end = now;
    } else if (b) {
      var entry = this.breakLog()[b.index] || { start: now };
      entry.end = now;
      this.breakLog()[b.index] = entry;
      if (b.boundary) this.beginUnit(now);
    }
    d.onBreak = null;
  };
  p.skipBreak = function (b) {
    this.breakLog()[b.index] = { skipped: true };
    this.data.breakPrompt = null; this.data.breakAfter = null;
    this.beginUnit(this.now());
  };
  /* Eine spontane kurze Pause, unabhängig vom Zeitschema: Die Einheit läuft danach weiter. */
  p.startShortBreak = function (minutes) {
    var d = this.data, now = this.now();
    if (d.pauseStart) this.togglePause();
    this.togglePause();
    d.onBreak = { index: null, short: true, until: now + minutes * MINUTE, boundary: false };
    var log = this.logDay();
    log.shortBreaks = log.shortBreaks || [];
    log.shortBreaks.push({ start: now, until: now + minutes * MINUTE });
  };
  p.breakFirst = function () { this.data.breakPrompt = null; this.beginUnit(this.now()); };
  p.breakAfterUnit = function (b) { this.data.breakAfter = b.index; };

  window.skr.ext.register("didaktikon", function () {
    return {
      directionState: Object.freeze({
        create: function (plan, options) { return new State(plan, options); },
        sum: sum
      })
    };
  });
})();
