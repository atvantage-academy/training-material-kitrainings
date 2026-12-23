/* =============================================================================
   Tabelle zum Ausfüllen: der Zustand – `skr.ext.didaktikon.fillTableState(optionen)`
   -----------------------------------------------------------------------------
   Die Eingaben einer Tabelle, ihre Musterlösung (#617) und der Stand im Browser. OHNE DOM:
   Was einen Wert ändert, liefert die Zellen, die sich geändert haben, als Paare `[z, s]` –
   die Steuerung lässt sie zeigen. Lädt nach fill-table-columns.js und fill-table-markdown.js.
   Nur für fill-table.js und seine Teile.

     optionen.data        die Daten des Autors `{caption, columns, rows}`
     optionen.storage     `skr.storage`
     optionen.key         der Schlüssel darin – je Seite und Tabelle

     labelled             ob die Zeilen beschriftet sind; dann trägt die erste Spalte sie
     titles               die Köpfe aller Spalten
     columns              die Spalten zum Ausfüllen (`fillTableColumns.column`)
     labels               die Beschriftung jeder Zeile
     head                 der Kopf in der Seite und im Markdown – nummeriert mit leerer Ecke
     cells                die Eingaben `{"«z»-«s»": wert}`, so gespeichert unter `cells`
   ============================================================================= */
(function () {
  "use strict";

  var didaktikon = window.skr.ext.didaktikon;
  var spalten = didaktikon.fillTableColumns;
  var md = didaktikon.fillTableMarkdown;

  function objekt(wert) { return wert !== null && typeof wert === "object"; }

  function State(optionen) {
    var daten = optionen.data;
    var alle = daten.columns.map(spalten.column);
    this.storage = optionen.storage;
    this.key = optionen.key;
    this.labelled = Array.isArray(daten.rows);
    this.titles = alle.map(function (s) { return s.title; });
    this.columns = this.labelled ? alle.slice(1) : alle;
    this.labels = spalten.labels(daten);
    this.head = this.labelled ? this.titles : [""].concat(this.titles);
    this.cells = (this.storage.get(this.key) || {}).cells || {};
    /* Die Musterlösung je Zeile, nur im Bau für Trainer:innen in den Daten. */
    this.solutions = this.labelled
      ? daten.rows.map(function (r) { return objekt(r) && Array.isArray(r.solution) ? r.solution : null; })
      : [];
  }

  State.prototype.value = function (z, s) { return this.cells[z + "-" + s] || ""; };

  /* Trägt einen Wert ein, ohne zu speichern; leer entfernt ihn. */
  State.prototype.put = function (z, s, neu) {
    if (neu) { this.cells[z + "-" + s] = neu; } else { delete this.cells[z + "-" + s]; }
  };

  State.prototype.filled = function () { return Object.keys(this.cells).length > 0; };

  State.prototype.save = function () {
    if (this.filled()) { this.storage.set(this.key, { cells: this.cells }); }
    else { this.storage.remove(this.key); }
  };

  State.prototype.clear = function () {
    this.cells = {};
    this.storage.remove(this.key);
  };

  /* Setzt einen Wert, ohne zu speichern. Ein Begriff steht höchstens in einer Zeile: Woanders
     eingesetzt, wandert er. */
  State.prototype.set = function (z, s, neu) {
    var self = this, geaendert = [];
    if (neu && this.columns[s].type === "terms") {
      this.labels.forEach(function (_, andere) {
        if (andere !== z && self.value(andere, s) === neu) {
          self.put(andere, s, "");
          geaendert.push([andere, s]);
        }
      });
    }
    this.put(z, s, neu);
    geaendert.push([z, s]);
    return geaendert;
  };

  /* Setzt einen Begriff in eine Zeile und speichert. Kommt er aus einer anderen Zeile (`von`)
     und stand hier schon einer, tauschen beide den Platz. */
  State.prototype.place = function (z, s, begriff, von) {
    var alt = this.value(z, s);
    var geaendert = this.set(z, s, begriff);
    if (von !== null && von !== z && alt && alt !== begriff) { geaendert = geaendert.concat(this.set(von, s, alt)); }
    this.save();
    return geaendert;
  };

  State.prototype.markdown = function () {
    var self = this;
    return md.write(this.head, this.labels.map(function (zeile, z) {
      return [zeile].concat(self.columns.map(function (_, s) { return self.value(z, s); }));
    }));
  };

  /* Füllt die Tabelle aus einer Markdown-Tabelle mit demselben Kopf und speichert; `count` ist
     die Zahl der übernommenen Zeilen – 0, wenn die Tabelle nicht passt. */
  State.prototype.paste = function (text) {
    var self = this, tabelle = md.read(text), geaendert = [], treffer = 0;
    if (!tabelle || !md.sameHead(tabelle.kopf, this.head)) { return { count: 0, changed: geaendert }; }
    var glatt = this.labels.map(spalten.plain);
    tabelle.reihen.forEach(function (reihe) {
      var z = glatt.indexOf(spalten.plain(reihe[0] || ""));
      if (z < 0) { return; }
      treffer++;
      self.columns.forEach(function (sp, s) { geaendert = geaendert.concat(self.set(z, s, spalten.normalize(sp, reihe[s + 1] || ""))); });
    });
    if (treffer) { this.save(); }
    return { count: treffer, changed: geaendert };
  };

  State.prototype.solvable = function () { return this.solutions.some(Boolean); };

  /* Die Musterlösung einer Zelle in der Form der Spalte – oder `undefined`, wo sie nichts
     sagt: ein fehlender Wert oder `""`. Ein Haken mit `false` sagt etwas – nicht abgehakt. */
  State.prototype.solution = function (z, s) {
    var reihe = this.solutions[z];
    if (!reihe || reihe[s] === undefined || reihe[s] === null) { return undefined; }
    var v = reihe[s];
    if (typeof v === "string" && !spalten.plain(v)) { return undefined; }
    return spalten.normalize(this.columns[s], v === true ? "✓" : v === false ? "" : String(v));
  };

  /* Wie viele eigene Eingaben das Auflösen überschriebe: abweichend von der Lösung, oder ein
     Begriff, den die Lösung einer anderen Zeile gibt und der deshalb dorthin wandert. */
  State.prototype.deviations = function () {
    var self = this, abweichend = 0;
    this.labels.forEach(function (_, z) {
      self.columns.forEach(function (sp, s) {
        var v = self.solution(z, s), eigen = self.value(z, s);
        if (!eigen) { return; }
        if (v !== undefined && !spalten.same(sp, eigen, v)) { abweichend++; }
        if (v === undefined && sp.type === "terms" && self.labels.some(function (_, y) { return y !== z && self.solution(y, s) === eigen; })) { abweichend++; }
      });
    });
    return abweichend;
  };

  /* Trägt die Lösung ein, wo sie etwas sagt, und speichert. */
  State.prototype.solve = function () {
    var self = this, geaendert = [];
    this.labels.forEach(function (_, z) {
      self.columns.forEach(function (_, s) {
        var v = self.solution(z, s);
        if (v !== undefined) { geaendert = geaendert.concat(self.set(z, s, v)); }
      });
    });
    this.save();
    return geaendert;
  };

  window.skr.ext.register("didaktikon", function () {
    return { fillTableState: function (optionen) { return new State(optionen); } };
  });
})();
