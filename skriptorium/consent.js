/* =============================================================================
   Skriptorium – Einwilligung (`skr.consent`)
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js): das Banner aus `#skr-consent`
   ([data-skr-consent-open] öffnet es wieder).
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var toSkr = core.toSkr;
  var T = core.texts({
    de: { consentTitle: "Datenschutz-Einstellungen",
          consentText: "Diese Unterlage möchte für die folgenden Zwecke Daten in Deinem Browser speichern oder senden – Erforderliches immer, alles andere nur mit Deiner Einwilligung. Die Wahl lässt sich jederzeit in der Fußzeile ändern.",
          consentPrivacy: "Datenschutz", consentAll: "Alle akzeptieren", consentRequired: "Nur erforderliche",
          consentChoose: "Auswählen", consentSave: "Auswahl speichern",
          consentKindRequired: "erforderlich", consentKindOptional: "optional" },
    en: { consentTitle: "Privacy settings",
          consentText: "This site would like to store or send data in your browser for the purposes below – what is required always, everything else only with your consent. You can change your choice at any time in the footer.",
          consentPrivacy: "Privacy", consentAll: "Accept all", consentRequired: "Only required",
          consentChoose: "Choose", consentSave: "Save choice",
          consentKindRequired: "required", consentKindOptional: "optional" }
  });

  /* --- Einwilligung (#483) -------------------------------------------------
     ZWECKE STATT COOKIES. Extensions melden in ihrer extension.yml Zwecke an –
     erforderlich oder optional –, der Bau schreibt die angemeldeten in den
     Datenblock `skr-consent` ({ key, purposes: [{ id, kind, description }] },
     die Beschreibung in der Sprache der Seite). Ein erforderlicher Zweck gilt
     immer, ein optionaler erst mit Einwilligung, ein unbekannter nie.

       skr.consent.granted(id)   → true | false
       skr.consent.purposes()    → [{ id, kind, granted }]
       skr.consent.open()        das Banner öffnen, mit der geltenden Wahl

     DIE WAHL steht über skr.storage unter `skr-consent` ({ v, key, granted, at })
     – wie alles im Speicher hinter dem Bereich der Unterlage (skr.js), damit
     Unterlagen unter derselben Adresse (lokal localhost:1313) keine Wahl teilen –
     nur, solange `key` zu den angemeldeten Zwecken passt; sonst fragt das Banner
     erneut. Ohne Speicher gilt kein optionaler Zweck. Jede gespeicherte Wahl
     meldet `skr-consentchange` (window, ohne detail) – ein Widerruf ebenso; die
     Extension liest dann `granted` und löscht, was sie nicht mehr behalten darf.

     DAS BANNER erscheint, solange keine Wahl gilt und ein optionaler Zweck
     angemeldet ist – als Bereich am Anfang des <body>, damit die Tastatur es
     zuerst erreicht, nicht modal; geöffnet über den Knopf der Fußzeile
     (`data-skr-consent-open`) steht der Fokus darin und kehrt danach zurück.
     Gestaltet in site.css (`skr-consent`). */
  var consentInfo = (function () {
    try {
      var el = document.getElementById("skr-consent");
      var v = el ? JSON.parse(el.textContent) : null;
      return v && Array.isArray(v.purposes) ? v : { key: "", purposes: [] };
    } catch (e) { return { key: "", purposes: [] }; }
  })();
  var CONSENT_KEY = "skr-consent";
  function consentStored() {
    var v = window.skr.storage.get(CONSENT_KEY);
    return v && v.key === consentInfo.key && Array.isArray(v.granted) ? v : null;
  }
  function consentPurpose(id) {
    return consentInfo.purposes.filter(function (p) { return p.id === id; })[0] || null;
  }
  var Consent = {
    granted: function (id) {
      var p = consentPurpose(id);
      if (!p) return false;
      if (p.kind === "required") return true;
      var s = consentStored();
      return !!(s && s.granted.indexOf(id) >= 0);
    },
    purposes: function () {
      return consentInfo.purposes.map(function (p) { return { id: p.id, kind: p.kind, granted: Consent.granted(p.id) }; });
    },
    open: function () { showConsent(document.activeElement, true); }
  };
  toSkr("consent", Consent);

  function consentSave(ids) {
    window.skr.storage.set(CONSENT_KEY, { v: 1, key: consentInfo.key, granted: ids, at: new Date().toISOString().slice(0, 10) });
    window.dispatchEvent(new CustomEvent("skr-consentchange"));
  }
  function optionalPurposes() {
    return consentInfo.purposes.filter(function (p) { return p.kind === "optional"; });
  }
  function showConsent(trigger, focus) {
    if (!optionalPurposes().length) return;
    var old = document.querySelector(".skr-consent");
    if (old) old.remove();
    var box = document.createElement("section");
    box.className = "skr-consent";
    box.setAttribute("aria-labelledby", "skr-consent-title");
    var h = document.createElement("h2");
    h.id = "skr-consent-title";
    h.className = "skr-consent__title";
    h.textContent = T.consentTitle;
    h.tabIndex = -1;
    box.appendChild(h);
    var p = document.createElement("p");
    p.className = "skr-consent__text";
    p.textContent = T.consentText + " ";
    var privacy = document.querySelector("link[rel=privacy-policy]");
    if (privacy) {
      var a = document.createElement("a");
      a.href = privacy.getAttribute("href");
      a.textContent = T.consentPrivacy;
      p.appendChild(a);
    }
    box.appendChild(p);
    var list = document.createElement("ul");
    list.className = "skr-consent__purposes";
    list.setAttribute("role", "list");
    consentInfo.purposes.forEach(function (x) {
      var li = document.createElement("li");
      var label = document.createElement("label");
      var input = document.createElement("input");
      input.type = "checkbox";
      input.value = x.id;
      input.checked = Consent.granted(x.id);
      input.disabled = x.kind === "required";
      var kind = document.createElement("strong");
      kind.textContent = x.kind === "required" ? T.consentKindRequired : T.consentKindOptional;
      label.appendChild(input);
      label.appendChild(document.createTextNode(" "));
      label.appendChild(kind);
      label.appendChild(document.createTextNode(" – " + x.description));
      li.appendChild(label);
      list.appendChild(li);
    });
    // Aufgeklappt, wenn das Banner auf Wunsch kommt – dann geht es um die einzelne Wahl.
    list.hidden = !focus;
    box.appendChild(list);
    var bar = document.createElement("div");
    bar.className = "skr-consent__actions";
    function close(ids) {
      consentSave(ids);
      box.remove();
      if (focus && trigger && trigger.focus && document.contains(trigger)) trigger.focus();
    }
    function button(text, cls, attr, action) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "skr-btn " + cls;
      b.textContent = text;
      b.setAttribute(attr, "");
      b.addEventListener("click", action);
      bar.appendChild(b);
      return b;
    }
    button(T.consentRequired, "skr-btn--ghost", "data-skr-consent-required", function () { close([]); });
    var choose = button(T.consentChoose, "skr-btn--ghost", "data-skr-consent-choose", function () {
      list.hidden = false;
      choose.hidden = true;
      save.hidden = false;
      var first = list.querySelector("input:not([disabled])");
      if (first) first.focus();
    });
    var save = button(T.consentSave, "skr-btn--ghost", "data-skr-consent-save", function () {
      close([].slice.call(list.querySelectorAll("input:checked:not([disabled])")).map(function (i) { return i.value; }));
    });
    choose.hidden = !list.hidden;
    save.hidden = list.hidden;
    button(T.consentAll, "skr-btn--primary", "data-skr-consent-all", function () {
      close(optionalPurposes().map(function (x) { return x.id; }));
    });
    box.appendChild(bar);
    document.body.insertBefore(box, document.body.firstChild);
    if (focus) h.focus();
  }
  function initConsent() {
    if (optionalPurposes().length && !consentStored()) showConsent(null, false);
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-skr-consent-open]");
      if (b) showConsent(b, true);
    });
  }

  core.initConsent = initConsent;
})();
