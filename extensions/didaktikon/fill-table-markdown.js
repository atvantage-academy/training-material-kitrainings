/* =============================================================================
   Tabelle zum Ausfüllen: Markdown – `skr.ext.didaktikon.fillTableMarkdown`
   -----------------------------------------------------------------------------
   Schreiben und Lesen einer Markdown-Tabelle (#573): zum Kopieren und beim Einfügen. OHNE DOM.
   Lädt nach fill-table-columns.js. Nur für fill-table.js und seine Teile.

     write(kopf, reihen)   die Tabelle als Text, Zellen maskiert
     read(text)            Kopf und Zeilen der ersten Tabelle im Text `{kopf, reihen}`, sonst null
     sameHead(a, b)        ob zwei Köpfe dieselben Spalten nennen
   ============================================================================= */
(function () {
  "use strict";

  var glatt = window.skr.ext.didaktikon.fillTableColumns.plain;

  /* Eine Zelle: `\` und `|` maskiert, Zeilenumbrüche als Leerzeichen. */
  function maskieren(text) {
    return String(text).replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\s*[\r\n]+\s*/g, " ").trim();
  }

  function markdownZeile(zellen) { return "| " + zellen.map(maskieren).join(" | ") + " |"; }

  function markdown(kopf, reihen) {
    var text = [markdownZeile(kopf), "| " + kopf.map(function () { return "---"; }).join(" | ") + " |"];
    reihen.forEach(function (r) { text.push(markdownZeile(r)); });
    return text.join("\n") + "\n";
  }

  /* Die Zellen einer Zeile `| a | b |`, geteilt an jedem nicht maskierten `|` – oder null. */
  function zellenAus(zeile) {
    var text = zeile.trim();
    if (text.charAt(0) !== "|") { return null; }
    var zellen = [], aktuell = "";
    for (var i = 1; i < text.length; i++) {
      var c = text.charAt(i);
      if (c === "\\" && i + 1 < text.length) { aktuell += text.charAt(++i); continue; }
      if (c === "|") { zellen.push(aktuell.trim()); aktuell = ""; continue; }
      aktuell += c;
    }
    if (aktuell.trim()) { zellen.push(aktuell.trim()); }
    return zellen;
  }

  function trennzeile(kopf, zeile) {
    var trenner = zellenAus(zeile);
    return !!kopf && !!trenner && trenner.length === kopf.length &&
      trenner.every(function (z) { return /^:?-+:?$/.test(z); });
  }

  /* Kopf und Zeilen der ersten Markdown-Tabelle im Text, ohne die Trennzeile – oder null.
     Text davor und danach (etwa eine Zeile aus dem Chat) stört nicht. */
  function markdownTabelle(text) {
    var linien = String(text || "").split(/\r?\n/);
    for (var i = 0; i + 1 < linien.length; i++) {
      var kopf = zellenAus(linien[i]);
      if (!trennzeile(kopf, linien[i + 1])) { continue; }
      var reihen = [];
      for (var j = i + 2; j < linien.length; j++) {
        var zellen = zellenAus(linien[j]);
        if (!zellen) { break; }
        reihen.push(zellen);
      }
      return { kopf: kopf, reihen: reihen };
    }
    return null;
  }

  function gleich(a, b) {
    return a.length === b.length && a.every(function (x, i) { return glatt(x) === glatt(b[i]); });
  }

  window.skr.ext.register("didaktikon", function () {
    return { fillTableMarkdown: Object.freeze({ write: markdown, read: markdownTabelle, sameHead: gleich }) };
  });
})();
