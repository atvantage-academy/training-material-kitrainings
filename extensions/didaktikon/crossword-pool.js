/* =============================================================================
   Kreuzworträtsel aus dem Pool (#622) – `skr.ext.didaktikon.crosswordPool(…)`
   -----------------------------------------------------------------------------
   `crosswordPool(wurzel, daten, pool, schluessel, render)`: die Auswahl der Themen und darunter
   ein Rätsel aus gezogenen Begriffen. `pool` ist `skr.ext.didaktikon.pool` (payload.js),
   `schluessel` `{ progress, selection, draw }` in `skr.storage`, `render` baut das Rätsel
   (crossword.js). Lädt nach dom.js und crossword-grid.js. Nur für crossword.js.

   ZIEHEN: `count` Begriffe aus der Auswahl, jedes Wort einmal (gleich nach
   `crosswordGrid.term` – „Pod“ und „POD“ aus zwei Themen sind ein Wort), höchstens so viele,
   wie die Auswahl hergibt.

   NICHT JEDE ZIEHUNG GIBT EIN GUTES GITTER: Ein Wort, das mit keinem anderen einen Buchstaben
   teilt, steht für sich, und in seltenen Fällen findet eines gar keinen Platz. Deshalb zieht
   das Skript bis zu VERSUCHE Mal und nimmt die Ziehung, in der alle Wörter liegen und die
   wenigsten für sich stehen (`crosswordGrid.score`) – die erste ohne beides sofort. Gibt die
   Auswahl nicht mehr Wörter her als verlangt, gibt es nur eine Ziehung. Was danach noch für
   sich steht oder fehlt, zeigt das Rätsel wie ein festes: mit den Wörtern, die liegen. So
   bleibt es immer lösbar, und die Zahl sinkt nie, nur weil ein Gitter schwer zu legen ist.

   DER STAND BLEIBT IM BROWSER: die Wahl der Themen (pool-selection.js, `crossword-selection`), die
   Ziehung als Stellen im Pool (`crossword-draw`, mit Prüfsumme des Pools) und der Fortschritt
   wie bei jedem Rätsel. Neu geladen, zeigt die Seite dasselbe Rätsel; eine neue Ziehung –
   durch die Auswahl oder „Neu beginnen“ – beginnt leer.
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var didaktikon = window.skr.ext.didaktikon;
  var grid = didaktikon.crosswordGrid;
  var fragen = didaktikon.dom.confirm;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  var KLASSE = "skr-didaktikon-crossword";
  var VERSUCHE = 12;

  function wort(e) { return grid.term(e.term || ""); }

  function Pool(wurzel, daten, pool, schluessel, render) {
    this.alle = daten.terms.filter(function (e) { return e && typeof e === "object" && wort(e).length >= 2; });
    this.anzahl = daten.count;
    this.pool = pool;
    this.schluessel = schluessel;
    this.render = render;
    this.speicher = window.skr.storage;
    this.pruefsumme = grid.checksum(JSON.stringify(daten));
    this.buehne = didaktikon.dom.element("div", KLASSE + "__drawn");
    this.wahl = this.auswahl(daten);
    wurzel.appendChild(this.wahl.element);
    wurzel.appendChild(this.buehne);
  }

  /* Die Auswahl der Themen. Steht schon ein Buchstabe im Gitter, fragt sie vor dem Neuziehen
     nach – wie „Neu beginnen“. Sonst zieht sie sofort. */
  Pool.prototype.auswahl = function (daten) {
    var self = this;
    return this.pool.choice(daten, {
      prefix: KLASSE, kind: "crossword", button: "skr-btn skr-btn--ghost",
      key: this.schluessel.selection,
      ask: function () {
        var fortschritt = Array.prototype.some.call(self.buehne.querySelectorAll("input"), function (e) { return e.value !== ""; });
        return fortschritt ? fragen(T("crosswordRestartTitle"), T("crosswordRestartPoolText"), T("crosswordRestart")) : true;
      },
      onChange: function () { self.zeigen(self.ziehen(), true); }
    });
  };

  Pool.prototype.ziehen = function () {
    var self = this, wahl = this.wahl.selection(), beste = null;
    var versuche = this.pool.available(this.alle, wahl, wort) > this.anzahl ? VERSUCHE : 1;
    for (var v = 0; v < versuche; v++) {
      var d = this.pool.draw(this.alle, wahl, this.anzahl, { key: wort });
      if (d.length < 2) { return d; }
      var w = grid.score(d.map(function (i) { return wort(self.alle[i]); }));
      if (!beste || w < beste.w) { beste = { d: d, w: w }; }
      if (!w) { break; }
    }
    return beste.d;
  };

  /* Eine gespeicherte Ziehung gilt, solange sie zum Pool und zur Auswahl passt. */
  Pool.prototype.gespeichert = function () {
    var self = this, s = this.speicher.get(this.schluessel.draw);
    var d = s && s.h === this.pruefsumme ? s.d : null;
    var wahl = this.wahl.selection(), woerter = {};
    var passt = Array.isArray(d) && d.length >= 2 &&
      d.length === Math.min(this.anzahl, this.pool.available(this.alle, wahl, wort)) &&
      d.every(function (i, k) {
        var e = typeof i === "number" ? self.alle[i] : null;
        if (!e || !self.pool.matches(e, wahl) || (k > 0 && i <= d[k - 1]) || woerter["§" + wort(e)]) { return false; }
        woerter["§" + wort(e)] = true;
        return true;
      });
    return passt ? d : null;
  };

  Pool.prototype.hinweisen = function (angesagt) {
    var da = this.pool.available(this.alle, this.wahl.selection(), wort);
    if (da < 2) { this.wahl.note(T(da ? "crosswordPoolTooFew" : "crosswordPoolEmpty")); this.wahl.open(); }
    else if (da < this.anzahl) { this.wahl.note(T("crosswordPoolFew", { available: da, count: this.anzahl })); }
    else { this.wahl.note(angesagt ? T("crosswordPoolDrawn") : ""); }
  };

  /* `neu`: eine neue Ziehung – sie beginnt leer. */
  Pool.prototype.zeigen = function (d, neu) {
    var self = this, schluessel = this.schluessel;
    this.buehne.textContent = "";
    this.hinweisen(neu);
    if (neu) { this.speicher.remove(schluessel.progress); }
    if (d.length < 2) { this.speicher.remove(schluessel.draw); return; }
    this.speicher.set(schluessel.draw, { h: this.pruefsumme, d: d });
    this.render(this.buehne, { terms: d.map(function (i) { return self.alle[i]; }) }, {
      key: schluessel.progress,
      restart: function () {
        self.zeigen(self.ziehen(), true);
        var erstes = self.buehne.querySelector("input");
        if (erstes) { erstes.focus(); }
      }
    });
  };

  function crosswordPool(wurzel, daten, pool, schluessel, render) {
    if (!daten.terms.some(function (e) { return e && typeof e === "object" && wort(e).length >= 2; })) { return; }
    var p = new Pool(wurzel, daten, pool, schluessel, render);
    var d = p.gespeichert();
    p.zeigen(d || p.ziehen(), false);
    /* Erst jetzt: Die Klassen blenden den Rückfall aus, gleich welches Markup der Bau dafür setzt
       (`--pool`) – auch ohne Rätsel, dann steht die Auswahl mit ihrem Hinweis da. */
    wurzel.classList.add(KLASSE + "--pool");
    wurzel.classList.add(KLASSE + "--ready");
  }

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return { crosswordPool: crosswordPool };
  });
})();
