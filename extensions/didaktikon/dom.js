/* =============================================================================
   Hilfen am DOM für die Bausteine – `skr.ext.didaktikon.dom`
   -----------------------------------------------------------------------------
   Was mehrere Bausteine brauchen, um ihre Bedienung zu bauen und Inhalte der Autorin
   hineinzusetzen; ein Baustein lädt diese Datei vor seinen eigenen Skripten (extension.yml).
   Nur für die Skripte dieser Erweiterung, keine Schnittstelle für Seiten.

     dom.element(tag, klasse, text) ein Element, wahlweise mit Klassen und Text
     dom.button(klasse, text)     eine Schaltfläche (`type="button"`)
     dom.nodes(html)              HTML als Liste von Knoten, unverändert
     dom.trimmed(html)            ebenso, ohne Leerraum am Rand
     dom.inline(html)             ohne Leerraum am Rand; ein einziger Absatz zählt ohne sein `<p>`
     dom.insert(ziel, knoten)     Knoten in ein Ziel klonen; liefert das Ziel
     dom.added(wurzel)            neuen Inhalt melden und seine Codeblöcke hervorheben
     dom.confirm(titel, text, ja) eine Sicherheitsabfrage; Promise mit true für ja

   ZWEIMAL GELADEN, EINMAL ANGEMELDET – wie payload.js.
   ============================================================================= */
(function () {
  "use strict";
  var ext = window.skr && window.skr.ext;
  if (!ext || (ext.didaktikon && "dom" in ext.didaktikon)) { return; }

  function liste(v) { return Array.prototype.slice.call(v); }

  function element(tag, klasse, text) {
    var e = document.createElement(tag);
    if (klasse) { e.className = klasse; }
    if (text !== undefined) { e.textContent = String(text); }
    return e;
  }

  function button(klasse, text) {
    var e = element("button", klasse, text);
    e.type = "button";
    return e;
  }

  /* Ein Text steht im Markup mit Zeilenumbrüchen drumherum; in einer Schaltfläche oder einer
     Rückmeldung zählt nur der Inhalt. Leerraum am Rand fällt weg. */
  function rand(knoten) {
    var k = knoten.slice();
    while (k.length && k[0].nodeType === 3 && !k[0].nodeValue.trim()) { k.shift(); }
    while (k.length && k[k.length - 1].nodeType === 3 && !k[k.length - 1].nodeValue.trim()) { k.pop(); }
    if (!k.length) { return k; }
    if (k[0].nodeType === 3) { k[0] = document.createTextNode(k[0].nodeValue.replace(/^\s+/, "")); }
    var z = k.length - 1;
    if (k[z].nodeType === 3) { k[z] = document.createTextNode(k[z].nodeValue.replace(/\s+$/, "")); }
    return k;
  }

  function nodes(html) {
    var t = document.createElement("template");
    t.innerHTML = typeof html === "string" ? html : "";
    return liste(t.content.childNodes);
  }

  function trimmed(html) { return rand(nodes(html)); }

  function inline(html) {
    var k = trimmed(html);
    return k.length === 1 && k[0].nodeType === 1 && k[0].tagName === "P" ? rand(liste(k[0].childNodes)) : k;
  }

  /* Unverändert geklont, auch ein Zitat, das der Autor geschrieben hat. */
  function insert(ziel, knoten) {
    knoten.forEach(function (n) { ziel.appendChild(n.cloneNode(true)); });
    return ziel;
  }

  /* Was erst nach dem Klonen hervorgehoben werden kann, färbt die Hervorhebung nach.
     Und der Teilbaum wird gemeldet: Ein Codeblock, der darin waagrecht überläuft,
     muss per Tastatur erreichbar werden – das regelt client.js an einer Stelle. */
  function added(wurzel) {
    if (window.skr.highlight) { window.skr.highlight.apply(wurzel); }
    wurzel.dispatchEvent(new CustomEvent("skr-content-added", { bubbles: true }));
  }

  /* Eine Sicherheitsabfrage mit dem Dialog des Skriptoriums (modal; Escape, „Abbrechen“ und ein
     Klick daneben brechen ab), ohne ihn mit `window.confirm` aus Titel und Text; ohne beides gilt
     sie als bejaht. `ja` beschriftet die bestätigende Wahl. Liefert ein Promise: true für ja,
     sonst false. */
  function confirm(titel, text, ja) {
    var dialog = window.skr.dialog;
    if (dialog && typeof dialog.choose === "function") {
      return dialog.choose({ title: titel, text: text, choices: [{ label: ja, value: true, primary: true }] })
        .then(function (wahl) { return wahl === true; });
    }
    return Promise.resolve(typeof window.confirm === "function" ? window.confirm(titel + "\n\n" + text) === true : true);
  }

  ext.register("didaktikon", function () {
    return { dom: Object.freeze({ element: element, button: button, nodes: nodes, trimmed: trimmed, inline: inline, insert: insert, added: added, confirm: confirm }) };
  });
})();
