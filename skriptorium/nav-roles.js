/* =============================================================================
   Skriptorium – Rollen der Navigation
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach navigation.js: Umschalter der Rollen
   ([data-skr-roles]) und ihre Beschriftung, in der Mitte gekürzt.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  /* --- Beschriftung der Rollen: in der Mitte gekürzt --------------------------
     Ein Segment des Umschalters hat eine Höchstbreite und schrumpft, wenn es eng wird
     (components.css). Lange Titel – etwa „Gast – Rolle“ eines zusammengesetzten Gasts –
     beginnen oft gleich; am Ende gekürzt sähen alle Segmente gleich aus. Deshalb kürzt
     das Skript IN DER MITTE: Anfang und Ende bleiben sichtbar, dazwischen steht „…“.
     Der volle Titel bleibt der zugängliche Name (`aria-label`) und steht im Tooltip –
     vor der Beschreibung der Rolle, die sonst allein dort steht. Ohne Skript kürzt das
     CSS am Ende.

     Gemessen wird in zwei Schritten: erst alle Segmente mit vollem Titel, damit jedes
     seine verfügbare Breite zeigt (sie hängt von den Nachbarn ab), dann je Segment die
     längste Kürzung, die hineinpasst – per Halbierung über die Zahl der Zeichen.

     ZU ENG FÜR SEGMENTE: Bleiben in einem Segment weniger Zeichen als
     `--skr-header-role-min-chars` (Token, ohne Angabe 10), oder läuft der Umschalter
     über, steht statt seiner die Auswahlliste (`skr-header--role-select`); ihre
     Einträge sind auf dieselbe Weise gekürzt. */
  function roleMinChars(header) {
    var n = parseInt(getComputedStyle(header).getPropertyValue("--skr-header-role-min-chars"), 10);
    return n > 0 ? n : 10;
  }

  function middleCut(label, n) {
    var head = Math.ceil(n / 2);
    return label.slice(0, head).replace(/\s+$/, "") + "…" + label.slice(label.length - (n - head)).replace(/^\s+/, "");
  }

  /* Längste Kürzung, die `fits` erfüllt; ohne Kürzung passend: der volle Titel. */
  function fitLabel(label, fits) {
    if (fits(label)) return { text: label, chars: label.length, cut: false };
    var lo = 1, hi = label.length - 1, best = { text: middleCut(label, 1), chars: 1, cut: true };
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var text = middleCut(label, mid);
      if (fits(text)) { best = { text: text, chars: mid, cut: true }; lo = mid + 1; }
      else hi = mid - 1;
    }
    return best;
  }

  function fitRoleSegments(buttons) {
    var fewest = Infinity;
    buttons.forEach(function (k) {
      if (!k.hasAttribute("data-skr-role-label")) {
        k.setAttribute("data-skr-role-label", k.textContent.trim());
        k.setAttribute("data-skr-role-description", k.getAttribute("title") || "");
      }
      k.textContent = k.getAttribute("data-skr-role-label");
    });
    var rooms = Array.prototype.map.call(buttons, function (k) { return k.clientWidth; });
    buttons.forEach(function (k, i) {
      var label = k.getAttribute("data-skr-role-label");
      var description = k.getAttribute("data-skr-role-description");
      var fit = fitLabel(label, function (text) { k.textContent = text; return k.scrollWidth <= rooms[i] + 1; });
      k.textContent = fit.text;
      if (fit.cut) { k.setAttribute("aria-label", label); fewest = Math.min(fewest, fit.chars); }
      else k.removeAttribute("aria-label");
      var title = fit.cut ? label + (description ? " – " + description : "") : description;
      if (title) k.setAttribute("title", title); else k.removeAttribute("title");
    });
    return fewest;
  }

  /* Die Auswahlliste zeigt den Titel der gewählten Option; gekürzt wird über
     `option.label`, gemessen mit der Schrift der Liste auf einer Leinwand. */
  function fitRoleSelect(select) {
    var style = getComputedStyle(select);
    var room = select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    var ctx = document.createElement("canvas").getContext("2d");
    ctx.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    Array.prototype.forEach.call(select.options, function (o) {
      if (!o.hasAttribute("data-skr-role-label")) o.setAttribute("data-skr-role-label", o.textContent.trim());
      var label = o.getAttribute("data-skr-role-label");
      var fit = fitLabel(label, function (text) { return ctx.measureText(text).width <= room; });
      if (fit.cut) o.label = fit.text; else o.removeAttribute("label");
    });
    var chosen = select.options[select.selectedIndex];
    if (chosen) {
      var label = chosen.getAttribute("data-skr-role-label");
      var description = chosen.getAttribute("title");
      select.title = label + (description ? " – " + description : "");
    }
  }

  function fitRoleLabels() {
    var header = document.querySelector("[data-skr-header]");
    var group = document.querySelector("[data-skr-roles]");
    if (!header || !group) return;
    var buttons = group.querySelectorAll("[data-skr-role-choice]");
    var select = header.querySelector("[data-skr-role-select]");
    header.classList.remove("skr-header--role-select");
    var fewest = fitRoleSegments(buttons);
    var overflow = group.scrollWidth > group.clientWidth + 1;
    if (select && (fewest < roleMinChars(header) || overflow)) {
      header.classList.add("skr-header--role-select");
      fitRoleSelect(select);
    }
  }

  /* --- Rollen der Navigation (`nav.roles`) -----------------------------------
     Die Rolle steht an <html data-skr-role> (gesetzt im Kopf, vor dem ersten
     Malen); das CSS dort blendet die Einträge der übrigen Rollen aus. Der
     Umschalter setzt sie neu, merkt sie sich je Site und misst die Leiste neu. */
  function initRoles() {
    var group = document.querySelector("[data-skr-roles]");
    if (!group) return;
    var buttons = group.querySelectorAll("[data-skr-role-choice]");
    /* Je Site gemerkt – unter dem Pfad ihrer Wurzel: Mehrere Unterlagen unter einer
       Domain wählen getrennt. Derselbe Schlüssel wie im Kopf der Seite (head.html). */
    var key = "skr-role:" + new URL(window.skr._root()).pathname;
    var select = document.querySelector("[data-skr-role-select]");
    function show(role) {
      buttons.forEach(function (k) {
        k.setAttribute("aria-checked", k.getAttribute("data-skr-role-choice") === role ? "true" : "false");
      });
      if (select) select.value = role;
    }
    function choose(role) {
      document.documentElement.setAttribute("data-skr-role", role);
      window.skr.storage.set(key, role);
      show(role);
      window.dispatchEvent(new Event("resize"));
    }
    show(document.documentElement.getAttribute("data-skr-role"));
    fitRoleLabels();
    if (select) select.addEventListener("change", function () { choose(select.value); });
    buttons.forEach(function (k, i) {
      k.addEventListener("click", function () {
        choose(k.getAttribute("data-skr-role-choice"));
      });
      /* Pfeiltasten wie in jeder Gruppe von Optionsfeldern. */
      k.addEventListener("keydown", function (e) {
        var next = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
        if (!next) return;
        e.preventDefault();
        var target = buttons[(i + next + buttons.length) % buttons.length];
        target.focus(); target.click();
      });
    });
  }

  Object.assign(core, { initRoles: initRoles, fitRoleLabels: fitRoleLabels });
})();
