/* =============================================================================
   Skriptorium – Werkzeuge der Seite
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js): „Kopieren“ an Codeblöcken, Adresse kopieren
   ([data-skr-copy]), Zurück ([data-skr-back]). Den QR-Code trägt qr-code.js.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var each = core.each, glyph = core.glyph;
  var T = core.texts({
    de: { copy: "Kopieren", copied: "Kopiert!" },
    en: { copy: "Copy", copied: "Copied!" }
  });

  /* EIN WEG ZUM ABLAGEFACH - für alle drei Kopierknöpfe.

     `navigator.clipboard` gibt es NUR im sicheren Kontext. Eine aus dem
     Dateisystem geöffnete Unterlage hat keinen, und über http von einer
     anderen Maschine aus auch nicht. Dort ist das Objekt schlicht `undefined`,
     und ein direkter Zugriff wirft
     `Cannot read properties of undefined (reading 'writeText')` - der Knopf
     tut dann gar nichts, und in der Konsole steht ein Fehler.

     GEMESSEN GENAU SO: Der Knopf an den Code-Blöcken rief die Schnittstelle
     direkt auf. Der Adressknopf hatte längst einen Rückfall - der lag aber
     IN seiner eigenen Funktion und war für den anderen nicht erreichbar. Ein
     Rückfall, den nur eine von zwei gleichartigen Stellen kennt, ist keiner.

     AUCH EINE ABLEHNUNG FAELLT ZURUECK: Die Schnittstelle kann da sein und
     trotzdem ablehnen - fehlende Berechtigung, Seite nicht im Vordergrund.

     UND WENN BEIDE WEGE FEHLSCHLAGEN, fängt der Aufrufer das ab. Sonst bliebe
     eine unbehandelte Ablehnung in der Konsole stehen - derselbe rote Eintrag,
     wegen dem dieser Rückfall überhaupt gebaut wurde, nur eine Zeile später.
     Der Knopf bleibt dann unmarkiert: Er hat nicht kopiert, und das soll er
     auch nicht behaupten. */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {
        return copyViaField(text);
      });
    }
    return copyViaField(text);
  }

  /* Der ältere Weg über ein unsichtbares Textfeld. `document.execCommand`
     gilt als veraltet, ist aber das Einzige, was ohne sicheren Kontext trägt. */
  function copyViaField(text) {
    return new Promise(function (ok, error) {
      var field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try {
        document.execCommand("copy") ? ok() : error();
      } catch (e) {
        error(e);
      } finally {
        field.remove();
      }
    });
  }

  /* --- Kopieren-Buttons an Code-Blöcken ----------------------------------- */
  function initCopyButtons(root) {
    (root && root.querySelectorAll ? root : document).querySelectorAll("pre > code").forEach(function (code) {
      var pre = code.parentElement;
      if (pre.querySelector(".skr-copy")) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "skr-btn skr-btn--primary skr-copy";
      btn.title = T.copy;
      btn.setAttribute("aria-label", T.copy);
      /* Die Lage setzt components.css (`--skr-copy-top`, `--skr-copy-right`). */
      /* Die Sprache des Blocks für eine Kopfleiste per CSS (`attr()`), etwa in einem
         Theme. */
      var language = /(?:^|\s)language-([\w+#-]+)/.exec(code.className);
      if (language && language[1] !== "plaintext") pre.setAttribute("data-skr-lang", language[1]);
      pre.appendChild(btn);
    });
  }

  /* Auch Codeblöcke, die ein Baustein erst im Browser einhängt (Ereignis
     `skr-content-added`), bekommen ihren Knopf. */
  document.addEventListener("skr-content-added", function (e) { initCopyButtons(e.target); });

  /* DER KLICK WIRD AM DOKUMENT ENTGEGENGENOMMEN, nicht am Knopf. Ein Baustein, der
     einen Codeblock erst im Browser einhängt – etwa als Klon –, bringt den Knopf
     mit, aber keinen Listener: Ein Klon erbt ihn nicht. Kopiert wird der Code des Blocks, in dem der Knopf steht. */
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest(".skr-copy");
    var code = btn && btn.parentElement && btn.parentElement.querySelector(":scope > code");
    if (!code) return;
    copyText(code.innerText).then(function () {
      btn.classList.add("is-copied");
      btn.title = T.copied;
      setTimeout(function () {
        btn.classList.remove("is-copied");
        btn.title = T.copy;
      }, 1500);
    }).catch(function () { /* beide Wege versperrt - siehe copyText */ });
  });

  /* --- Permalinks ---------------------------------------------------------
     Die kurze, gleichbleibende Adresse einer Seite. Sie steht nur in der
     Betriebsart `light` im Kopf der Seite - in `full` IST die Adresszeile
     bereits der Permalink, und ein zweiter Ort dafür wäre eine zweite
     Wahrheit.

     ABSOLUT WIRD SIE ERST HIER: Eine Site ohne `site.url` kennt beim Bauen
     ihren eigenen Ursprung nicht. Der Browser kennt ihn immer. */
  function permalinkHref() {
    var meta = document.querySelector('meta[name="skr-permalink"]');
    if (!meta || !meta.content) return null;
    try {
      return new URL(meta.content, location.href).href;
    } catch (e) {
      return null;
    }
  }

  /* ADRESSE KOPIEREN - das Kettensymbol in der Werkzeugleiste.
     Hat die Seite einen Permalink, kopiert er den; sonst die aktuelle Adresse.
     Ein Knopf, der mal da ist und mal nicht, ließe den Benutzer raten, ob er
     etwas falsch macht.

     ZUM ABLAGEFACH geht es über `copyText` - denselben Weg wie bei den
     Code-Blöcken. */
  function initAddressCopy(root) {
    each("[data-skr-copy]", root, "address-copy", function (button) {
      button.addEventListener("click", function () {
        var own = button.getAttribute("data-skr-copy");
        var text = (own && new URL(own, location.href).href) || permalinkHref() || location.href;
        copyText(text).then(function () {
          /* KURZE RUECKMELDUNG, und zwar auch für eine Vorlesehilfe: Ohne
             `aria-live` bliebe der Vorgang für sie stumm - der Knopf sähe
             aus, als hätte er nichts getan. */
          var before = button.innerHTML;
          var title = button.getAttribute("title");
          var finished = button.getAttribute("data-skr-copy-done") || "";
          button.textContent = "";
          button.appendChild(glyph("check"));
          button.setAttribute("title", finished);
          button.setAttribute("aria-label", finished);
          setTimeout(function () {
            button.innerHTML = before;
            button.setAttribute("title", title);
            button.setAttribute("aria-label", title);
          }, 1500);
        }, function () {
          /* Nichts vorgaukeln: Schlägt das Ablegen fehl, bleibt der Knopf, wie
             er war. Eine falsche Erfolgsmeldung ist schlimmer als keine. */
        });
      });
    });
  }

  /* --- Zurück-Knopf ------------------------------------------------------------
     Ein Verweis auf „die übergeordnete Seite“ wäre geraten: Wir wissen nicht, wie
     jemand hergekommen ist – über das Modul, aus der Suche, per QR-Code vom
     Beamer, aus einem Chat. Deshalb kein Link auf eine gedachte Hierarchie,
     sondern der Weg zurück, den der Browser tatsächlich kennt.

     Der Knopf bleibt versteckt, wenn es nichts gibt, wohin er führen könnte –
     etwa beim Öffnen in einem frischen Tab. `history.length` ist dafür der
     einzige Anhaltspunkt, den eine Seite hat; er zählt auch Einträge fremder
     Herkunft, taugt aber, um den Knopf bei einem leeren Verlauf wegzulassen. */
  function initBackButtons(root) {
    var hasHistory = window.history.length > 1;
    each("[data-skr-back]", root, "back", function (button) {
      if (!hasHistory) return;
      button.removeAttribute("hidden");
      button.addEventListener("click", function () { window.history.back(); });
    });
  }

  Object.assign(core, {
    permalinkHref: permalinkHref, initCopyButtons: initCopyButtons,
    initAddressCopy: initAddressCopy, initBackButtons: initBackButtons
  });
})();
