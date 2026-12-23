/* =============================================================================
   Kreuzworträtsel zum Selbstbauen: die Darstellung – `skr.ext.didaktikon.crosswordPuzzleView`
   -----------------------------------------------------------------------------
   Was das Layout `crossword-puzzle` zeigt, ohne den Zustand zu ändern. Lädt nach crossword.js,
   dessen `render` das Rätsel baut. Nur für crossword-puzzle.js.

     board(teile)          das Rätsel auf der Seite – `{ show(terms, solution), reset(),
                           press(hook, wert), puzzle() }`; `teile`: root, canvas, footer, clues,
                           key (Schlüssel des Fortschritts)
     kit()                 der Bausatz für den Editor der Begriffe (crossword-editor.js): Zeilen
                           mit den Klassen von crossword-puzzle.css und ✕ zum Entfernen
     copied(knopf)         eine Funktion, die am Knopf kurz „Kopiert!“ mit grünem Haken zeigt
     say(el, edit, text)   eine Meldung – beim Bearbeiten in der Fußleiste, sonst in der Spalte
     menu(el, an)          das Menü der Hilfe auf- oder zuklappen
     dialog(el, an)        das Fenster zum Importieren öffnen oder schließen
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var SVG = "http://www.w3.org/2000/svg";
  var MAX_TEXT = window.skr.ext.didaktikon.crosswordPuzzleCode.MAX_TEXT;
  /* Waagerecht und Senkrecht bekommen einen Pfeil vor den Titel. */
  var ARROW = { across: "M4 12h15m-5-5 5 5-5 5", down: "M12 4v15m-5-5 5 5 5-5" };

  function T(key, values) { return ctx ? ctx.text(key, values) : key; }

  function empty(node) { while (node && node.firstChild) { node.removeChild(node.firstChild); } }

  function icon(cls, d) {
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", cls);
    var path = document.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
    return svg;
  }

  function arrows(clues) {
    Array.prototype.forEach.call(clues.querySelectorAll("[data-skr-didaktikon-crossword-clues]"), function (ol) {
      var kind = ol.getAttribute("data-skr-didaktikon-crossword-clues");
      var title = ol.parentNode && ol.parentNode.querySelector(".skr-didaktikon-crossword__clue-title");
      if (!title || !ARROW[kind]) { return; }
      var svg = icon("skr-didaktikon-crossword-puzzle__arrow", ARROW[kind]);
      title.insertBefore ? title.insertBefore(svg, title.firstChild) : title.appendChild(svg);
    });
  }

  /* --- Das Rätsel -------------------------------------------------------------------- */
  /* Gebaut mit der Logik des Bausteins, die Hinweise als Text; seine Teile werden verteilt: das
     Gitter in die Fläche, Lösungswort, Meldung und Bedienung darunter, die Hinweise in die
     Spalte. Gebaut wird nur, wenn sich die Begriffe geändert haben. */
  function Board(parts) {
    this.parts = parts;
    this.el = null;
    this.built = null;
    this.observer = null;
  }

  Board.prototype.puzzle = function () { return this.el; };

  Board.prototype.reset = function () { this.built = null; };

  Board.prototype.clear = function () {
    var p = this.parts;
    if (this.observer) { this.observer.disconnect(); this.observer = null; }
    [p.canvas, p.footer, p.clues].forEach(empty);
    this.el = null;
    p.root.classList.remove("skr-didaktikon-crossword-puzzle--solved");
  };

  Board.prototype.show = function (terms, solution) {
    var sig = JSON.stringify([terms, solution]);
    if (this.built === sig && this.el) { return; }
    this.built = sig;
    this.clear();
    if (terms.length < 2) { return; }
    var p = this.parts, puzzle = document.createElement("div");
    puzzle.className = "skr-didaktikon-crossword skr-didaktikon-crossword-puzzle__crossword";
    p.footer.appendChild(puzzle);
    window.skr.ext.didaktikon.crossword.render(puzzle, { terms: terms, solution: solution }, { key: p.key, plain: true });
    this.el = puzzle;
    this.move(".skr-didaktikon-crossword__scroll", p.canvas);
    this.move(".skr-didaktikon-crossword__clues", p.clues);
    // Die Bedienung des Bausteins bleibt verborgen; Hilfe und Neu beginnen oben rechts lösen
    // ihre Knöpfe aus.
    var actions = puzzle.querySelector(".skr-didaktikon-crossword__actions");
    if (actions) { actions.hidden = true; }
    arrows(p.clues);
    this.watch();
  };

  Board.prototype.move = function (selector, target) {
    var part = this.el.querySelector(selector);
    if (part && target) { target.appendChild(part); }
  };

  /* Gelöst: der Baustein setzt die Marke an seiner Wurzel – die Fläche leuchtet mit. */
  Board.prototype.watch = function () {
    var root = this.parts.root, puzzle = this.el;
    var mark = function () {
      root.classList.toggle("skr-didaktikon-crossword-puzzle--solved", puzzle.classList.contains("skr-didaktikon-crossword--solved"));
    };
    if (typeof window.MutationObserver === "function") {
      this.observer = new window.MutationObserver(mark);
      this.observer.observe(puzzle, { attributes: true, attributeFilter: ["class"] });
    }
    mark();
  };

  /* Einen Knopf der Bedienung des Bausteins auslösen – `hint` mit Wert oder `reveal`, `reset`. */
  Board.prototype.press = function (hook, value) {
    if (!this.el) { return; }
    var b = Array.prototype.filter.call(this.el.querySelectorAll("[data-skr-didaktikon-crossword-" + hook + "]"), function (x) {
      return value === undefined || x.getAttribute("data-skr-didaktikon-crossword-" + hook) === value;
    })[0];
    if (b) { b.click(); }
  };

  /* --- Bausatz des Editors -------------------------------------------------------------- */
  function field(cls, hook, value, label, placeholder, onInput) {
    var input = document.createElement("input");
    input.type = "text";
    input.className = "skr-didaktikon-crossword-puzzle__field " + cls;
    input.setAttribute("data-skr-didaktikon-crossword-puzzle-" + hook, "");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("spellcheck", "false");
    input.setAttribute("maxlength", String(MAX_TEXT));
    input.setAttribute("aria-label", label);
    input.setAttribute("placeholder", placeholder);
    input.value = value;
    input.addEventListener("input", function () { onInput(input.value); });
    return input;
  }

  function row(r, i, on) {
    var li = document.createElement("li");
    li.className = "skr-didaktikon-crossword-puzzle__row";
    li.setAttribute("data-skr-didaktikon-crossword-puzzle-row", "");
    li.appendChild(field("skr-didaktikon-crossword-puzzle__term", "term", r.term, T("puzzleTermAria", { number: i + 1 }), T("puzzleTerm"), on.term));
    li.appendChild(field("skr-didaktikon-crossword-puzzle__clue", "clue", r.clue, T("puzzleClueAria", { number: i + 1 }), T("puzzleClue"), on.clue));
    var drop = document.createElement("button");
    drop.type = "button";
    drop.className = "skr-didaktikon-crossword-puzzle__drop";
    drop.textContent = "✕";
    drop.setAttribute("aria-label", T("puzzleRemoveAria", { number: i + 1 }));
    drop.setAttribute("title", T("puzzleRemoveAria", { number: i + 1 }));
    drop.addEventListener("click", on.remove);
    li.appendChild(drop);
    return li;
  }

  function kit() {
    return {
      row: row,
      problem: function (text) {
        var li = document.createElement("li");
        li.textContent = text;
        return li;
      }
    };
  }

  /* --- Meldungen, Menü, Fenster ---------------------------------------------------------- */
  /* Kopiert: Der Knopf zeigt kurz „Kopiert!“ mit grünem Haken, dann wieder seine Aufschrift. */
  function copied(button) {
    var timer = null, label = null;
    return function () {
      if (label === null) { label = button.textContent; }
      empty(button);
      button.appendChild(icon("skr-didaktikon-crossword-puzzle__check", "M20 6 9 17l-5-5"));
      button.appendChild(document.createTextNode(" " + T("puzzleCopied")));
      button.classList.add("skr-didaktikon-crossword-puzzle__copied");
      if (timer) { window.clearTimeout(timer); }
      if (typeof window.setTimeout !== "function") { return; }
      timer = window.setTimeout(function () {
        timer = null;
        button.textContent = label;
        button.classList.remove("skr-didaktikon-crossword-puzzle__copied");
      }, 1800);
    };
  }

  function say(el, edit, text) {
    [el.message, el.editMessage].forEach(function (m) { if (m) { m.textContent = ""; } });
    var target = edit ? el.editMessage : el.message;
    if (target) { target.textContent = text; }
  }

  function menu(el, on) {
    el.helpMenu.hidden = !on;
    el.help.setAttribute("aria-expanded", on ? "true" : "false");
    if (on) { var first = el.helpMenu.querySelector("button"); if (first) { first.focus(); } }
  }

  function dialog(el, on) {
    var d = el.importDialog;
    if (on) {
      el.importText.value = "";
      el.importError.textContent = "";
      if (typeof d.showModal === "function") { d.showModal(); } else { d.setAttribute("open", ""); }
      el.importText.focus();
    } else if (typeof d.close === "function") { d.close(); } else { d.removeAttribute("open"); }
  }

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return {
      crosswordPuzzleView: Object.freeze({
        board: function (parts) { return new Board(parts); },
        kit: kit, copied: copied, say: say, menu: menu, dialog: dialog
      })
    };
  });
})();
