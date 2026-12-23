/* =============================================================================
   Tabelle zum Ausfüllen: Spalten und Werte – `skr.ext.didaktikon.fillTableColumns`
   -----------------------------------------------------------------------------
   Was eine Spalte ist und welcher Wert zu ihr passt (#580). OHNE DOM. Nur für fill-table.js
   und seine Teile.

     column(quelle)          die Spalte, wie das Skript sie braucht: `{title, type, …}`
     labels(daten)           die Beschriftung jeder Zeile – vom Autor oder ihre Nummer
     plain(text)             Leerraum am Rand weg, innen auf ein Leerzeichen
     isoDate(text)           ein Datum als `JJJJ-MM-TT`, sonst null
     problem(spalte, wert)   der Hinweis zu einem unpassenden Wert `{key, values}`, sonst null
     normalize(spalte, wert) ein Wert in der Form der Spalte
     checked(wert)           ob ein Haken-Feld den Wert als abgehakt liest
     same(spalte, a, b)      ob zwei Werte einer Spalte dasselbe sagen
   ============================================================================= */
(function () {
  "use strict";

  function objekt(wert) { return wert !== null && typeof wert === "object"; }

  /* Leerraum am Rand weg, innen auf ein Leerzeichen – so vergleichen sich Köpfe und
     Beschriftungen, auch wenn ein Editor die Tabelle neu ausgerichtet hat. */
  function glatt(text) { return String(text).replace(/\s+/g, " ").trim(); }

  /* Die Beschriftung jeder Zeile: die des Autors – Text oder `title` einer Zeile mit Lösung –
     oder ihre Nummer. */
  function zeilen(daten) {
    if (Array.isArray(daten.rows)) { return daten.rows.map(function (r) { return String(objekt(r) ? r.title : r); }); }
    var liste = [];
    for (var i = 1; i <= Number(daten.rows); i++) { liste.push(String(i)); }
    return liste;
  }

  /* Eine Spalte, wie das Skript sie braucht: Kopf, Art und was die Art dazu braucht. Text
     ist eine Spalte mit Textfeldern; ein Objekt nennt `title` und eine Art – `type`, oder
     `terms` bzw. `scale` mit ihren Werten. */
  var ARTEN = ["text", "number", "date", "version", "check"];

  function stufe(w) {
    var wert = String(objekt(w) ? w.value : w);
    return { value: wert, short: objekt(w) && w.short !== undefined ? String(w.short) : wert };
  }

  function spalte(quelle) {
    if (!objekt(quelle)) { return { title: String(quelle), type: "text" }; }
    var s = { title: String(quelle.title) };
    if (Array.isArray(quelle.terms)) {
      s.type = "terms";
      s.terms = quelle.terms.map(String);
    } else if (Array.isArray(quelle.scale)) {
      s.type = "scale";
      s.scale = quelle.scale.map(stufe);
      s.fill = quelle.fill === "end" || quelle.fill === "none" ? quelle.fill : "start";
    } else {
      s.type = ARTEN.indexOf(quelle.type) >= 0 ? quelle.type : "text";
      if (typeof quelle.min === "number") { s.min = quelle.min; }
      if (typeof quelle.max === "number") { s.max = quelle.max; }
    }
    return s;
  }

  var ZAHL = /^[+-]?\d+(?:[.,]\d+)?$/;
  var VERSION = /^v?\d+(?:\.\d+)*(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
  /* Was ein Haken-Feld als „nicht abgehakt“ liest, etwa aus einer eingefügten Tabelle. */
  var NEIN = /^(?:|nein|no|false|0|-|✗|✘)$/i;

  /* Ein Datum als `JJJJ-MM-TT` – aus dieser Form oder aus `T.M.JJJJ` –, sonst null. */
  function isoDatum(text) {
    var t = glatt(text), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t), j, mo, d;
    if (m) { j = +m[1]; mo = +m[2]; d = +m[3]; }
    else {
      m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t);
      if (!m) { return null; }
      j = +m[3]; mo = +m[2]; d = +m[1];
    }
    var datum = new Date(Date.UTC(j, mo - 1, d));
    if (datum.getUTCFullYear() !== j || datum.getUTCMonth() !== mo - 1 || datum.getUTCDate() !== d) { return null; }
    return j + "-" + (mo < 10 ? "0" : "") + mo + "-" + (d < 10 ? "0" : "") + d;
  }

  function zahlProblem(s, t) {
    var n = ZAHL.test(t) ? Number(t.replace(",", ".")) : NaN;
    var unten = s.min === undefined || n >= s.min, oben = s.max === undefined || n <= s.max;
    if (!isNaN(n) && unten && oben) { return null; }
    if (s.min !== undefined && s.max !== undefined) { return { key: "fillTableNumberRange", values: { min: s.min, max: s.max } }; }
    if (s.min !== undefined) { return { key: "fillTableNumberMin", values: { min: s.min } }; }
    if (s.max !== undefined) { return { key: "fillTableNumberMax", values: { max: s.max } }; }
    return { key: "fillTableNumber" };
  }

  /* Der Hinweis zu einem Wert, der nicht zur Spalte passt – als Schlüssel der Texte mit seinen
     Werten –, sonst null. Leer passt immer, und gespeichert wird auch ein unpassender Wert: Er
     geht nicht verloren, er wird nur markiert. */
  function problem(s, wert) {
    var t = glatt(wert);
    if (!t) { return null; }
    if (s.type === "number") { return zahlProblem(s, t); }
    if (s.type === "date") { return isoDatum(t) ? null : { key: "fillTableDate" }; }
    if (s.type === "version") { return VERSION.test(t) ? null : { key: "fillTableVersion" }; }
    return null;
  }

  /* Ein Wert aus einer eingefügten Tabelle in der Form der Spalte: ein Begriff oder eine
     Stufe so geschrieben wie vom Autor (auch über den Kurznamen), ein Datum als `JJJJ-MM-TT`.
     Was die Spalte nicht kennt, bleibt, wie es ist. */
  function normalisieren(s, wert) {
    var t = glatt(wert), klein = t.toLowerCase();
    if (!t) { return ""; }
    if (s.type === "terms") {
      for (var i = 0; i < s.terms.length; i++) { if (glatt(s.terms[i]).toLowerCase() === klein) { return s.terms[i]; } }
    }
    if (s.type === "scale") {
      for (var j = 0; j < s.scale.length; j++) {
        if (glatt(s.scale[j].value).toLowerCase() === klein || glatt(s.scale[j].short).toLowerCase() === klein) { return s.scale[j].value; }
      }
    }
    if (s.type === "date") { return isoDatum(t) || t; }
    return t;
  }

  function abgehakt(wert) { return !NEIN.test(glatt(wert)); }

  /* Ob zwei Werte einer Spalte dasselbe sagen – ein Haken nur, ob abgehakt. */
  function gleichWert(s, a, b) {
    if (s.type === "check") { return abgehakt(a) === abgehakt(b); }
    return glatt(a) === glatt(b);
  }

  window.skr.ext.register("didaktikon", function () {
    return {
      fillTableColumns: Object.freeze({
        column: spalte, labels: zeilen, plain: glatt, isoDate: isoDatum, problem: problem,
        normalize: normalisieren, checked: abgehakt, same: gleichWert
      })
    };
  });
})();
