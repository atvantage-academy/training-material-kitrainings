/* =============================================================================
   Regie: Zeiten als Text – `skr.ext.didaktikon.directionFormat`
   -----------------------------------------------------------------------------
   Dauern, Uhrzeiten und der Stand gegenüber dem Plan in den Texten der Erweiterung. OHNE DOM;
   die Uhrzeit im Format der Sprache der Seite. Nur für die Teile der Regie (direction.js).

     directionFormat.create(T, sprache)   die Formate zu den Texten T:
       hours(minuten)   „6 Std. 15 Min.“, „6 Std.“, „35 Min.“
       span(ms)         „5 Minuten“ oder „1 Std. 20 Min.“, aufgerundet auf die Minute
       clock(ms)        die Uhrzeit, Stunden und Minuten
       pad(n)           zweistellig
       pace(delta)      „im Plan“, „+5 Min. voraus“, „−5 Min. hinterher“ (bis 2′ gilt als im Plan)
       paceKind(delta)  on-time, ahead oder behind – für das Attribut `data-pace`
   ============================================================================= */
(function () {
  "use strict";

  var MINUTE = 60000;

  function create(T, lang) {
    function hours(minutes) {
      var m = Math.max(0, Math.round(minutes));
      var h = Math.floor(m / 60);
      m = m % 60;
      if (!h) return T("directionMinutesOnly", { minutes: m });
      return m ? T("directionHoursMinutes", { hours: h, minutes: m }) : T("directionHours", { hours: h });
    }
    function span(ms) {
      var m = Math.max(1, Math.ceil(ms / MINUTE));
      if (m === 1) return T("directionDurationOne");
      if (m < 60) return T("directionDurationMinutes", { minutes: m });
      return T("directionDurationHours", { hours: Math.floor(m / 60), minutes: m % 60 });
    }
    function clock(ms) { return new Date(ms).toLocaleTimeString(lang() || undefined, { hour: "2-digit", minute: "2-digit" }); }
    function pace(d) {
      if (Math.abs(d) <= 2) return T("directionOnTime");
      return d > 0 ? "+" + T("directionAhead", { minutes: d }) : "−" + T("directionBehind", { minutes: -d });
    }
    function paceKind(d) { return Math.abs(d) <= 2 ? "on-time" : d > 0 ? "ahead" : "behind"; }
    return { hours: hours, span: span, clock: clock, pad: pad, pace: pace, paceKind: paceKind };
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  window.skr.ext.register("didaktikon", function () {
    return { directionFormat: Object.freeze({ create: create }) };
  });
})();
