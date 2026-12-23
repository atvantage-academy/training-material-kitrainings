/* =============================================================================
   Kreuzworträtsel zum Selbstbauen – Layout `crossword-puzzle` (#531)
   -----------------------------------------------------------------------------
   Gehört zu `crossword-puzzle.css` und `templates/crossword-puzzle.html`; lädt nach `dom.js`,
   den Teilen des Bausteins Kreuzworträtsel und den eigenen Teilen. `skr.ext.didaktikon.crossword.render()`
   baut Gitter, Hinweise, Lösungswort, Bedienung und Fortschritt – genau wie im Baustein; das
   Gitter selbst legt crossword-grid.js. Ein vorgegebenes Rätsel ist der Baustein; dieses Layout
   hat keine Felder im Front Matter.

   DER EDITOR DER BEGRIFFE kommt aus crossword-editor.js (`crossword.editor`, #590) – derselbe wie
   im Editor des Bausteins in der Vorschau, mit denselben Regeln und Texten. Das Layout gibt ihm
   nur seinen Bausatz: Zeilen mit den Klassen von crossword-puzzle.css.

   ZWEI MODI: Der Stift oben rechts in der Spalte führt zum Bearbeiten, „Speichern“ in dessen
   Fußleiste zurück zum Rätsel.
   - Editiermodus: Begriffe und Hinweise in Zeilen, ein Lösungswort; das Rätsel und die Spalte
     sind verborgen, unten eine feste Fußleiste mit Alle löschen, Exportieren, Änderungen
     verwerfen (nach Rückfrage zurück zum Stand beim Öffnen) und Speichern.
     Ins Rätsel kommt jede Zeile mit Begriff aus mindestens zwei Buchstaben und Hinweis, jeder
     Begriff einmal; was fehlt, steht unter dem Editor. Die Hinweise gelten als Text, nie als
     HTML – auch aus einem Code.
   - Rätselmodus: das Gitter in der Mitte, in einer Fläche, die zoomt und sich verschieben lässt.
     Das Lösungswort darunter, die Hinweise rechts, darüber als Symbole Hilfe (ein Menü mit den
     Tipps und Auflösen), Neu beginnen, Code importieren, Alle löschen und Bearbeiten; Hilfe und
     Neu beginnen lösen die verborgenen Knöpfe des Bausteins aus. Ohne Rätsel zeigt die Mitte die
     beiden Wege dazu, und die Spalte ist verborgen. Ein Splitter verbreitert die Spalte.

   AUSTAUSCH PER CODE: Exportieren legt das Rätsel als Code in die Zwischenablage. Im Rätselmodus
   lädt Importieren einen Code – nach einer Rückfrage, dass die aktuellen Fragen verfallen, in
   einem kleinen Fenster.

   DIE TEILE, in der Reihenfolge der extension.yml:
     - crossword-puzzle-code.js      der Code ohne DOM: Format, Prüfung, base64
     - crossword-puzzle-view.js      die Darstellung: Rätsel verteilen, Bausatz, Meldungen, Menü
     - crossword-puzzle-zoom.js      Zoomen und Verschieben der Fläche
     - crossword-puzzle-splitter.js  die Breite der Spalte
     - crossword-puzzle.js           die Steuerung: Daten und Modi, verbindet die Teile

   DER ZUSTAND BLEIBT IM BROWSER – über `skr.storage`, unter dem Bereich der Unterlage, je
   Seite: die Zeilen des Editors und der Modus (`skr-didaktikon:crossword-puzzle:«pfad»`) und,
   wie im Baustein, der Stand der Lösung (`skr-didaktikon:crossword:«pfad»:puzzle`). Ändern
   sich die Begriffe, beginnt die Lösung neu.

   AM OBJEKT DES LAYOUTS: `skr.layout.exportCode()` liefert den Code,
   `skr.layout.importCode(text)` lädt einen – steuernd, also hinter `ctx.guard`.
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var ext = null, code = null, view = null;
  var KEY_PREFIX = "skr-didaktikon:crossword-puzzle:";
  var api = { exportCode: function () { return null; }, importCode: function () { return false; } };

  function T(key, values) { return ctx ? ctx.text(key, values) : key; }

  function copy(d) { return { terms: d.terms.map(function (t) { return { term: t.term, clue: t.clue }; }), solution: d.solution }; }
  function sig(d) { return JSON.stringify(code.usable(d.terms).terms) + "|" + d.solution.trim(); }
  function count(d) { return code.usable(d.terms).terms.length; }

  /* Die Elemente des Layouts, über ihre Haken in templates/crossword-puzzle.html. */
  function elements(root) {
    function q(name) { return root.querySelector("[data-skr-didaktikon-crossword-puzzle-" + name + "]"); }
    return {
      empty: q("empty"), play: q("play"), viewport: q("viewport"),
      canvas: q("canvas"), footer: q("footer"), zoomIn: q("zoom-in"), zoomOut: q("zoom-out"),
      zoomFit: q("zoom-fit"), editor: q("editor"), rows: q("rows"),
      solution: q("solution"), problems: q("problems"), tools: q("tools"),
      playTools: q("play-tools"), editBar: q("edit-bar"), editMessage: q("edit-message"), help: q("help"),
      helpMenu: q("help-menu"), hintLetter: q("hint-letter"), hintWord: q("hint-word"),
      reveal: q("reveal"), restart: q("restart"), imp: q("import"), edit: q("edit"),
      exp: q("export"), clear: q("clear"), toPlay: q("to-play"),
      importDialog: q("import-dialog"), importForm: q("import-form"), importText: q("import-code"),
      importError: q("import-error"), importCancel: q("import-cancel"), exportBox: q("export-box"),
      splitter: q("splitter"), discard: q("discard"), playClear: q("play-clear"), start: q("start"), startEdit: q("start-edit"), startImport: q("start-import"),
      exportCode: q("export-code"), message: q("message"), clues: q("clues")
    };
  }

  /* --- Die Steuerung ------------------------------------------------------------------- */
  function Puzzle(root, el) {
    var self = this;
    this.root = root;
    this.el = el;
    this.store = window.skr.storage;
    this.key = KEY_PREFIX + location.pathname;
    this.progress = "skr-didaktikon:crossword:" + location.pathname + ":puzzle";
    this.data = { terms: [], solution: "" };
    this.mode = null;
    this.before = null;
    this.restore();
    this.board = view.board({ root: root, canvas: el.canvas, footer: el.footer, clues: el.clues, key: this.progress });
    this.copied = view.copied(el.exp);
    this.zoom = ext.crosswordPuzzleZoom({
      root: root, viewport: el.viewport, canvas: el.canvas, zoomIn: el.zoomIn, zoomOut: el.zoomOut, zoomFit: el.zoomFit,
      active: function () { return !!self.board.puzzle(); }
    });
    if (window.addEventListener) { window.addEventListener("resize", function () { if (self.playing()) { self.zoom.refresh(); } }); }
    ext.crosswordPuzzleSplitter({
      root: root, splitter: el.splitter, store: this.store,
      onResize: function () { if (self.playing()) { self.zoom.refresh(); } },
      onReset: function () { if (self.playing() && self.zoom.fitted()) { self.zoom.fit(); } }
    });
    this.editor = ext.crossword.editor({
      rows: el.rows, solution: el.solution, problems: el.problems, kit: view.kit(), data: this.data, key: this.progress,
      onChange: function (next) { self.data = next; self.save(); }
    });
  }

  Puzzle.prototype.restore = function () {
    var saved = this.store.get(this.key);
    if (!saved || !Array.isArray(saved.terms)) { return; }
    this.data = { terms: code.rows(saved.terms), solution: code.text(saved.solution) };
    if (saved.mode === "edit" || saved.mode === "play") { this.mode = saved.mode; }
  };

  Puzzle.prototype.save = function () { this.store.set(this.key, { terms: this.data.terms, solution: this.data.solution, mode: this.mode }); };

  Puzzle.prototype.playing = function () { return this.mode === "play" && !!this.board.puzzle(); };

  /* Meldungen stehen beim Bearbeiten in der Fußleiste, sonst in der Spalte. */
  Puzzle.prototype.say = function (text) { view.say(this.el, this.mode === "edit", text); };

  /* Die Zeilen aus den Daten – nach Import, Löschen und Verwerfen. */
  Puzzle.prototype.rows = function () { this.editor.set(this.data); };

  /* Das Rätsel bauen; die Probleme der Eingabe prüft im Editiermodus der Editor. */
  Puzzle.prototype.build = function () {
    var u = code.usable(this.data.terms);
    this.board.show(u.terms, this.data.solution);
    return u;
  };

  Puzzle.prototype.show = function (next) {
    if (next === "edit" && this.mode !== "edit") { this.before = copy(this.data); }
    this.mode = next;
    var el = this.el, play = next === "play";
    var u = play ? this.build() : this.editor.check();
    var ready = play && u.terms.length >= 2;
    el.editor.hidden = play;
    el.play.hidden = !ready;
    el.empty.hidden = true;
    el.start.hidden = !play || ready;
    el.clues.hidden = !ready;
    // Für die Gestaltung: ohne Rätsel ist die Spalte so verborgen wie beim Bearbeiten.
    this.root.setAttribute("data-skr-didaktikon-crossword-puzzle-mode", play && !ready ? "start" : next);
    el.playTools.hidden = !play;
    el.editBar.hidden = play;
    if (el.splitter) { el.splitter.hidden = !ready; }
    [el.help, el.restart].forEach(function (b) { b.disabled = !ready; });
    view.menu(el, false);
    el.exportBox.hidden = true;
    if (ready) { this.zoom.fit(); }
    this.save();
    return u;
  };

  /* --- Teilen und Importieren ---------------------------------------------------------- */
  Puzzle.prototype.exportCode = function () { return code.encode(this.data); };

  Puzzle.prototype.share = function () {
    var self = this, el = this.el, value = this.exportCode();
    if (!value) { this.say(T("puzzleStartTitle")); return Promise.resolve(false); }
    var clip = navigator.clipboard;
    var copied = clip && typeof clip.writeText === "function" ? clip.writeText(value) : Promise.reject(new Error("no clipboard"));
    return copied.then(function () {
      el.exportBox.hidden = true;
      self.say("");
      self.copied();
      return true;
    }, function () {
      // Ohne Zwischenablage steht der Code zum Kopieren von Hand da.
      el.exportCode.value = value;
      el.exportBox.hidden = false;
      if (el.exportCode.select) { el.exportCode.focus(); el.exportCode.select(); }
      self.say(T("puzzleExportManual"));
      return false;
    });
  };

  Puzzle.prototype.importCode = function (text) {
    var parsed = code.parse(text);
    if (!parsed) { this.say(T("puzzleInvalid")); return false; }
    this.data = parsed;
    this.board.reset();
    this.rows();
    this.show("play");
    this.say(T("puzzleImported", { count: count(this.data) }));
    return true;
  };

  /* Code importieren: erst die Rückfrage, dass die aktuellen Fragen verfallen, dann ein kleines
     Fenster mit Eingabefeld. */
  Puzzle.prototype.openImport = function () {
    var el = this.el;
    var sure = count(this.data)
      ? ext.dom.confirm(T("puzzleImportTitle"), T("puzzleImportText"), T("puzzleImportContinue"))
      : Promise.resolve(true);
    return sure.then(function (yes) { if (yes === true) { view.dialog(el, true); } });
  };

  /* Ein ungültiger Code lässt das Fenster offen. */
  Puzzle.prototype.submitImport = function (e) {
    var el = this.el, text = el.importText.value;
    e.preventDefault();
    if (!code.parse(text)) { el.importError.textContent = T("puzzleInvalid"); el.importText.focus(); return; }
    view.dialog(el, false);
    this.importCode(text);
  };

  /* --- Verwerfen und Löschen ----------------------------------------------------------- */
  Puzzle.prototype.discard = function () {
    var self = this, changed = this.before && sig(this.before) !== sig(this.data);
    var sure = changed ? ext.dom.confirm(T("puzzleDiscardTitle"), T("puzzleDiscardText"), T("puzzleDiscardConfirm")) : Promise.resolve(true);
    return sure.then(function (yes) {
      if (yes !== true) { return; }
      if (changed) { self.data = copy(self.before); self.rows(); }
      self.say("");
      self.show("play");
    });
  };

  /* Alle Begriffe löschen – beim Bearbeiten in der Fußleiste, im Rätsel als Papierkorb; nach der
     Rückfrage bleibt der Modus, das Rätsel zeigt dann seinen Start. */
  Puzzle.prototype.clearAll = function () {
    var self = this;
    return ext.dom.confirm(T("puzzleClearTitle"), T("puzzleClearText"), T("puzzleClear")).then(function (yes) {
      if (yes !== true) { return; }
      self.data = { terms: [], solution: "" };
      self.board.reset();
      self.store.remove(self.progress);
      self.rows();
      self.show(self.mode);
      self.say("");
    });
  };

  /* --- Eingaben ------------------------------------------------------------------------ */
  Puzzle.prototype.listen = function () {
    var self = this, el = this.el;
    function on(button, method) { button.addEventListener("click", function () { return method.call(self); }); }
    function to(next) { return function () { this.say(""); this.show(next); }; }
    on(el.edit, to("edit"));
    on(el.toPlay, to("play"));
    on(el.startEdit, to("edit"));
    on(el.exp, this.share);
    on(el.imp, this.openImport);
    on(el.discard, this.discard);
    on(el.clear, this.clearAll);
    on(el.playClear, this.clearAll);
    on(el.restart, function () { this.board.press("reset"); });
    el.startImport.addEventListener("click", function () { el.imp.click(); });
    el.importCancel.addEventListener("click", function () { view.dialog(el, false); el.imp.focus(); });
    el.importForm.addEventListener("submit", function (e) { self.submitImport(e); });
    this.listenHelp();
  };

  /* Hilfe: ein kleines Menü mit den Tipps und Auflösen; ein Klick daneben oder Escape schließt es. */
  Puzzle.prototype.listenHelp = function () {
    var board = this.board, el = this.el;
    el.help.addEventListener("click", function () { view.menu(el, el.helpMenu.hidden); });
    [[el.hintLetter, "hint", "letter"], [el.hintWord, "hint", "word"], [el.reveal, "reveal"]].forEach(function (x) {
      x[0].addEventListener("click", function () { view.menu(el, false); board.press(x[1], x[2]); });
    });
    document.addEventListener("click", function (e) {
      if (el.helpMenu.hidden) { return; }
      var t = e.target;
      if (t && t.closest && t.closest("[data-skr-didaktikon-crossword-puzzle-help], [data-skr-didaktikon-crossword-puzzle-help-menu]")) { return; }
      view.menu(el, false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !el.helpMenu.hidden) { view.menu(el, false); el.help.focus(); }
    });
  };

  function start() {
    var root = document.querySelector("[data-skr-didaktikon-crossword-puzzle]");
    if (!root) { return; }
    ext = window.skr.ext.didaktikon;
    if (!ext || !ext.crossword || typeof ext.crossword.render !== "function") { return; }
    code = ext.crosswordPuzzleCode;
    view = ext.crosswordPuzzleView;
    var puzzle = new Puzzle(root, elements(root));
    api.exportCode = function () { return puzzle.exportCode(); };
    api.importCode = function (text) { return puzzle.importCode(text); };
    puzzle.listen();
    puzzle.el.tools.hidden = false;
    puzzle.show(puzzle.mode || (count(puzzle.data) >= 2 ? "play" : "edit"));
  }

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    window.skr.layouts.define("didaktikon.crossword-puzzle", {
      exportCode: ctx.guard("crossword-puzzle.exportCode", function () { return api.exportCode(); }),
      importCode: ctx.guard("crossword-puzzle.importCode", function (text) { return api.importCode(text); })
    });
    return {};
  });

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", start); }
  else { start(); }
})();
