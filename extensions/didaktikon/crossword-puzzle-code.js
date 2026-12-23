/* =============================================================================
   Kreuzworträtsel zum Selbstbauen: der Code – `skr.ext.didaktikon.crosswordPuzzleCode`
   -----------------------------------------------------------------------------
   Die Begriffe des Layouts `crossword-puzzle` als Daten und als Code zum Teilen. OHNE DOM.
   Lädt nach crossword-editor.js, dessen Prüfung `usable` entscheidet, was ins Rätsel kommt.
   Nur für crossword-puzzle.js.

   DER CODE ist base64-kodiertes JSON (UTF-8) – `{solution, questions: [{clue, answer}]}`, dasselbe
   Format wie der Kreuzworträtsel-Generator der Academy. Im Chat geteilt, verrät er die Antworten
   nicht auf den ersten Blick. Gelesen werden auch Codes mit `terms: [{term, clue}]` und reines
   JSON, geprüft auf Form und Größe.

     text(wert)        ein Text, gekürzt auf MAX_TEXT Zeichen; alles andere wird ""
     rows(liste)       die Zeilen `{term, clue}` aus einer Liste, höchstens MAX_TERMS
     usable(zeilen)    `{ terms, problems }` – die Prüfung des Editors der Begriffe
     encode(daten)     der Code zu `{terms, solution}`, oder null mit weniger als zwei Begriffen
     parse(text)       `{terms, solution}` aus einem Code, oder null
   ============================================================================= */
(function () {
  "use strict";

  var MAX_TERMS = 100, MAX_TEXT = 300, MAX_CODE = 200000;
  var editor = window.skr.ext.didaktikon.crosswordEditor;

  function text(v) { return typeof v === "string" ? v.slice(0, MAX_TEXT) : ""; }

  function rows(list) {
    return (Array.isArray(list) ? list : []).slice(0, MAX_TERMS)
      .filter(function (t) { return t && typeof t === "object"; })
      .map(function (t) { return { term: text(t.term), clue: text(t.clue) }; });
  }

  function usable(list) { return editor.usable(list); }

  /* --- base64 über UTF-8 -------------------------------------------------------------- */
  function toBase64(value) {
    var bytes = new TextEncoder().encode(value), bin = "";
    for (var i = 0; i < bytes.length; i++) { bin += String.fromCharCode(bytes[i]); }
    return window.btoa(bin);
  }
  function fromBase64(code) {
    var bin = window.atob(code), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }

  function encode(data) {
    var u = usable(data.terms);
    if (u.terms.length < 2) { return null; }
    var out = { solution: data.solution.trim() || undefined, questions: u.terms.map(function (t) { return { clue: t.clue, answer: t.term }; }) };
    return toBase64(JSON.stringify(out));
  }

  /* Das JSON hinter einem Code – base64 oder schon JSON. */
  function json(value) {
    var raw = String(value || "").trim();
    if (!raw || raw.length > MAX_CODE) { return null; }
    var source = raw;
    if (raw.charAt(0) !== "{") {
      try { source = fromBase64(raw.replace(/\s+/g, "")); } catch (e) { return null; }
    }
    try { return JSON.parse(source); } catch (e) { return null; }
  }

  /* Die Begriffe des Codes: `questions` als {clue, answer} oder `terms` als {term, clue}. */
  function terms(data) {
    if (Array.isArray(data.questions)) {
      if (!data.questions.every(function (q) { return q && typeof q.answer === "string" && typeof q.clue === "string"; })) { return null; }
      return data.questions.map(function (q) { return { term: q.answer, clue: q.clue }; });
    }
    if (Array.isArray(data.terms)) {
      if (!data.terms.every(function (t) { return t && typeof t.term === "string" && typeof t.clue === "string"; })) { return null; }
      return data.terms;
    }
    return null;
  }

  function parse(value) {
    var data = json(value);
    if (!data || typeof data !== "object") { return null; }
    var list = terms(data);
    if (!list || list.length > MAX_TERMS) { return null; }
    var result = rows(list);
    if (usable(result).terms.length < 2) { return null; }
    return { terms: result, solution: text(data.solution) };
  }

  window.skr.ext.register("didaktikon", function () {
    return { crosswordPuzzleCode: Object.freeze({ MAX_TEXT: MAX_TEXT, text: text, rows: rows, usable: usable, encode: encode, parse: parse }) };
  });
})();
