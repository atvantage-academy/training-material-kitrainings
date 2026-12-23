/* =============================================================================
   Erledigte Übungen und Themen – `skr.ext.didaktikon.done` (#579, #643, #748, #776, #787)
   -----------------------------------------------------------------------------
   DOKUMENTIERTE, STABILE SCHNITTSTELLE (#748): Skripte einer Unterlage nutzen sie wie die
   Bausteine der Erweiterung; eine inkompatible Änderung an ihr oder am Ereignis ist ein Major.
   Beschrieben in der Benutzerdoku (Übungen › Referenz › „erledigt“ in eigenen Skripten).

   Für Übung und Themenseite (done-mark.js), die Voraussetzungen einer Übung
   (exercise-prerequisites.js), die Materialübersicht (materials.js), die Startseite der
   Schulung (training-done.js) und die Auswahl aus dem Pool in Wissens-Check und
   Kreuzworträtsel (pool-choice.js); alle laden diese Datei vor ihrem eigenen Skript. So sehen
   alle denselben Stand: Wer eine Übung auf ihrer Seite als erledigt speichert, sieht sie in der
   Materialübersicht abgehakt, und umgekehrt; ein erledigtes Thema trägt auf der Startseite
   einen Haken und zählt in der Auswahl aus dem Pool.

   DER STAND BLEIBT IM BROWSER, je Seite und für alle ihre Sprachfassungen (#787) – über
   `skr.storage` des Skriptoriums, unter dem Bereich der Unterlage: Zwei Unterlagen unter
   derselben Adresse teilen nichts. Ohne dauerhaften Speicher gilt er bis zum Neuladen.
   - Eine Seite mit Kennung (`page_id`) hat ihren Stand unter der Kennung
     (`skr-didaktikon:done:id:«kennung»`): Er gilt in jeder Sprache und übersteht jeden Umzug.
   - Eine Seite ohne Kennung unter ihrem Pfad (`skr-didaktikon:done:«pfad»`, ohne ein
     abschließendes `index.html`), wie bis #748 jede Seite.

   ADRESSIERT WIRD ÜBER DIE ADRESSE ODER DIE KENNUNG.
     done.path(adresse)              der Pfad einer Adresse
     done.get(adresse)               erledigt? – synchron
     done.set(adresse, wert)         speichern oder löschen – synchron
     await done.get({ pageId })      erledigt? – als Promise
     await done.set({ pageId }, w)   speichern oder löschen – als Promise
     done.icon(name)                 Symbol als SVG: `check` oder `undo`
   Eine Adresse ist relativ zu dieser Seite, absolut oder ein Pfad; ohne Angabe gilt diese Seite.
   Die Kennung steht in einem Objekt, weil eine relative Adresse (`uebung-2`) wie eine Kennung
   aussehen kann; sie antwortet mit einem Promise, weil `skr.findPage` des Kerns es tut.

   WELCHE KENNUNG ZU EINER ADRESSE GEHÖRT, weiß die synchrone Form ohne Warten aus drei Quellen:
   der aktuellen Seite (`skr.currentPage`, ab `skr.ready`), den Verweisen der Übersichten, die
   ihre Kennung tragen (`data-skr-didaktikon-page-id`, geschrieben von den Slots der
   Erweiterung), und den Seiten, die die Objektform schon aufgelöst hat. Kennt sie keine, gilt
   der Pfad.

   DER BISHERIGE STAND GEHT NICHT VERLOREN. Ein Schlüssel unter einem Pfad zählt weiter: für eine
   Seite mit Kennung gilt sie als erledigt, wenn ihre Kennung oder ihr Pfad es ist. Übernommen
   wird er auf die Kennung beim Setzen, mit der Objektform, und einmal nach dem Laden für alle
   Kennungen, die die Seite kennt – dann auch aus den Pfaden der anderen Sprachfassungen. Das
   lädt das Seitenverzeichnis des Kerns einmal (`skr.findPage`), und nur, solange überhaupt ein
   Schlüssel unter einem Pfad liegt.

   EIN EREIGNIS BEI JEDER ÄNDERUNG: `skr-didaktikon-donechange` am `window`, wie die
   Zustandsereignisse des Kerns, mit `detail: { path, pageId, done }` – `pageId` null ohne
   bekannte Kennung, `path` null für eine Seite, die es in der Sprache dieser Seite nicht gibt.
   Nur wenn sich der Stand wirklich ändert, und nur auf dieser Seite, nicht in anderen Tabs. Die
   Bausteine hören selbst darauf.

   INTERN, NICHT DOKUMENTIERT: `donePages.add(adresse, kennung)` – für Bausteine, die die
   Kennung ihrer Seiten aus ihren Daten kennen statt aus einem Verweis (pool-choice.js).

   ZWEIMAL GELADEN, EINMAL ANGEMELDET – wie payload.js.
   ============================================================================= */
(function () {
  "use strict";
  var ext = window.skr && window.skr.ext;
  if (!ext || (ext.didaktikon && "done" in ext.didaktikon)) { return; }

  var PREFIX = "skr-didaktikon:done:";
  var BY_ID = PREFIX + "id:";
  /* Ein Pfad beginnt mit `/` – so trennen sich die Schlüssel unter einem Pfad von denen unter
     einer Kennung. */
  var BY_PATH = PREFIX + "/";
  var EVENT = "skr-didaktikon-donechange";
  var ATTRIBUTE = "data-skr-didaktikon-page-id";
  var SVG = "http://www.w3.org/2000/svg";
  var ICONS = {
    check: ["M20 6 9 17l-5-5"],
    undo: ["M9 14 4 9l5-5", "M4 9h10.5a5.5 5.5 0 0 1 0 11H11"],
  };

  function storage() { return window.skr.storage; }

  /* Ein Pfad ist selbst eine Adresse: `path(path(x))` ist `path(x)`. Ohne Adresse – auch `null` oder
     leer – gilt diese Seite. */
  function path(adresse) {
    var p;
    try { p = new URL(adresse === undefined || adresse === null || adresse === "" ? location.href : adresse, location.href).pathname; }
    catch (e) { p = location.pathname; }
    return p.replace(/\/index\.html$/, "/");
  }

  /* --- Pfad → Kennung, ohne zu warten --------------------------------------------- */

  var known = {};
  var linked = null;
  var linkedCount = -1;

  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function current() {
    var c = window.skr.currentPage;
    return c && c.pageId ? c : null;
  }

  /* Die Verweise mit Kennung; neu gelesen, wenn ihre Zahl sich geändert hat (Vorschau). */
  function links() {
    var all = document.querySelectorAll("[" + ATTRIBUTE + "]");
    if (all.length !== linkedCount) {
      linked = {};
      linkedCount = all.length;
      Array.prototype.forEach.call(all, function (a) {
        var ziel = a.getAttribute("href");
        var kennung = a.getAttribute(ATTRIBUTE);
        if (ziel && kennung) { linked[path(ziel)] = kennung; }
      });
    }
    return linked;
  }

  function idOf(pfad) {
    var c = current();
    if (c && (pfad === path() || (c.url && pfad === path(c.url)))) { return c.pageId; }
    if (own(known, pfad)) { return known[pfad]; }
    var l = links();
    return own(l, pfad) ? l[pfad] : null;
  }

  function add(adresse, kennung) {
    if (typeof kennung === "string" && kennung) { known[path(adresse)] = kennung; }
  }

  /* --- Lesen und Setzen ----------------------------------------------------------- */

  function marked(key) { return storage().get(key) === true; }

  function state(pfad, kennung) {
    return (kennung ? marked(BY_ID + kennung) : false) || (pfad ? marked(PREFIX + pfad) : false);
  }

  function announce(pfad, kennung, erledigt) {
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { path: pfad || null, pageId: kennung || null, done: erledigt } }));
  }

  /* Kennungen, die seit dem Laden gesetzt wurden: Eine Übernahme danach setzt sie nicht zurück. */
  var touched = {};

  /* Setzt den Stand; `andere` sind Pfade weiterer Sprachfassungen, deren alte Schlüssel gehen. */
  function write(pfad, kennung, erledigt, andere) {
    var vorher = state(pfad, kennung);
    var s = storage();
    if (kennung) {
      touched[kennung] = true;
      if (erledigt) { s.set(BY_ID + kennung, true); } else { s.remove(BY_ID + kennung); }
      if (pfad) { s.remove(PREFIX + pfad); }
      (andere || []).forEach(function (p) { s.remove(PREFIX + p); });
      if (!andere && hasPathKeys()) { variants(kennung).then(function (r) { r.all.forEach(function (p) { s.remove(PREFIX + p); }); }); }
    } else if (erledigt) { s.set(PREFIX + pfad, true); }
    else { s.remove(PREFIX + pfad); }
    if (vorher !== erledigt) { announce(pfad, kennung, erledigt); }
  }

  function get(adresse) {
    if (isRef(adresse)) { return byId(adresse, function (kennung, r) { adopt(kennung, r); return state(r.here, kennung); }); }
    var pfad = path(adresse);
    return state(pfad, idOf(pfad));
  }

  function set(adresse, wert) {
    var erledigt = Boolean(wert);
    if (isRef(adresse)) { return byId(adresse, function (kennung, r) { write(r.here, kennung, erledigt, r.all); }); }
    var pfad = path(adresse);
    write(pfad, idOf(pfad), erledigt);
  }

  /* --- Über die Kennung ----------------------------------------------------------- */

  function isRef(adresse) { return adresse !== null && typeof adresse === "object"; }

  function byId(ref, fn) {
    var kennung = ref.pageId;
    if (typeof kennung !== "string" || !kennung) {
      return Promise.reject(new TypeError('skr.ext.didaktikon.done: { pageId: "…" } expected'));
    }
    return variants(kennung).then(function (r) { return fn(kennung, r); });
  }

  /* Die Sprachen der Unterlage, die aktuelle zuerst – aus der Bauauskunft; ohne sie
     (`client_api: off`) nur die aktuelle. */
  function languages() {
    var c = window.skr.currentPage;
    var hier = c && c.language ? c.language : undefined;
    var b = window.skr.buildInfo;
    var alle = b && Array.isArray(b.languages) ? b.languages : [];
    return [hier].concat(alle.filter(function (l) { return l !== hier; }));
  }

  /* Die Pfade einer Kennung je Sprache: `here` in der Sprache dieser Seite (oder null), `all`
     alle. Jede gefundene Adresse kennt danach auch die synchrone Form. */
  function variants(kennung) {
    var find = window.skr.findPage;
    if (typeof find !== "function") { return Promise.resolve({ here: null, all: [] }); }
    var sprachen = languages();
    return Promise.all(sprachen.map(function (l) {
      return Promise.resolve().then(function () { return find(kennung, l); }).catch(function () { return null; });
    })).then(function (seiten) {
      var r = { here: null, all: [] };
      seiten.forEach(function (s, i) {
        if (!s || !s.url) { return; }
        var p = path(s.url);
        known[p] = kennung;
        if (i === 0) { r.here = p; }
        if (r.all.indexOf(p) < 0) { r.all.push(p); }
      });
      return r;
    });
  }

  /* --- Übernahme des bisherigen Stands -------------------------------------------- */

  function hasPathKeys() {
    var s = storage();
    return typeof s.keys === "function" && s.keys(BY_PATH).length > 0;
  }

  /* Ist einer der Pfade erledigt, gilt die Kennung als erledigt; die Schlüssel der Pfade gehen. */
  function adopt(kennung, r) {
    var s = storage();
    var alt = r.all.filter(function (p) { return s.get(PREFIX + p) !== null; });
    if (!alt.length) { return; }
    var vorher = state(r.here, kennung);
    if (!touched[kennung] && alt.some(function (p) { return marked(PREFIX + p); })) { s.set(BY_ID + kennung, true); }
    alt.forEach(function (p) { s.remove(PREFIX + p); });
    var nachher = state(r.here, kennung);
    if (vorher !== nachher) { announce(r.here, kennung, nachher); }
  }

  /* Einmal nach dem Laden: alle Kennungen, die die Seite kennt – wenn überhaupt ein alter
     Schlüssel liegt. Ein Seitenverzeichnis, alle Fragen danach ohne Netz. */
  function adoptKnown() {
    if (!hasPathKeys()) { return; }
    var kennungen = {};
    var c = current();
    if (c) { kennungen[c.pageId] = true; }
    [known, links()].forEach(function (m) { Object.keys(m).forEach(function (p) { kennungen[m[p]] = true; }); });
    Object.keys(kennungen).forEach(function (kennung) {
      variants(kennung).then(function (r) { adopt(kennung, r); });
    });
  }

  function icon(name, klasse) {
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", klasse || "skr-didaktikon-done-icon");
    ICONS[name].forEach(function (d) {
      var p = document.createElementNS(SVG, "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    });
    return svg;
  }

  ext.register("didaktikon", function () {
    return {
      done: Object.freeze({ path: path, get: get, set: set, icon: icon }),
      donePages: Object.freeze({ add: add }),
    };
  });

  if (typeof window.skr.ready === "function") { window.skr.ready(adoptKnown); }
})();
