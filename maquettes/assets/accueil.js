/* PIGHACK — salle de briefing (index.html), alimentée par l'API. */
(function () {
  "use strict";
  var PH = window.PIGHACK;
  if (!PH) return;

  function text(id, value) { var el = document.getElementById(id); if (el) el.textContent = value; }
  function html(id, value) { var el = document.getElementById(id); if (el) el.innerHTML = value; }

  PH.load().then(function () {
    var counts = PH.data().meta.counts || {};
    var section = PH.currentSection();
    var item = PH.currentItem();

    html("dispatch-kicker", "SALLE DE BRIEFING <b>·</b> " + (counts.challenges || 0) + " DÉFIS · " + (counts.sections || 0) + " SECTIONS");

    if (item) {
      var isLesson = item.kind === "lesson";
      var idx = 1;
      if (section) {
        var pos = section.items.indexOf(item);
        idx = pos >= 0 ? pos + 1 : 1;
      }

      text("dispatch-state-label", isLesson ? "LEÇON EN COURS" : "DÉFI EN COURS");
      text("dispatch-meta-cat", String(item.category || (section ? section.title : "")).toUpperCase());
      text("dispatch-meta-level", isLesson ? "LECTURE" : String(item.level || "").toUpperCase());
      html("feature-index", String(idx).padStart(2, "0"));
      html("feature-title", PH.esc(item.title));
      text("feature-side-label", isLesson ? "LEÇON" : "DOSSIER");
      html("feature-side-number", String(idx).padStart(2, "0") + "<span>/" + String(section ? section.items.length : 0).padStart(2, "0") + "</span>");
      html("feature-side-category", PH.esc(section ? section.short || section.title : ""));
      text("feature-side-coord", isLesson ? "LECTURE" : "POINTS " + item.points);
      html("dispatch-score", isLesson ? "LECTURE" : item.points + " <small>PTS</small>");

      var link = document.getElementById("feature-link");
      if (link) {
        link.setAttribute("href", PH.urlFor(item));
        var label = document.getElementById("feature-link-label");
        if (label) label.textContent = isLesson ? "Lire la leçon" : "Reprendre l’opération";
      }
    }

    var upcoming = PH.upcoming(3);
    var list = document.getElementById("dispatch-list");
    if (list && upcoming.length) {
      list.innerHTML = upcoming.map(function (it) {
        var isLesson = it.kind === "lesson";
        var meta = isLesson ? "LECTURE" : String(it.category || "").toUpperCase();
        var right = isLesson
          ? '<span class="mission-row-status"><i aria-hidden="true"></i> LECTURE</span>'
          : '<span class="mission-row-points">' + it.points + " <small>PTS</small></span>" +
            '<span class="mission-row-status"><i aria-hidden="true"></i> DISPONIBLE</span>';
        return '<a class="mission-row mission-available" href="' + PH.urlFor(it) + '">' +
          '<span class="mission-row-index">' + String(it.order || it.challenge_order || 1).padStart(2, "0") + "</span>" +
          '<span class="mission-row-main"><span class="mission-row-meta"><b>' + PH.esc(meta) + "</b><i></i> " +
          PH.esc(section ? section.short || "" : "") + '</span><strong>' + PH.esc(it.title) + "</strong></span>" +
          right + '<span class="mission-row-arrow" aria-hidden="true">↗</span></a>';
      }).join("");
      text("dispatch-list-count", "01 — " + String(upcoming.length).padStart(2, "0") + " · " + upcoming.length + " ÉLÉMENTS À VENIR");
    }
  }).catch(function (err) {
    var list = document.getElementById("dispatch-list");
    if (list) list.innerHTML = '<p class="small muted">Catalogue indisponible : ' + PH.esc(err.message) + "</p>";
  });
})();
