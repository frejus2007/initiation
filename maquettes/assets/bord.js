/* PIGHACK — tableau de bord, alimenté par l'API (stats réelles). */
(function () {
  "use strict";
  var PH = window.PIGHACK;
  if (!PH) return;

  function text(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function html(id, v) { var el = document.getElementById(id); if (el) el.innerHTML = v; }

  PH.load().then(function () {
    var counts = PH.data().meta.counts || {};
    var section = PH.currentSection();
    var item = PH.currentItem();
    var stats = PH.stats() || { points: 0, solved_count: 0 };
    var secIndex = section ? section.index : 0;
    var totalSec = counts.sections || 1;

    if (item) {
      var link = document.getElementById("bord-resume-link");
      if (link) link.setAttribute("href", PH.urlFor(item));
      text("bord-resume-label", "Reprendre : " + item.title);
    }

    var doneChallenges = stats.solved_count || 0;
    text("bord-done-count", String(doneChallenges));
    text("bord-done-total", "/ " + (counts.challenges || 0));
    text("bord-done-pct", Math.round((doneChallenges / (counts.challenges || 1)) * 100) + "% du catalogue");

    var pointsEls = document.querySelectorAll("[data-stats-points]");
    pointsEls.forEach(function (el) { el.textContent = (stats.points || 0) + " pts"; });

    text("bord-path-sub", "Étape " + secIndex + " sur " + totalSec + " — " + (counts.challenges || 0) + " défis au total");
    var pctPath = Math.round((secIndex / totalSec) * 100);
    text("bord-path-pct", pctPath + " %");
    var bar = document.getElementById("bord-path-bar");
    if (bar) bar.style.width = pctPath + "%";
    text("bord-last-label", item ? "Reprendre : " + item.title : "Aucun module en cours");

    var recos = PH.upcoming(4).filter(function (i) { return i.kind === "challenge"; }).slice(0, 2);
    var grid = document.getElementById("bord-recos");
    if (grid) {
      grid.innerHTML = recos.map(function (c) {
        return '<div class="card"><div>' +
          '<div class="card-meta"><span class="chip chip-cat">' + PH.esc(c.category) + "</span>" +
          '<span class="level ' + PH.levelClass(c.level) + '">Niveau ' + String(c.level || "N1").replace(/^N/, "") + "</span></div>" +
          '<h3 class="card-title">' + PH.esc(c.title) + "</h3>" +
          '<p class="card-desc">' + PH.esc(c.objective || "") + "</p></div>" +
          '<div class="card-foot"><span class="small muted strong">' + c.points + " pts</span>" +
          '<a class="btn btn-outline btn-sm" href="' + PH.urlFor(c) + '">Accéder</a></div></div>';
      }).join("") || '<p class="small muted">Terminez le parcours pour voir les prochaines recommandations.</p>';
    }

    var hist = document.getElementById("bord-history");
    if (hist) {
      var recent = (section ? section.items : []).slice(0, 4);
      hist.innerHTML = recent.map(function (it) {
        var done = it.kind === "challenge" ? PH.isSolved(it.id) : PH.stateOf(it) === "done";
        var inProgress = !done && item && it.id === item.id;
        return "<tr><td class=\"small muted\">" + (it.kind === "lesson" ? "Leçon" : "Défi") + "</td>" +
          '<td class="strong">' + PH.esc(it.title) + "</td>" +
          "<td>" + (done
            ? '<span class="status st-done">Validé</span>'
            : inProgress
              ? '<span class="status st-progress">En cours</span>'
              : '<span class="status st-draft">À venir</span>') + "</td>" +
          '<td class="num ' + (done ? "strong" : "muted") + '"' + (done ? ' style="color:var(--success)"' : "") + ">" +
          (done && it.points ? "+" + it.points : "—") + "</td></tr>";
      }).join("") || '<tr><td colspan="4" class="muted small">Aucune activité dans cette étape.</td></tr>';
    }
  }).catch(function () {});
})();
