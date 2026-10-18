/* PIGHACK — classement public alimenté par /api/v1/users/scoreboard. */
(function () {
  "use strict";
  var PH = window.PIGHACK;
  var API = window.PigHackAPI;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n) { return String(n || 0).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f"); }

  function fillPodium(podium, board) {
    if (!podium) return;
    var top = board.slice(0, 3);
    var cards = podium.querySelectorAll(".podium-card");
    /* DOM order = 2e, 1er, 3e */
    var slots = [1, 0, 2];
    var medals = ["1re", "2e", "3e"];
    slots.forEach(function (rank, i) {
      var card = cards[i];
      if (!card) return;
      var p = top[rank];
      var nameEl = card.querySelector(".podium-name");
      var ptsEl = card.querySelector(".podium-points");
      var subEl = card.querySelector(".small");
      var rankEl = card.querySelector(".podium-rank");
      if (rankEl) rankEl.textContent = medals[rank] + " place";
      if (nameEl) nameEl.textContent = p ? p.username : "\u2014";
      if (ptsEl) ptsEl.textContent = p ? fmt(p.points) + " pts" : "0 pt";
      if (subEl) subEl.textContent = p
        ? p.solved_count + " d\u00e9fi" + (p.solved_count > 1 ? "s" : "") + " r\u00e9solu" + (p.solved_count > 1 ? "s" : "")
        : "En attente";
    });
  }

  function fillTable(tbody, board, me) {
    if (!tbody) return;
    if (!board.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="muted small">Aucun participant class\u00e9 pour le moment.</td></tr>';
      return;
    }
    var rows = board.map(function (p, i) {
      var mine = me && p.id === me.id;
      return '<tr' + (mine ? ' class="lb-current-user"' : "") + ">" +
        '<td class="strong"' + (mine ? ' style="color:var(--brand)"' : "") + ">" + (i + 1) + "</td>" +
        "<td" + (mine ? ' class="strong"' : "") + ">" + esc(p.username) +
        (mine ? ' <span class="badge" style="margin-left:8px;background:var(--brand-soft);color:var(--brand)">Vous</span>' : "") +
        "</td>" +
        '<td class="num muted">' + p.solved_count + "</td>" +
        '<td class="num' + (mine ? ' strong" style="color:var(--brand)' : '" class="strong') + '">' + fmt(p.points) + "</td></tr>";
    });
    tbody.innerHTML = rows.join("");
  }

  API.scoreboard().then(function (board) {
    var me = API.user();
    fillPodium(document.querySelector(".podium"), board);
    fillTable(document.querySelector(".table tbody"), board, me);
    /* Ligne "vous" du bas : position réelle */
    if (me) {
      var idx = -1;
      for (var i = 0; i < board.length; i++) {
        if (board[i].id === me.id) { idx = i; break; }
      }
      var foot = document.getElementById("lb-current-row");
      if (foot) {
        if (idx < 0) { foot.hidden = true; }
        else {
          foot.hidden = false;
          var cells = foot.querySelectorAll("td");
          if (cells[0]) cells[0].textContent = idx + 1;
          if (cells[1]) cells[1].innerHTML = esc(board[idx].username) +
            ' <span class="badge" style="margin-left:8px;background:var(--brand-soft);color:var(--brand)">Vous</span>';
          if (cells[2]) cells[2].textContent = board[idx].solved_count;
          if (cells[3]) cells[3].textContent = fmt(board[idx].points);
        }
      }
    }
  }).catch(function (err) {
    var tbody = document.querySelector(".table tbody");
    if (tbody) tbody.innerHTML = '<tr><td colspan="4" class="muted small">Classement indisponible : ' + esc(err.message) + "</td></tr>";
  });
})();
