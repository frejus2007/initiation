/* PIGHACK — page « Parcours & défis », alimentée par l'API. */
(function () {
  "use strict";
  var PH = window.PIGHACK;
  if (!PH) return;

  function shortLabel(title) {
    return String(title).replace(/^Section\s*\d+\s*[—–-]\s*/, "").trim().toUpperCase();
  }

  function sectionNumber(title) {
    var m = String(title).match(/Section\s*(\d+)/);
    return m ? m[1] : null;
  }

  function itemsHtml(sec, secStatus) {
    var num = sectionNumber(sec.title);
    var challenges = sec.items.filter(function (i) { return i.kind === "challenge"; });
    return sec.items.map(function (item) {
      var isChallenge = item.kind === "challenge";
      var state = PH.stateOf(item);
      var glyph = isChallenge
        ? (state === "done" ? "\u2713" : state === "current" ? "\u26a1" : state === "locked" ? "\ud83d\udd12" : "\u25cb")
        : "L";
      var label = isChallenge
        ? (num ? num + "." + (challenges.indexOf(item) + 1) + " \u2014 " + PH.esc(item.title) : PH.esc(item.title))
        : "Le\u00e7on \u2014 " + PH.esc(item.title);
      var pts = isChallenge
        ? '<span class="challenge-item-pts">' + item.points + " pts</span>"
        : '<span class="challenge-item-pts" style="color:var(--road-dim)">' + item.minutes + " min</span>";
      var active = state === "current" ? " active-item" : "";
      var style = state === "current" ? ' style="background:rgba(243,185,82,0.1);padding:6px 8px;border-radius:4px"' : "";
      return '<a class="stage-challenge-item' + active + '" href="' + PH.urlFor(item) + '"' + style + ">" +
        '<span class="challenge-item-left">' +
        '<span class="challenge-item-state ' + state + '">' + glyph + "</span>" +
        '<span class="challenge-item-name">' + (state === "current" ? "<strong>" + label + "</strong> (en cours)" : label) + "</span>" +
        "</span>" + pts + "</a>";
    }).join("");
  }

  function stageHtml(sec) {
    var status = PH.sectionState(sec);
    var st = PH.statuses[status];
    var levels = sec.items.filter(function (i) { return i.kind === "challenge"; })
      .map(function (i) { return i.level; });
    var uniq = levels.filter(function (v, i) { return levels.indexOf(v) === i; });
    var numLabel = "ÉTAPE " + String(sec.index).padStart(2, "0") + " <b>/</b> " + PH.esc(shortLabel(sec.title));
    var markerLabel = "Étape " + String(sec.index).padStart(2, "0") + " \u2014 " + PH.esc(sec.title);

    var footMiddle = sec.points
      ? "<span><b>Total :</b> " + sec.points + " pts</span>"
      : "<span><b>Contenu :</b> " + sec.lessons.length + " le\u00e7on" + (sec.lessons.length > 1 ? "s" : "") + "</span>";
    var levelTxt = uniq.length ? "<span><b>Niveau :</b> " + PH.esc(uniq.join(" / ")) + "</span>" : "";
    var first = sec.items[0];
    var action = "";
    if (status === "current") {
      action = '<a class="btn btn-stage-current btn-sm" href="' + PH.urlFor(first) + '">Continuer l\u2019\u00e9tape (' + String(sec.index).padStart(2, "0") + ') \u2192</a>';
    } else if (status === "done") {
      action = '<a class="btn btn-outline btn-sm" href="' + PH.urlFor(first) + '">Revoir l\u2019\u00e9tape \u2192</a>';
    } else if (status === "ready") {
      action = '<a class="btn btn-outline btn-sm" href="' + PH.urlFor(first) + '">Commencer l\u2019\u00e9tape \u2192</a>';
    } else {
      action = '<span class="small muted">S\u2019ouvre apr\u00e8s l\u2019\u00e9tape pr\u00e9c\u00e9dente</span>';
    }

    return '<div class="roadmap-stage stage-' + status + '" id="etape-' + sec.index + '">' +
      '<div class="roadmap-marker" aria-label="' + markerLabel + '">' + PH.icon(sec.icon) +
      (status === "done" ? '<div class="stage-done-badge" title="Étape validée">\u2713</div>' : "") +
      "</div>" +
      '<article class="roadmap-card">' +
      (status === "current" ? '<div class="you-are-here-pill"><i></i> VOUS ÊTES ICI</div>' : "") +
      '<div class="roadmap-card-header">' +
      '<span class="stage-number">' + numLabel + "</span>" +
      '<span class="stage-status-tag ' + st.tag + '">' + st.label + "</span>" +
      "</div>" +
      '<h3 class="roadmap-card-title">' + PH.esc(sec.title) + "</h3>" +
      '<p class="roadmap-card-desc">' + PH.esc(sec.desc) + "</p>" +
      '<div class="stage-challenges-list">' + itemsHtml(sec, status) + "</div>" +
      '<div class="roadmap-card-foot">' +
      '<div class="roadmap-card-meta">' + footMiddle + levelTxt +
      "<span><b>Temps :</b> ~" + sec.minutes + " min</span></div>" +
      action +
      "</div>" +
      "</article></div>";
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  PH.load().then(function () {
    var d = PH.data();
    var sections = d.sections || [];
    var list = document.getElementById("roadmap-stage-list");
    if (!list) return;
    list.innerHTML = sections.map(stageHtml).join("");

    var total = sections.length;
    var done = sections.filter(function (s) { return PH.sectionState(s) === "done"; }).length;
    var pct = total ? Math.round((done / total) * 100) : 0;

    setText("learning-count-done", String(done).padStart(2, "0"));
    setText("learning-count-total", "/ " + String(total).padStart(2, "0"));
    setText("progression-label", done + " étape" + (done > 1 ? "s" : "") + " franchie" + (done > 1 ? "s" : "") + " sur " + total + " (" + pct + "%)");
    var bar = document.getElementById("progression-bar");
    if (bar) bar.style.width = pct + "%";
    var track = document.getElementById("roadmap-track-progress");
    if (track) track.style.height = Math.max(4, Math.round(((done + 0.5) / (total || 1)) * 100)) + "%";

    var activeSec = PH.currentSection();
    var activeIdx = activeSec ? activeSec.index : 1;
    setText("roadmap-active-label", "\u25cf ÉTAPE ACTIVE : ÉTAPE " + String(activeIdx).padStart(2, "0"));
    setText("roadmap-tag", (d.meta.counts.challenges || 0) + " DÉFIS · " + total + " ÉTAPES");
  }).catch(function (err) {
    var list = document.getElementById("roadmap-stage-list");
    if (list) list.innerHTML = '<p class="small muted">Catalogue indisponible : ' + PH.esc(err.message) + "</p>";
  });
})();
