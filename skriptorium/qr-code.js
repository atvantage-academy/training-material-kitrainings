/* =============================================================================
   Skriptorium – QR-Code der Seitenadresse
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach tools.js: QR-Code ([data-skr-qr]) auf die Adresse
   der Seite, als Knopf in der Werkzeugleiste und im Popup.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  /* Eigene Adresse merken, SOLANGE das Skript läuft: `document.currentScript` ist
     nur während der Ausführung gesetzt (bei `defer` also genau hier, nicht mehr in
     späteren Callbacks). Der QR-Code lädt seine Bibliothek relativ dazu nach – so
     braucht das Skript keinen fest verdrahteten Pfad. Inline eingebunden (kein `src`) bleibt der Wert leer; dann fällt der
     Nachladepfad auf die Dokument-Basis zurück. */
  var scriptUrl = (document.currentScript && document.currentScript.src) || "";

  var each = core.each, glyph = core.glyph, permalinkHref = core.permalinkHref;
  var T = core.texts({
    de: { close: "Schließen" },
    en: { close: "Close" }
  });

  /* --- QR-Code der Seiten-URL ---------------------------------------------
     Neben dem Drucken- bzw. Kopieren-Button steht ein QR-Code auf die Adresse
     der aktuellen Seite: „Diese Seite auf Deinem Smartphone öffnen“ – vom
     Beamer oder vom gedruckten Blatt in die eigene Hand, ohne Abtippen.

     Warum clientseitig: Die Adresse kennt erst der Browser. Die gebaute Site
     kennt ihre eigene nicht (dieselbe Unterlage läuft auf jedem Server, unter
     jedem Pfad, in der Vorschau), und das Fragment (#/3 der Präsentation)
     ändert sich sogar ohne Seitenwechsel.

     Das Layout stellt nur einen leeren, [hidden] gesetzten Platzhalter
     `<button class="skr-qr" data-skr-qr>` bereit. Der Code
     selbst wird hier gebaut und per DOM eingehängt, sobald die Bibliothek
     geladen und die Matrix berechnet ist. Ohne JavaScript (oder wenn das
     Nachladen scheitert) bleibt der Platzhalter verborgen – die Werkzeugzeile
     sieht dann aus wie zuvor.

     Die Matrix kommt aus der mitgelieferten Bibliothek `qrcode/` (MIT, siehe
     dortige README); das SVG baut das Theme selbst. */
  var QR_SVG_NS = "http://www.w3.org/2000/svg";
  /* Ruhezone in Modulen. ISO/IEC 18004 fordert 4 – ohne sie finden Scanner die
     Begrenzung des Codes nicht. */
  var QR_QUIET = 4;

  function buildQrSvg(factory, text) {
    /* 0 = kleinste Version, die die Nutzlast trägt; „M“ = 15 % Redundanz (guter
       Kompromiss: verzeiht Bildschirm-Spiegelungen und Druckraster, ohne die
       Module unnötig klein werden zu lassen). */
    var qr = factory(0, "M");
    qr.addData(text);
    qr.make();

    var count = qr.getModuleCount();
    var size = count + 2 * QR_QUIET;

    /* EIN Pfad für alle dunklen Module, zeilenweise zu waagerechten Läufen
       zusammengefasst. Ein Rechteck je Modul wäre ein Vielfaches an Knoten. */
    var d = "";
    for (var row = 0; row < count; row++) {
      var col = 0;
      while (col < count) {
        if (!qr.isDark(row, col)) { col++; continue; }
        var start = col;
        while (col < count && qr.isDark(row, col)) col++;
        var len = col - start;
        d += "M" + (start + QR_QUIET) + " " + (row + QR_QUIET) +
             "h" + len + "v1h-" + len + "z";
      }
    }

    var svg = document.createElementNS(QR_SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + size + " " + size);
    /* Modulkanten scharf halten – weichgezeichnete Ränder kosten Lesbarkeit. */
    svg.setAttribute("shape-rendering", "crispEdges");
    /* Für Screenreader wertlos; die Beschriftung trägt der Button. */
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    /* Fläche und Module bleiben OHNE fill-Attribut: Die Farben setzt
       components.css aus den Token (--skr-white/--skr-ink). Sie
       folgen bewusst NICHT dem Farbschema – ein invertierter QR-Code (hell auf
       dunkel) wird von vielen Scannern nicht gelesen. Die Fläche deckt auch die
       Ruhezone ab. */
    var bg = document.createElementNS(QR_SVG_NS, "rect");
    bg.setAttribute("width", String(size));
    bg.setAttribute("height", String(size));
    svg.appendChild(bg);

    var path = document.createElementNS(QR_SVG_NS, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);

    return svg;
  }

  /* DAS POPUP DES QR-CODES. Der Knopf ist nur das Zeichen; scannbar wird der Code in
     einem modalen `<dialog>` mittig auf der Seite, darunter die Adresse, die er trägt.
     Gebaut beim ersten Öffnen, danach wiederverwendet. `<dialog>` bringt mit, was ein
     Popup braucht: Fokus hinein, Escape schließt, der Rest der Seite ist inert.
     Gesetzt von `initPageQr`, gelesen auch von der Client-API. */
  var QrPopup = { open: null, close: null };

  /* Die Bibliothek lädt einmal; danach bekommt jeder Platzhalter – auch einer in
     ausgetauschtem Inhalt (`root`) – seinen Code und seinen Klick. */
  var qrLoaded = null;
  function initPageQr(root) {
    if (!document.querySelector("[data-skr-qr]")) return;
    /* Nur echte Web-Adressen. Ein QR-Code auf `file:///…` (lokal geöffnete
       Datei) oder `about:` führt auf dem Smartphone ins Leere; dort bleibt der
       Platzhalter besser verborgen als ein Code, der nicht funktioniert. */
    if (location.protocol !== "http:" && location.protocol !== "https:") return;

    var libUrl;
    try {
      libUrl = new URL("qrcode/qrcode.mjs", scriptUrl || document.baseURI).href;
    } catch (e) { return; }

    if (!qrLoaded) qrLoaded = import(libUrl).then(function (mod) {
      var factory = mod.default;
      /* Zuletzt kodierte Adresse – schützt davor, bei jedem Ereignis dieselbe
         Matrix neu zu rechnen. */
      var shown = null;

      var dialog = null, trigger = null;

      function buildDialog(title) {
        dialog = document.createElement("dialog");
        dialog.className = "skr-qr-dialog";
        dialog.setAttribute("data-skr-qr-dialog", "");
        dialog.setAttribute("aria-labelledby", "skr-qr-dialog-title");
        var head = document.createElement("div");
        head.className = "skr-qr-dialog__head";
        var h = document.createElement("h2");
        h.className = "skr-qr-dialog__title";
        h.id = "skr-qr-dialog-title";
        h.textContent = title;
        var closed = document.createElement("button");
        closed.type = "button";
        closed.className = "skr-tool skr-qr-dialog__close";
        closed.setAttribute("aria-label", T.close);
        closed.title = T.close;
        closed.appendChild(glyph("close"));
        closed.addEventListener("click", function () { dialog.close(); });
        head.appendChild(h);
        head.appendChild(closed);
        var code = document.createElement("div");
        code.className = "skr-qr-dialog__code";
        var url = document.createElement("p");
        url.className = "skr-qr-dialog__url";
        dialog.appendChild(head);
        dialog.appendChild(code);
        dialog.appendChild(url);
        /* Klick DANEBEN schließt: Ein Klick auf die Abdunkelung landet beim
           `<dialog>` selbst, außerhalb seines Rechtecks. */
        dialog.addEventListener("click", function (e) {
          if (e.target !== dialog) return;
          var r = dialog.getBoundingClientRect();
          var inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
          if (!inside) dialog.close();
        });
        /* Fokus zurück auf den Knopf, der es geöffnet hat. */
        dialog.addEventListener("close", function () {
          if (trigger && document.contains(trigger)) trigger.focus();
        });
        document.body.appendChild(dialog);
      }

      function fillDialog() {
        if (!dialog) return;
        dialog.querySelector(".skr-qr-dialog__code").replaceChildren(buildQrSvg(factory, shown));
        dialog.querySelector(".skr-qr-dialog__url").textContent = shown;
      }

      function open(host) {
        host = host || document.querySelector("[data-skr-qr]");
        if (!host || host.hidden) return false;
        if (!dialog) buildDialog(host.getAttribute("aria-label") || "");
        fillDialog();
        trigger = host;
        if (!dialog.open) dialog.showModal();
        return true;
      }
      QrPopup.open = open;
      QrPopup.close = function () {
        if (dialog && dialog.open) dialog.close();
        return true;
      };

      function render() {
        /* DER QR-CODE ZEIGT DIE ADRESSE, DIE BLEIBT. Hat die Seite einen
           Permalink, gehört er auf den Code - er ist der Grund, warum es ihn
           gibt: Ein Code auf Papier überlebt jede Umbenennung. Das Fragment
           kommt mit, weil die Präsentation ihre Folie darin führt. */
        var short = permalinkHref();
        var address = short ? short.replace(/#.*$/, "") + location.hash : location.href;
        if (address === shown) return;
        shown = address;
        document.querySelectorAll("[data-skr-qr]").forEach(fill);
        fillDialog();
      }
      function fill(host) {
        var box = document.createElement("span");
        box.className = "skr-qr__box";
        box.appendChild(buildQrSvg(factory, shown));
        host.replaceChildren(box);
        host.hidden = false;
      }

      render();

      /* Die Adresse kann sich ohne Seitenwechsel ändern: Die Präsentation führt
         die aktuelle Folie im Fragment (#/3). Ohne Neuberechnung zeigte der Code
         auf eine Folie, die längst weitergeblättert ist.

         Zwei Ereignisse, weil eines nicht genügt: `hashchange` deckt Sprungmarken
         und Vor/Zurück ab; `skr.state` setzt das Fragment aber per
         `history.replaceState`, und das löst kein `hashchange` aus – dafür sendet
         es `skr-urlchange`. */
      window.addEventListener("hashchange", render);
      window.addEventListener("skr-urlchange", render);

      /* Ein Klick öffnet das Popup – auf jedem Gerät gleich. Ein neuer Platzhalter zeigt
         den Code der Adresse, die schon gilt. */
      return function (scope) {
        each("[data-skr-qr]", scope, "qr", function (host) {
          if (!host.querySelector(".skr-qr__box")) fill(host);
          host.setAttribute("aria-haspopup", "dialog");
          host.addEventListener("click", function () { open(host); });
        });
      };
    });
    qrLoaded.then(function (setUp) { setUp(root); }, function () {
      /* Bibliothek nicht ladbar → Platzhalter bleibt [hidden]. */
    });
  }

  Object.assign(core, { QrPopup: QrPopup, initPageQr: initPageQr });
})();
