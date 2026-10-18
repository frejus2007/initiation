/* PIGHACK — rendu d'une leçon depuis l'API (?id=...). */
(function () {
  "use strict";
  var PH = window.PIGHACK;
  if (!PH) return;

  function text(id, value) { var el = document.getElementById(id); if (el) el.textContent = value; }
  function put(id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; }

  PH.load().then(function () {
    var lesson = PH.selected("lesson");
    if (!lesson) return;

    var sections = PH.data().sections || [];
    var flat = [];
    sections.forEach(function (s) { s.items.forEach(function (i) { flat.push(i); }); });
    var index = flat.indexOf(lesson);
    var total = flat.length;
    var position = index + 1;

    var section = null;
    sections.forEach(function (s) { if (s.title === lesson.section) section = s; });

    document.title = lesson.title + " — Leçon — PIGHACK";
    text("crumb-title", lesson.title);
    text("head-title", lesson.title);
    put("head-meta",
      '<span class="chip chip-cat">Le\u00e7on</span>' +
      (section ? '<span class="chip chip-cat">' + PH.esc(section.short || section.title) + "</span>" : "") +
      '<span class="small muted strong">' + lesson.minutes + " min de lecture</span>");

    put("lesson-content", PH.md(lesson.content));
    put("lesson-note", "Leçon du parcours <strong>" + PH.esc(section ? section.title : "") + "</strong>.");

    text("side-position", "Module " + position + " sur " + total);
    var pct = total ? Math.round((position / total) * 100) : 0;
    var bar = document.getElementById("side-bar");
    if (bar) bar.style.width = pct + "%";
    if (section) {
      text("side-section", section.title);
      var inSec = section.items.indexOf(lesson) + 1;
      text("side-section-count", inSec + " / " + section.items.length + " dans cette section");
    }

    var prev = flat[index - 1], next = flat[index + 1];
    var nav = document.getElementById("lesson-nav");
    if (nav) {
      nav.innerHTML =
        (prev ? '<a class="btn btn-outline btn-sm" href="' + PH.urlFor(prev) + '">\u2190 ' + PH.esc(prev.title) + "</a>" : '<span class="small muted">Début du parcours</span>') +
        '<span class="small muted strong">' + (section ? PH.esc(section.title) : "") + "</span>" +
        (next ? '<a class="btn btn-primary btn-sm" href="' + PH.urlFor(next) + '">' + PH.esc(next.title) + " \u2192</a>" : '<span class="small muted">Fin du parcours</span>');
    }
  }).catch(function (err) {
    put("lesson-content", '<p class="small muted">Leçon indisponible : ' + PH.esc(err.message) + "</p>");
  });
})();
