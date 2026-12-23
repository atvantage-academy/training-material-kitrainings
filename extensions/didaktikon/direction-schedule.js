/* =============================================================================
   Regie: Zeitschemas – `skr.ext.didaktikon.directionSchedule`
   -----------------------------------------------------------------------------
   Beginn, Ende und Pausen eines Tages und die Rechnung damit. OHNE DOM. Nur für die Teile der
   Regie (direction.js).

     directionSchedule.hm(text)           „hh:mm“ in Minuten seit Mitternacht, sonst null
     directionSchedule.fmt(minuten)       Minuten als „hh:mm“
     directionSchedule.pattern(start, h)  das Raster eines Schnellknopfs, halber oder ganzer Tag
     directionSchedule.tidy(s)            die Pausen sortiert, ihre Minuten als Zahl
     directionSchedule.valid(s)           Beginn vor Ende, Pausen dazwischen, ohne Überschneidung
     directionSchedule.isHalf(s)          höchstens 300′ von Beginn bis Ende
     directionSchedule.points(s)          Beginn, Pausen und Ende als Folge von Grenzen
     directionSchedule.fromPoints(liste)  und zurück
     directionSchedule.netMinutes(s)      die Minuten der Blöcke
     directionSchedule.warnings(s)        eine Pause unter MIN_BREAK, ein Block über LONGEST –
                                          als [{key, values}] für die Texte der Erweiterung
     directionSchedule.fromRepo(json)     die Zeitschemas der Schulung oder Unterlage
     directionSchedule.todayAt(text, ms)  die Uhrzeit „hh:mm“ am Tag von ms, in ms
     directionSchedule.minuteOf(ms)       die Minute des Tages von ms, mit Sekunden als Bruch
     directionSchedule.place(von, n, b)   n Minuten ab von über die Blöcke b gelegt
     directionSchedule.saved(store)       die gespeicherten Zeitschemas mit Namen
     directionSchedule.keep(store, n, s)  eines speichern; drop(store, n) eines löschen

   DIE RASTER DER SCHNELLKNÖPFE (QUICK): Pausen als Abstand zum Beginn – 15′, 60′, 15′ und 15′
   (ab 09:00 um 10:30, 12:00, 14:30 und 16:00 Uhr) –, Ende nach 480′ (halber Tag: eine Pause
   nach 90′, Ende nach 195′).

   GESPEICHERTE ZEITSCHEMAS gelten für alle Schulungen der Unterlage (`skr.storage`, ein
   Schlüssel ohne die Schulung). Über Unterlagen hinweg bietet der Kern keinen Speicher.
   ============================================================================= */
(function () {
  "use strict";

  var MINUTE = 60000;
  var SNAP = 5, MIN_BREAK = 15, LONGEST = 150;
  var QUICK = ["09:00", "08:30", "08:00"];
  var FULL_BREAKS = { "09:00": [90, 180, 330, 420] };
  var SAVED = "skr-didaktikon:schedules";

  function hm(text) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(text || ""));
    return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  }
  function fmt(m) { return (m < 600 ? "0" : "") + Math.floor(m / 60) + ":" + (m % 60 < 10 ? "0" : "") + (m % 60); }

  function pattern(start, half) {
    var s0 = hm(start);
    if (half) return { start: fmt(s0), end: fmt(s0 + 195), breaks: [{ at: fmt(s0 + 90), minutes: 15 }] };
    var offs = FULL_BREAKS[start] || [90, 195, 345, 420];
    var mins = [15, 60, 15, 15];
    return { start: fmt(s0), end: fmt(s0 + 480), breaks: offs.map(function (o, i) { return { at: fmt(s0 + o), minutes: mins[i] }; }) };
  }

  function tidy(s) {
    return {
      start: s.start, end: s.end,
      breaks: (s.breaks || []).map(function (b) { return { at: b.at, minutes: Number(b.minutes) }; })
        .sort(function (a, b) { return hm(a.at) - hm(b.at); })
    };
  }

  function valid(s) {
    if (!s || hm(s.start) === null || hm(s.end) === null || hm(s.start) >= hm(s.end) || !Array.isArray(s.breaks)) return false;
    var last = hm(s.start);
    return tidy(s).breaks.every(function (b) {
      var from = hm(b.at), n = Number(b.minutes);
      var ok = from !== null && n >= 1 && from > last && from + n < hm(s.end);
      last = from + n;
      return ok;
    });
  }

  function isHalf(s) { return hm(s.end) - hm(s.start) <= 300; }

  function points(s) {
    var list = [hm(s.start)];
    s.breaks.forEach(function (b) { list.push(hm(b.at), hm(b.at) + b.minutes); });
    list.push(hm(s.end));
    return list;
  }
  function fromPoints(list) {
    var breaks = [];
    for (var i = 1; i < list.length - 1; i += 2) breaks.push({ at: fmt(list[i]), minutes: list[i + 1] - list[i] });
    return { start: fmt(list[0]), end: fmt(list[list.length - 1]), breaks: breaks };
  }

  function netMinutes(s) {
    var p = points(s), n = 0;
    for (var i = 0; i < p.length; i += 2) n += p[i + 1] - p[i];
    return n;
  }

  function warnings(s) {
    var out = [];
    s.breaks.forEach(function (b) { if (b.minutes < MIN_BREAK) out.push({ key: "directionScheduleShortBreak", values: { at: b.at, minutes: b.minutes } }); });
    var p = points(s);
    for (var i = 0; i < p.length; i += 2) {
      if (p[i + 1] - p[i] > LONGEST) out.push({ key: "directionScheduleNoBreak", values: { from: fmt(p[i]), to: fmt(p[i + 1]), minutes: p[i + 1] - p[i] } });
    }
    return out;
  }

  /* Zeitschemas aus dem Repo (`schedules` der training.yml oder der Unterlage): je Name die
     Blöcke als „HH:MM-HH:MM“. Was sich nicht lesen lässt, entfällt. */
  function fromRepo(json) {
    try {
      return JSON.parse(json || "[]").map(function (x) {
        var p = [];
        (x.blocks || []).forEach(function (b) { p.push(hm(b.slice(0, 5)), hm(b.slice(6))); });
        return { name: String(x.name), schedule: fromPoints(p) };
      }).filter(function (x) { return valid(x.schedule); });
    } catch (e) { return []; }
  }

  function todayAt(text, now) { var d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime() + hm(text) * MINUTE; }
  function minuteOf(ms) { var d = new Date(ms); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }

  /* `minutes` ab `from` über die Blöcke gelegt – die Pausen bleiben frei; was über den letzten
     Block hinausgeht, steht danach und ist markiert: { parts: [[von, bis, drüber]], end }. */
  function place(from, minutes, blocks) {
    var parts = [], t = from, left = minutes;
    for (var i = 0; i < blocks.length && left > 0; i++) {
      var a = Math.max(t, blocks[i][0]), b = blocks[i][1];
      if (a >= b) continue;
      var take = Math.min(left, b - a);
      parts.push([a, a + take, false]);
      left -= take; t = a + take;
    }
    if (left > 0) { var start = Math.max(t, blocks.length ? blocks[blocks.length - 1][1] : t); parts.push([start, start + left, true]); t = start + left; }
    return { parts: parts, end: t };
  }

  function saved(store) {
    var list = store.get(SAVED);
    return Array.isArray(list) ? list.filter(function (x) {
      return x && typeof x.name === "string" && x.name.trim() && valid(x.schedule);
    }).map(function (x) { return { name: x.name.trim(), schedule: tidy(x.schedule) }; }) : [];
  }
  function keep(store, name, s) {
    var list = saved(store).filter(function (x) { return x.name !== name; });
    list.push({ name: name, schedule: tidy(s) });
    store.set(SAVED, list);
  }
  function drop(store, name) {
    store.set(SAVED, saved(store).filter(function (x) { return x.name !== name; }));
  }

  window.skr.ext.register("didaktikon", function () {
    return {
      directionSchedule: Object.freeze({
        MINUTE: MINUTE, SNAP: SNAP, MIN_BREAK: MIN_BREAK, LONGEST: LONGEST, QUICK: QUICK,
        hm: hm, fmt: fmt, pattern: pattern, tidy: tidy, valid: valid, isHalf: isHalf, points: points,
        fromPoints: fromPoints, netMinutes: netMinutes, warnings: warnings, fromRepo: fromRepo,
        todayAt: todayAt, minuteOf: minuteOf, place: place, saved: saved, keep: keep, drop: drop
      })
    };
  });
})();
