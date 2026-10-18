/* PIGHACK — fiche défi depuis l'API, soumission de flag côté serveur. */
(function () {
  "use strict";
  var PH = window.PIGHACK;
  if (!PH) return;

  function put(id, html) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }
  function text(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  PH.load().then(function () {
    var challenge = PH.selected("challenge");
    if (!challenge) return;

    var levelLabel = "Niveau " + String(challenge.level || "N1").replace(/^N/, "");

    document.title = challenge.title + " — Défi — PIGHACK";
    text("crumb-title", challenge.title);
    text("head-title", challenge.title);
    put("head-meta", '<span class="chip chip-cat">' + PH.esc(challenge.category) + "</span>" +
      '<span class="level ' + PH.levelClass(challenge.level) + '">' + PH.esc(levelLabel) + "</span>" +
      '<span class="small muted strong">' + challenge.points + " points</span>");

    put("mission-body",
      "<p><strong>Votre objectif :</strong> " + PH.esc(challenge.objective) + "</p>" +
      (challenge.scenario ? "<p>" + PH.md(challenge.scenario) + "</p>" : ""));

    var consignes = "<p>" + PH.md(challenge.instructions) + "</p>";
    if (challenge.environment) consignes += '<p class="small muted">' + PH.esc(challenge.environment) + "</p>";
    if (challenge.materials && challenge.materials.length) {
      consignes += '<h3 class="small strong" style="margin:14px 0 6px">Fichiers de l\u2019exercice</h3><ul class="small" style="margin:0;padding-left:1.2em">';
      challenge.materials.forEach(function (m) {
        consignes += '<li>' + (m.url
          ? '<a href="' + PH.esc(m.url) + '" target="_blank" rel="noopener noreferrer">' + PH.esc(m.name || "fichier") + "</a>"
          : PH.esc(m.name || "fichier")) +
          ' <span class="muted">(' + PH.esc(m.kind || "download") + ")</span></li>";
      });
      consignes += "</ul>";
    }
    if (challenge.expected_submission) {
      consignes += '<p class="small muted" style="margin-top:12px">Soumission attendue : ' + PH.esc(challenge.expected_submission) + "</p>";
    }
    put("consignes-body", consignes);

    if (challenge.hints && challenge.hints.length) {
      put("hints-list", challenge.hints.map(function (h) {
        return '<details class="hint"><summary>Indice ' + h.order + (h.cost ? " \u2014 co\u00fbt " + h.cost + " pts" : "") + "</summary>" +
          '<div class="hint-body">' + PH.md(h.content) + "</div></details>";
      }).join(""));
    } else {
      put("hints-list", '<p class="small muted" style="margin:0">Aucun indice pour ce défi : la documentation et les outils standards suffisent.</p>');
    }

    put("solution-body", '<p class="small muted" style="margin-bottom:0">La solution s\u2019affiche apr\u00e8s validation de votre flag.</p>');

    put("meta-points", "+" + challenge.points + " pts");
    put("meta-difficulty", PH.esc(levelLabel) + " \u00b7 " + PH.esc(challenge.category));
    put("meta-duration", "~" + challenge.minutes + " min");
    put("source-note", "PIGHACK \u00b7 parcours d\u2019initiation.");

    var section = null, list = [], index = -1;
    (PH.data().sections || []).forEach(function (s) {
      if (s.title === challenge.section) { section = s; list = s.items; }
    });
    index = list.indexOf(challenge);
    if (section) {
      var prev = list[index - 1], next = list[index + 1];
      var nav = document.getElementById("defi-nav");
      if (nav) {
        nav.innerHTML =
          (prev ? '<a class="btn btn-outline btn-sm" href="' + PH.urlFor(prev) + '">\u2190 ' + PH.esc(prev.title) + "</a>" : '<span class="small muted">Début de la section</span>') +
          '<span class="small muted strong">' + PH.esc(section.title) + "</span>" +
          (next ? '<a class="btn btn-outline btn-sm" href="' + PH.urlFor(next) + '">' + PH.esc(next.title) + " \u2192</a>" : '<span class="small muted">Fin de la section</span>');
        nav.hidden = false;
      }
    }

    var form = document.getElementById("flag-form");
    if (!form) return;
    var input = document.getElementById("flag-input");
    var ok = document.getElementById("flag-ok");
    var bad = document.getElementById("flag-bad");
    var hint = document.getElementById("flag-hint");

    function revealSolved() {
      var panel = document.getElementById("solution-panel");
      var lockedMsg = document.getElementById("solution-locked-body");
      var status = document.getElementById("solution-status");
      if (panel) panel.classList.add("is-revealed");
      if (lockedMsg) lockedMsg.innerHTML = "<p>D\u00e9fi valid\u00e9. Les points ont \u00e9t\u00e9 comptabilis\u00e9s sur votre compte.</p>";
      if (status) {
        status.className = "status st-done";
        status.innerHTML = '<svg class="ico ico-sm" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"></polyline></svg> Débloquée';
      }
    }

    if (PH.isSolved(challenge.id)) revealSolved();

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var value = (input.value || "").trim();
      if (!value) return;
      var submitBtn = form.querySelector('button[type="submit"], button:not([type])');
      if (submitBtn) submitBtn.disabled = true;

      window.PigHackAPI.request("POST", "/challenges/" + encodeURIComponent(challenge.id) + "/submit", { flag: value })
        .then(function (res) {
          ok.classList.toggle("is-visible", !!res.success);
          bad.classList.toggle("is-visible", !res.success);
          if (res.success) revealSolved();
          if (bad && !res.success && bad.querySelector(".small")) {
            bad.querySelector(".small").textContent = res.message || "Flag incorrect.";
          }
          if (hint && hint.querySelector(".small")) {
            hint.querySelector(".small").innerHTML = res.success
              ? PH.esc(res.message || "Défi validé.")
              : "Format attendu : <code>PGH{...}</code>";
          }
        })
        .catch(function (err) {
          bad.classList.add("is-visible");
          if (bad.querySelector(".small")) bad.querySelector(".small").textContent = err.message;
        })
        .finally(function () {
          if (submitBtn) submitBtn.disabled = false;
        });
    });
  }).catch(function (err) {
    put("mission-body", '<p class="small muted">Défi indisponible : ' + PH.esc(err.message) + "</p>");
  });
})();
