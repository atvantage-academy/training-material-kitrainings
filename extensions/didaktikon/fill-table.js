/* =============================================================================
   Tabelle zum Ausfüllen – Baustein `skr-didaktikon-fill-table` (#544, #573)
   -----------------------------------------------------------------------------
   Gehört zu `fill-table.css`. Das Skriptorium lädt beides auf jeder Seite, deren Inhalt
   das Merkmal `skr-didaktikon-fill-table` enthält (extension.yml) – in jedem Layout, auch
   in einer Übung.

   DER AUTOR SCHREIBT YAML (schemas/fill-table.schema.json):

     ```skr-didaktikon-fill-table {#messung}
     caption: Laufzeit je Anzahl Threads
     columns: [Threads, Plattform-Threads (ms), Virtuelle Threads (ms)]
     rows: ["1.000", "10.000", "100.000"]
     ```

   `rows` ist eine Liste von Beschriftungen – dann trägt die erste Spalte sie – oder die
   Zahl leerer, nummerierter Zeilen. Jede übrige Zelle wird ein Eingabefeld, beschriftet mit
   Zeile und Spalte.

   SPALTENARTEN (#580): Eine Spalte ist Text (Textfelder) oder ein Objekt mit `title` und
   einer Art – `type: number | date | version | check` oder `terms` bzw. `scale`:

     columns:
       - Fähigkeit
       - {title: Spezifikation, terms: [CDI, Servlet, Persistence (JPA)]}
       - {title: Version, type: version}
       - title: Kleinstes Profil
         scale: [{value: Core Profile, short: C}, {value: Web Profile, short: W}, Platform]
         fill: end

   - ZAHL und VERSIONSNUMMER sind Textfelder, die einen unpassenden Wert markieren
     (`aria-invalid`), aber behalten; eine Zahl darf `min` und `max` haben.
   - DATUM ist ein Datumsfeld; gespeichert wird `JJJJ-MM-TT`.
   - HAKEN ist ein Kästchen zum Abhaken (`role="checkbox"`), gespeichert als „✓“.
   - BEGRIFFE stehen als Schlagwörter über der Tabelle und lassen sich in die Felder ihrer
     Spalte ziehen – oder anklicken (Enter, Leertaste) und dann ein Feld anklicken; Escape
     bricht ab. Die Felder sind schreibgeschützt, Entf bzw. Rücktaste entfernt den Begriff,
     ein Klick auf ein gefülltes Feld nimmt ihn auf. Ein Begriff steht höchstens in einer
     Zeile; vergebene erscheinen abgeblendet.
   - SKALA: eine Linie mit einem Strich je Stufe, die Stufen bauen aufeinander auf. Markiert
     sind die gewählte und nach `fill` alle davor (`start`, Vorgabe), alle danach (`end`) oder
     nur sie (`none`). Eine `radiogroup`, mit Pfeiltasten, Pos1 und Ende bedienbar.
   Gespeichert, kopiert und eingefügt wird immer der Text des Werts; ein Wert, den die Spalte
   nicht kennt, geht nicht verloren.

   DIE DATEN BLEIBEN AM ELEMENT (`skr.componentData`) – nichts daran ist vertraulich. Nach
   dem Bau steht daneben eine leere Tabelle für den Druck und die Ansicht ohne JavaScript
   (build/fill-table.mjs); dieses Skript ersetzt sie durch die Tabelle mit Eingabefeldern.

   DIE EINGABEN BLEIBEN IM BROWSER, je Seite und Tabelle – über `skr.storage` des
   Skriptoriums, unter dem Bereich der Unterlage. Ohne dauerhaften Speicher (privates
   Fenster, gesperrte Website-Daten) arbeitet die Tabelle weiter und sagt es.

   TEILEN (#573): Über der Tabelle rechts oben stehen zwei Symbolknöpfe.
   - KOPIEREN legt die ganze Tabelle – Spaltenköpfe, Zeilenbeschriftungen, Eingaben – als
     Markdown-Tabelle in die Zwischenablage; kurz danach zeigt der Knopf einen grünen Haken.
     Ohne Zwischenablage steht der Text markiert zum Kopieren von Hand unter der Tabelle.
   - DER PAPIERKORB löscht die Eingaben – nach einer Sicherheitsabfrage (#616) mit dem Dialog
     des Skriptoriums (`skr.dialog.choose`); Escape, „Abbrechen“ und ein Klick daneben lassen
     alles stehen. Ohne Eingaben fragt er nicht.
   - EINFÜGEN: Enthält der Text, der in ein Feld der Tabelle eingefügt wird, eine
     Markdown-Tabelle mit genau diesen Spaltenköpfen, füllt sie alle Zeilen, die sie nennt –
     über die Beschriftung bzw. Nummer der Zeile, auch mit leeren Zellen. Anderer Text, auch
     eine Tabelle mit anderen Spalten, landet wie gewohnt nur in dem einen Feld. Das gilt auch,
     wenn der Fokus auf einer Skala, einem Haken oder einem Feld für Begriffe steht: Dort trifft
     das Ereignis `paste` nicht den Knopf, sondern die Seite – maßgeblich ist das Element mit
     dem Fokus.
   Die Rückmeldungen gehen an Screenreader (Live-Region), sichtbar ist nur der Haken.

   DIE MUSTERLÖSUNG (#617): Eine beschriftete Zeile kann ein Objekt sein, `{title, solution}`,
   mit einem Wert je Spalte zum Ausfüllen. Die Lösung erreicht nur den Bau für Trainer:innen –
   im Bau für Lernende fehlt sie in den Daten (`x-skr-audiences` im Schema). Steht sie da,
   kommt ein dritter Knopf in die Leiste: AUFLÖSEN trägt die Lösung in die Felder ein und
   speichert sie wie eine Eingabe. Weichen eigene Eingaben ab, fragt er vorher nach. Den
   Rückfall mit der Lösung (build/fill-table.mjs) lässt das Skript stehen, auf dem Bildschirm
   ausgeblendet: Gedruckt steht er unter der Tabelle.

   DIE TEILE (#688), nach dem Aufbau der Browser-Bausteine und in dieser Reihenfolge nach
   dom.js in `scripts` der extension.yml:
   - fill-table-columns.js  Spaltenarten und Werte, ohne DOM (`fillTableColumns`)
   - fill-table-markdown.js Markdown-Tabelle schreiben und lesen, ohne DOM (`fillTableMarkdown`)
   - fill-table-state.js    Eingaben, Lösung und Stand im Browser, ohne DOM (`fillTableState`)
   - fill-table-cells.js    je Spaltenart ein Feld, die Symbolknöpfe (`fillTableCells`)
   - fill-table-terms.js    Schlagwörter und Felder für Begriffe (`fillTableTerms`)
   - fill-table.js          die Steuerung: baut die Tabelle, verbindet die Teile, Leiste, Einfügen
   ============================================================================= */
(function () {
  "use strict";

  /* DIE TEXTE KOMMEN AUS DER ERWEITERUNG (texts/«sprache».yml) – über `ctx.text` in der
     Sprache der Seite; ein Theme darf sie ändern. */
  var ctx = null;
  var didaktikon = window.skr.ext.didaktikon;
  var cells = didaktikon.fillTableCells;
  var element = didaktikon.dom.element;
  var fragen = didaktikon.dom.confirm;
  window.skr.ext.register("didaktikon", function (c) { ctx = c; return {}; });
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  var KLASSE = "skr-didaktikon-fill-table";
  var tabellen = 0;

  /* --- Aufbau ------------------------------------------------------------------------- */

  function Tabelle(wurzel, daten, schluessel) {
    var self = this;
    this.wurzel = wurzel;
    this.daten = daten;
    this.speicher = window.skr.storage;
    this.state = didaktikon.fillTableState({ data: daten, storage: this.speicher, key: schluessel });
    this.zellen = [];
    this.zeitgeber = null;
    this.terms = didaktikon.fillTableTerms({
      root: wurzel, state: this.state,
      announce: function (text) { self.melden(text); },
      show: function (geaendert) { self.zeigen(geaendert); }
    });
    var loesungsRueckfall = this.rueckfallEntfernen();
    this.leisteBauen();
    var begriffe = this.terms.bar();
    if (begriffe) { wurzel.appendChild(begriffe); }
    this.tabelleBauen();
    this.terms.show();
    wurzel.addEventListener("keydown", function (ereignis) { self.terms.escape(ereignis); });
    this.fussBauen();
    this.verbinden();
    /* Die Lösung als Tabelle für den Druck, unter allem anderen. */
    if (loesungsRueckfall) { wurzel.appendChild(loesungsRueckfall); }
  }

  /* Der Rückfall nach dem Bau weicht der Tabelle mit Eingabefeldern. Die Lösung darunter
     bleibt für den Druck und wandert ans Ende; sie kommt zurück. */
  Tabelle.prototype.rueckfallEntfernen = function () {
    var loesung = this.wurzel.querySelector("." + KLASSE + "__solution");
    this.wurzel.querySelectorAll("." + KLASSE + "__scroll, ." + KLASSE + "__table").forEach(function (alt) {
      if (alt.closest("." + KLASSE + "__solution")) { return; }
      if (alt.parentNode) { alt.parentNode.removeChild(alt); }
    });
    if (loesung && loesung.parentNode) { loesung.parentNode.removeChild(loesung); }
    return loesung;
  };

  /* Die Leiste über der Tabelle, rechts oben. Die Beschriftung steht links darin, auf Höhe der
     Knöpfe und über den Schlagwörtern; die Tabelle nennt sie als ihren Namen
     (`aria-labelledby`). */
  Tabelle.prototype.leisteBauen = function () {
    var leiste = element("div", KLASSE + "__tools");
    this.beschriftungId = null;
    if (this.daten.caption) {
      this.beschriftungId = KLASSE + "-caption-" + (++tabellen);
      var titel = element("p", KLASSE + "__caption", this.daten.caption);
      titel.setAttribute("id", this.beschriftungId);
      leiste.appendChild(titel);
    }
    this.kopieren = cells.iconButton("copy", "copy", T("fillTableCopy"));
    this.leeren = cells.iconButton("clear", "trash", T("fillTableClear"));
    /* „Auflösen“ nur, wenn die Daten eine Lösung tragen – im Bau für Lernende nie. */
    this.aufloesen = this.state.solvable() ? cells.iconButton("solve", "lightbulb", T("fillTableSolve")) : null;
    if (this.aufloesen) { leiste.appendChild(this.aufloesen); }
    leiste.appendChild(this.kopieren);
    leiste.appendChild(this.leeren);
    /* Rückmeldung nur für Screenreader; die Live-Region steht von Anfang an da, sonst liest
       ein Screenreader die erste Meldung nicht vor. */
    this.status = element("p", KLASSE + "__status");
    this.status.setAttribute("role", "status");
    leiste.appendChild(this.status);
    this.wurzel.appendChild(leiste);
  };

  Tabelle.prototype.tabelleBauen = function () {
    var self = this, state = this.state;
    var tabelle = this.tabelle = element("table", KLASSE + "__table");
    if (this.beschriftungId) { tabelle.setAttribute("aria-labelledby", this.beschriftungId); }
    var kopf = element("tr");
    if (!state.labelled) { kopf.appendChild(element("th", KLASSE + "__corner")); }
    state.titles.forEach(function (s) {
      var th = element("th", null, s);
      th.setAttribute("scope", "col");
      kopf.appendChild(th);
    });
    var thead = element("thead");
    thead.appendChild(kopf);
    tabelle.appendChild(thead);
    var tbody = element("tbody");
    state.labels.forEach(function (zeile, z) { tbody.appendChild(self.zeile(zeile, z)); });
    tabelle.appendChild(tbody);
    /* Viele Spalten: Die Tabelle scrollt in ihrem eigenen Bereich, Leiste und Schlagwörter
       bleiben stehen. */
    var bereich = element("div", KLASSE + "__scroll");
    bereich.appendChild(tabelle);
    this.wurzel.appendChild(bereich);
  };

  Tabelle.prototype.zeile = function (zeile, z) {
    var self = this, state = this.state;
    var tr = element("tr");
    var th = element("th", null, zeile);
    th.setAttribute("scope", "row");
    tr.appendChild(th);
    this.zellen[z] = state.columns.map(function (sp, s) {
      var zelle = self.zelle(zeile, z, s, sp);
      zelle.zeigen(state.value(z, s));
      var td = element("td", KLASSE + "__cell--" + sp.type);
      td.appendChild(zelle.el);
      tr.appendChild(td);
      return zelle;
    });
    return tr;
  };

  /* Je Spaltenart ein Feld; eine Eingabe darin wird gespeichert. */
  Tabelle.prototype.zelle = function (zeile, z, s, sp) {
    var state = this.state;
    if (sp.type === "terms") { return this.terms.slot(z, s, sp); }
    var beschriftung = T("fillTableCell", { row: zeile, column: sp.title });
    function aendern(neu) { state.put(z, s, neu); state.save(); }
    return sp.type === "scale" ? cells.scale(sp, beschriftung, aendern)
      : sp.type === "check" ? cells.check(beschriftung, aendern)
      : cells.input(sp, beschriftung, aendern);
  };

  /* Ohne Zwischenablage: der Markdown-Text zum Kopieren von Hand. Ohne dauerhaften Speicher ein
     Hinweis darunter. */
  Tabelle.prototype.fussBauen = function () {
    var ausgabe = this.ausgabe = element("textarea", KLASSE + "__export");
    ausgabe.setAttribute("aria-label", T("fillTableExport"));
    ausgabe.readOnly = true;
    ausgabe.hidden = true;
    this.wurzel.appendChild(ausgabe);
    if (this.speicher.available === false) {
      var fuss = element("div", KLASSE + "__foot");
      fuss.appendChild(element("p", KLASSE + "__note", T("fillTableNoStorage")));
      this.wurzel.appendChild(fuss);
    }
  };

  /* --- Zeigen und Melden -------------------------------------------------------------- */

  Tabelle.prototype.melden = function (text) { this.status.textContent = text; };

  /* Zeigt geänderte Zellen `[[z, s], …]`, danach die Begriffe. */
  Tabelle.prototype.zeigen = function (geaendert) {
    var self = this;
    geaendert.forEach(function (p) { self.zellen[p[0]][p[1]].zeigen(self.state.value(p[0], p[1])); });
    this.terms.show();
  };

  /* --- Leiste und Einfügen ------------------------------------------------------------ */

  Tabelle.prototype.verbinden = function () {
    var self = this;
    this.kopieren.addEventListener("click", function () { return self.kopierenKlick(); });
    this.leeren.addEventListener("click", function () { self.leerenKlick(); });
    if (this.aufloesen) { this.aufloesen.addEventListener("click", function () { self.aufloesenKlick(); }); }
    /* Einfügen in ein Feld der Tabelle – auch in Begriffe, Skala und Haken, die selbst keinen
       Text annehmen. */
    document.addEventListener("paste", function beimEinfuegen(ereignis) {
      /* Baut die Vorschau die Seite neu, steht diese Tabelle nicht mehr darin: dann abmelden. */
      if (self.tabelle.isConnected === false) { document.removeEventListener("paste", beimEinfuegen); return; }
      self.einfuegen(ereignis);
    });
  };

  /* Kopiert: kurz ein grüner Haken statt des Symbols. */
  Tabelle.prototype.erledigt = function () {
    var kopieren = this.kopieren, self = this;
    cells.showIcon(kopieren, "check");
    kopieren.classList.add(KLASSE + "__button--done");
    if (this.zeitgeber) { window.clearTimeout(this.zeitgeber); }
    this.zeitgeber = window.setTimeout(function () {
      self.zeitgeber = null;
      cells.showIcon(kopieren, "copy");
      kopieren.classList.remove(KLASSE + "__button--done");
    }, 1800);
  };

  Tabelle.prototype.kopierenKlick = function () {
    var self = this, ausgabe = this.ausgabe, text = this.state.markdown();
    var ablage = window.navigator && window.navigator.clipboard;
    var kopiert = ablage && typeof ablage.writeText === "function"
      ? ablage.writeText(text)
      : Promise.reject(new Error("no clipboard"));
    return kopiert.then(function () {
      ausgabe.hidden = true;
      self.erledigt();
      self.melden(T("fillTableCopied"));
    }, function () {
      ausgabe.value = text;
      ausgabe.hidden = false;
      ausgabe.focus();
      ausgabe.select();
      self.melden(T("fillTableCopyManual"));
    });
  };

  Tabelle.prototype.loeschen = function () {
    this.state.clear();
    this.terms.drop();
    this.zellen.forEach(function (reihe) { reihe.forEach(function (zelle) { zelle.zeigen(""); }); });
    this.terms.show();
    this.ausgabe.hidden = true;
    this.melden("");
  };

  /* Löschen fragt nach (#616) – ein Fehlklick neben „Kopieren“ vernichtete sonst die Arbeit
     einer ganzen Übung. Ohne Eingaben gibt es nichts zu verlieren. */
  Tabelle.prototype.leerenKlick = function () {
    var self = this;
    if (!this.state.filled()) { this.loeschen(); return; }
    fragen(T("fillTableClearTitle"), T("fillTableClearText"), T("fillTableClearConfirm")).then(function (ja) {
      if (ja) { self.loeschen(); }
      self.leeren.focus();
    });
  };

  /* Auflösen (#617): die Lösung in die Felder, gespeichert wie eine Eingabe. Weicht eine
     eigene Eingabe ab, fragt es vorher nach; Felder, zu denen die Lösung nichts sagt, bleiben –
     nur ein Begriff, den die Lösung einer anderen Zeile gibt, wandert dorthin (auch das zählt
     als abweichend). */
  Tabelle.prototype.aufloesenKlick = function () {
    var self = this, abweichend = this.state.deviations();
    var weiter = abweichend
      ? fragen(T("fillTableSolveTitle"), T("fillTableSolveText", { count: abweichend }), T("fillTableSolveConfirm"))
      : Promise.resolve(true);
    weiter.then(function (ja) {
      if (ja) {
        self.terms.drop();
        self.zeigen(self.state.solve());
        self.ausgabe.hidden = true;
        self.melden(T("fillTableSolved"));
      }
      self.aufloesen.focus();
    });
  };

  /* Enthält der eingefügte Text eine Markdown-Tabelle mit demselben Kopf, füllt sie die
     Tabelle. Steht der Fokus auf einem Knopf, geht `paste` an die Seite, nicht an ihn: Liegt
     das Ziel des Ereignisses in keiner Zelle, zählt das Element mit dem Fokus. */
  Tabelle.prototype.einfuegen = function (ereignis) {
    var ziel = ereignis.target;
    if (!ziel || !ziel.closest || !ziel.closest("td")) { ziel = document.activeElement; }
    if (!ziel || !ziel.closest || !ziel.closest("td") || ziel.closest("table") !== this.tabelle) { return; }
    var ablage = ereignis.clipboardData;
    var text = ablage && typeof ablage.getData === "function" ? ablage.getData("text/plain") : "";
    var ergebnis = this.state.paste(text);
    if (!ergebnis.count) { return; }
    this.zeigen(ergebnis.changed);
    ereignis.preventDefault();
    this.melden(T("fillTablePasted", { count: ergebnis.count }));
  };

  document.querySelectorAll("." + KLASSE).forEach(function (wurzel, index) {
    var daten = window.skr.componentData ? window.skr.componentData(wurzel) : null;
    if (!daten || !Array.isArray(daten.columns)) { return; }
    new Tabelle(wurzel, daten, "skr-didaktikon:fill-table:" + location.pathname + ":" + (wurzel.getAttribute("id") || index));
  });
})();
