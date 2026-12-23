/* =============================================================================
   Skriptorium – Zustand der Seite in der Adresse (`skr.state`)
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach state-address.js (Form der Adresse) und
   state-open.js (Bausteine, die auf- und zugehen). Den Sprachwechsel mit Zustand trägt
   state-language.js.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var form = core.stateAddress, open = core.stateOpen;
  var decode = form.decode, encode = form.encode, wire = form.wire, given = form.given;
  var openPart = open.part;

  /* ==========================================================================
     ZUSTAND IN DER ADRESSE (`skr.state`)
     --------------------------------------------------------------------------
     EINE BEDIENUNG, DIE MAN NICHT WIEDERFINDET, IST EIN VERLUST. Wer einen Reiter
     wählt, einen Abschnitt aufklappt oder eine Musterlösung aufdeckt und die Seite
     neu lädt, steht sonst wieder am Anfang - und der QR-Code an der Wand zeigt auf
     ein anderes Bild als das, über das gerade gesprochen wird.

     WARUM EINE GEMEINSAME STELLE UND NICHT JE BAUSTEIN EINE: Es gibt genau EIN
     Fragment je Seite. Schreibt jeder Baustein für sich hinein, gewinnt der letzte
     Klick und löscht die anderen - genau das tat der Reiterstreifen, solange er
     `#«panel-id»` selbst setzte. Zustand ist deshalb eine Eigenschaft der SEITE,
     nicht des einzelnen Bausteins: Hier laufen alle zusammen, und die Adresse
     entsteht einmal aus allen Teilen.

     Die Form der Adresse und wie sie geschrieben wird, beschreibt state-address.js.

     FÜR EIGENE BAUSTEINE (Consumer des Themes) gibt es zwei Wege:

         skr.state.openable({ id, exclusive, isOpen, set })
             - alles, was auf- und zugeht, reiht sich in `open` ein.

         skr.state.register({ key, read, apply })
             - alles andere: ein gewählter Datensatz, eine Zoomstufe, ein Filter.
               `read` liefert den Wert (leer = Standard), `apply` stellt ihn her.

         skr.state.register({ key, list: true, read, apply })
             - mehrere Werte unter einem Schlüssel: `read` liefert ein Array,
               `apply` bekommt eines. In der Adresse steht jedes Element für
               sich kodiert, verbunden mit nacktem Komma: `aus=M%C3%BCller%2C%20GmbH,Acme`.

         skr.state.update()
             - nach jeder Bedienung aufrufen; schreibt die Adresse neu.

     GESCHRIEBEN WIRD NUR, WAS VOM DOKUMENT ABWEICHT. Der Ausgangszustand ist das
     Markup des Autors; solange niemand etwas anfasst, bleibt die Adresse sauber.
     Umgekehrt gilt: Steht der Schlüssel in der Adresse, ist er die Wahrheit - auch
     leer (`open=`) bedeutet dann "alles zu", sonst ließe sich ein geschlossener
     Standard-Aufklapper nicht ausdrücken.

     LAYOUTS MIT EIGENEN FRAGMENTEN DELEGIEREN IHREN TEIL. Meldet ein Layout
     Fragmente an, die erst im Browser entstehen (`fragments`, etwa `#/3` der
     Präsentation), schreibt es sie nicht selbst, sondern meldet sich hier an:

         skr.state.layout({ read, apply })
             - `read` liefert den Teil des Layouts (`3`), `apply` stellt ihn her.

     Dann gehört ihm der Teil zwischen `#/` und `?` - an der Stelle, an der sonst
     die Sprungmarke steht -, den Bausteinen der Teil ab `?`: `#/3?open=a,b`. So
     bleibt es bei EINEM Schreiber, und keiner zerschießt dem anderen seinen Teil.
     Ein Layout, das Fragmente anmeldet, ohne sich anzumelden, behält das Fragment
     für sich allein: Dort hält diese Stelle still.
     ========================================================================== */

  var parts = [];        /* {key, read, apply, standard} */
  var owner = null;     /* das Layout, dem der Teil vor `?` gehört: {read, apply} */
  var ready = false;    /* erst nach dem ersten `apply()` wird geschrieben */
  var applying = false;
  var early = 0;        /* Zahl der Bausteine, die bis `ready()` angemeldet waren */
  var registrations = 0;      /* Zahl der Anmeldungen (Bausteine, Schlüssel, Layout) */
  var lastRegistration = 0;   /* performance.now() der letzten Anmeldung */

  /* Eine Anmeldung zählen – für `_registered()`. */
  function noted() {
    registrations += 1;
    lastRegistration = (window.performance && window.performance.now) ? window.performance.now() : 0;
  }

  /* Was das Layout liefert, steht genau so in der Adresse; leer heißt: kein Teil. */
  function ownerPath() {
    var value;
    try { value = owner.read(); } catch (e) { return ""; }
    return (value === null || value === undefined) ? "" : String(value);
  }

  /* Den Teil des Layouts herstellen - VOR den Bausteinen, denn die stehen womöglich
     auf einer Folie oder in einem Schritt, den erst das Layout herstellt. */
  function applyOwner() {
    if (!owner) { return; }
    var path = address().path;
    if (!path) { return; }
    try { owner.apply(path); } catch (e) { /* ein Layout darf scheitern */ }
  }

  /* Sprungmarke, Teil des Layouts und Werte der Adresse (state-address.js). */
  function address() { return form.parse(!!owner); }

  /* Je Schlüssel, der vom Ausgangszustand abweicht, sein Wert - schon kodiert. */
  function valuesNow() {
    var values = {};
    parts.forEach(function (t) {
      var value;
      try { value = wire(t, t.read()); } catch (e) { return; }
      if (value === null) { return; }
      if (value !== t.standard) { values[t.key] = value; }
    });
    return values;
  }

  function writeState() {
    /* WAEHREND DES HERSTELLENS WIRD NICHT GESCHRIEBEN. `<details>` meldet sein
       `toggle` verzögert; ein Baustein, der beim Anwenden aufgeht, ruft also
       `update()` in dem Moment, in dem die halbe Seite hergestellt ist. Wer
       dann schreibt, überschreibt die Adresse mit einem Zwischenstand - und
       der Rest der Liste ist danach weg. */
    if (!ready || applying || (!owner && form.foreignFragment())) { return; }
    var now = address();
    var values = valuesNow();
    /* Mit Layout steht vorn sein Teil, sonst die Sprungmarke. */
    var head = owner ? form.encodePath(ownerPath()) : encode(now.anchor);
    form.replace(form.compose(head, values, !!owner));
  }

  /* NUR DER TEIL DES LAYOUTS, der Rest ab `?` bleibt, wie er dasteht: Ein Baustein,
     der sich erst später anmeldet, fände seinen Wert sonst nicht mehr vor. */
  function writeOwner() {
    if (!owner || !ready) { return; }
    form.replace(form.ownerHash(ownerPath()));
  }

  /* NUR SCHLÜSSEL, DIE DASTEHEN, werden angewendet. Ein fehlender Schlüssel ist
     keine Aussage "alles zu", sondern gar keine - sonst schlösse der erste
     Seitenaufruf jeden Abschnitt, den der Autor offen geschrieben hat. */
  function apply() {
    applying = true;
    window.setTimeout(function () { applying = false; }, 0);
    applyOwner();
    var now = address();
    parts.forEach(function (t) {
      if (!Object.prototype.hasOwnProperty.call(now.values, t.key)) { return; }
      try { t.apply(given(t, now)); } catch (e) { /* ein Baustein darf scheitern */ }
    });
  }

  /* Bei `#/…` springt der Browser nicht von selbst - und er könnte es auch gar
     nicht: Das Ziel steckt womöglich in einem Bereich, der erst durch den
     Zustand aufgeht. Deshalb erst anwenden, dann springen. */
  function jump() {
    var raw = location.hash || "";
    if (raw.slice(0, 2) !== "#/" || owner) { return; }
    var anchor = address().anchor;
    if (!anchor) { return; }
    var target = document.getElementById(anchor);
    if (target) { target.scrollIntoView(); }
  }

  /* SPAETE ANMELDUNG. Dieses Skript läuft mit `defer` und damit VOR
     `DOMContentLoaded` - ein Inline-Skript einer Seite, das auf dieses Ereignis
     wartet (der übliche Weg), meldet sich also erst NACH `restore()`. Ohne
     Nachtrag bekäme es seinen Zustand nie: Die Adresse trägt ihn, und niemand
     liest ihn mehr. Deshalb wird er hier sofort nachgereicht, sobald sich jemand
     anmeldet. Anmelden darf damit jederzeit passieren - das ist die Zusage an
     eigene Bausteine, und ohne sie müsste jeder Aufrufer die Reihenfolge des
     Themes kennen. */
  function backfill(t) {
    if (!ready) { return; }   /* vor dem ersten `restore()` erledigt das `apply()` */
    var now = address();
    if (!Object.prototype.hasOwnProperty.call(now.values, t.key)) { return; }
    applying = true;
    window.setTimeout(function () { applying = false; }, 0);
    try { t.apply(given(t, now)); } catch (e) { /* ein Baustein darf scheitern */ }
  }

  var api = {
    /* Ein Baustein, der auf- und zugeht. `id` ist die ID des Elements, das in
       der Adresse steht - sie muss auf der Seite eindeutig sein. */
    openable: function (o) {
      if (!o || !o.id) { return; }
      open.add(o);
      noted();
      if (parts.indexOf(openPart) === -1) {
        openPart.standard = "";
        parts.push(openPart);
      }
      /* Der Ausgangszustand wächst mit jedem Baustein, der sich anmeldet -
         deshalb nach jeder Anmeldung neu bestimmt. */
      openPart.standard = encode(open.openDefault());
      backfill(openPart);
    },
    /* Alles, was kein Auf und Zu ist: ein gewählter Datensatz, eine Zoomstufe,
       ein Filter. `read()` liefert den aktuellen Wert, `apply(value)` stellt ihn
       her; was `read()` beim Anmelden liefert, gilt als Standard und steht
       deshalb nicht in der Adresse. Mit `list: true` sind beide Werte Arrays. */
    register: function (t) {
      if (!t || !t.key || typeof t.read !== "function" || typeof t.apply !== "function") { return; }
      var value;
      try { value = wire(t, t.read()); } catch (e) { value = null; }
      t.standard = value === null ? "" : value;
      parts.push(t);
      noted();
      backfill(t);
    },
    /* Das Layout, dem der Teil des Fragments vor `?` gehört (`#/3?…`). Höchstens
       eines je Seite. Sein Teil wird sofort hergestellt - das Layout soll nicht
       erst mit der ersten Folie aufbauen und dann springen. */
    layout: function (o) {
      if (!o || typeof o.read !== "function" || typeof o.apply !== "function") { return; }
      if (owner) {
        if (window.console) { window.console.warn("skr.state.layout: an dieser Seite hat sich schon ein Layout angemeldet"); }
        return;
      }
      owner = o;
      noted();
      applyOwner();
    },
    /* Nach jeder Bedienung aufrufen - Bausteine wie Layouts. */
    update: writeState,
    /* Die Sprungmarke der Adresse - für Bausteine, die tiefe Verweise auf
       Inhalte in sich selbst auflösen müssen. Gehört der Teil einem Layout, leer. */
    anchor: function () { return address().anchor; },
    /* Zustand aus der Adresse herstellen. Ruft das Theme selbst auf: einmal nach
       dem Aufbau der Seite und bei jedem `hashchange`. */
    restore: function () {
      apply();
      jump();
      /* MIT LAYOUT STEHT SEIN TEIL IMMER DA (`#/1` schon beim Laden, `#/99` wird
         zur letzten Folie). Erst nach dem Herstellen: Bis dahin ist nicht klar,
         wo das Layout steht. */
      if (owner) { window.setTimeout(writeOwner, 0); }
    },
    /* Ab hier darf geschrieben werden (nach dem ersten Herstellen). */
    ready: function () { ready = true; early = open.all().length; }
  };

  /* Die Bausteine, die bis `ready()` angemeldet waren – für den Sprachwechsel (state-language.js). */
  function counted() { var all = open.all(); return all.slice(0, ready ? early : all.length); }

  /* INTERN, NACH EINEM AUSTAUSCH: Anmeldungen des Kerns, deren Element (`el`) nicht mehr im
     Dokument steht, fallen weg (state-open.js). */
  Object.defineProperty(api, "_prune", {
    enumerable: false,
    value: function () { open.prune(); }
  });

  /* INTERN, FÜR DIE VERWEISPRÜFUNG (checks/link-states.mjs), NICHT TEIL DER CLIENT-API –
     darum nicht aufzählbar. Was die Seite bis jetzt angemeldet hat: Schlüssel, Kennungen
     in `open`, ob ein Layout den Teil vor `?` führt, die Zahl der Anmeldungen und wie
     lange die letzte her ist (ms). Daran erkennt die Prüfung, wann die Seite ruhig ist. */
  Object.defineProperty(api, "_registered", {
    enumerable: false,
    value: function () {
      var now = (window.performance && window.performance.now) ? window.performance.now() : 0;
      return {
        ready: ready,
        layout: !!owner,
        keys: parts.map(function (t) { return t.key; }),
        open: open.all().map(function (o) { return o.id; }),
        count: registrations,
        since: now - lastRegistration
      };
    }
  });

  /* Am Namensraum `skr` (skr.js): für Seiten und Extensions, unabhängig von client_api. */
  core.toSkr("state", api);

  /* DER ZUSTAND EINES `<details>` IN DER ADRESSE: lesbare ID, Anmeldung, Meldung bei jedem
     Wechsel. Nicht exklusiv: Mehrere dürfen offen sein. Abgemeldetes bleibt, wie es ist. */
  function trackDetails(details, prefix, index) {
    if (core.withoutState(details)) return;
    var summary = details.querySelector(":scope > summary");
    core.assignId(details, summary ? summary.textContent : "", prefix, index);
    api.openable({
      id: details.id,
      el: details,
      isOpen: function () { return details.open; },
      set: function (opened) { details.open = opened; }
    });
    details.addEventListener("toggle", function () { api.update(); });
  }

  Object.assign(core, {
    trackDetails: trackDetails,
    stateParts: {
      address: address, decode: decode, encode: encode, counted: counted,
      disclosures: function () { return open.all(); },
      hasLayout: function () { return !!owner; }
    }
  });
})();
