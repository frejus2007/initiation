/* PIGHACK — couche partagée : chargement du catalogue depuis l'API,
   progression réelle, et petites fonctions de rendu. */
(function (global) {
  "use strict";

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function md(text) {
    if (!text) return "";
    var lines = String(text).replace(/\r\n?/g, "\n").split("\n");
    var out = [];
    var list = null;

    function closeList() {
      if (list) { out.push("</" + list + ">"); list = null; }
    }

    function inline(s) {
      s = esc(s);
      var codes = [];
      s = s.replace(/`([^`]+)`/g, function (_, code) {
        codes.push(code);
        return "\u0000" + (codes.length - 1) + "\u0000";
      });
      s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,
        '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
      s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
      s = s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return "<code>" + codes[i] + "</code>"; });
      return s;
    }

    lines.forEach(function (raw) {
      var line = raw.replace(/\s+$/, "");
      var bullet = line.match(/^\s*[-*]\s+(.*)$/);
      if (bullet) {
        if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; }
        out.push("<li>" + inline(bullet[1]) + "</li>");
        return;
      }
      closeList();
      if (!line.trim()) return;
      out.push("<p>" + inline(line) + "</p>");
    });
    closeList();
    return out.join("");
  }

  var ICONS = {
    flag: '<path d="M4 22V4m0 0h12l-2.5 5 2.5 5H4"></path>',
    terminal: '<path d="M4 17l6-6-6-6M12 19h8"></path>',
    tools: '<circle cx="8" cy="15" r="5"></circle><path d="m11.5 11.5 8-8M16 7l2 2m-5 1 2 2"></path>',
    files: '<path d="M4 4h16v16H4z"></path><circle cx="10" cy="10" r="3"></circle><path d="m12.2 12.2 4 4M7 17h2"></path>',
    code: '<path d="M8 6 3 12l5 6M16 6l5 6-5 6M13 4l-2 16"></path>',
    vault: '<rect x="3" y="4" width="18" height="16" rx="2"></rect><circle cx="12" cy="12" r="3"></circle><path d="M12 9V7M12 17v-2"></path>'
  };

  function icon(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || ICONS.flag) + "</svg>";
  }

  var STATUS = {
    done: { marker: "\u2713", tag: "done", label: "\u2713 Valid\u00e9", state: "done" },
    current: { marker: "\u26a1", tag: "current", label: "\u26a1 En cours", state: "current" },
    ready: { marker: "\u25cb", tag: "ready", label: "Disponible", state: "ready" },
    locked: { marker: "\ud83d\udd12", tag: "locked", label: "\ud83d\udd12 Verrouill\u00e9", state: "locked" }
  };

  var SECTION_ICONS = ["flag", "terminal", "tools", "files", "code", "vault"];

  var _progress = { solved: {}, stats: null };

  function data() {
    return global.PIGHACK_DATA || { meta: { counts: {} }, sections: [], challenges: [], lessons: [] };
  }

  function findChallenge(id) {
    var list = data().challenges;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function findLesson(id) {
    var list = data().lessons;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function findItem(id) {
    var secs = data().sections;
    for (var i = 0; i < secs.length; i++) {
      for (var j = 0; j < secs[i].items.length; j++) {
        if (secs[i].items[j].id === id) return secs[i].items[j];
      }
    }
    return null;
  }

  function urlFor(item) {
    return item.kind === "lesson"
      ? "lecon.html?id=" + encodeURIComponent(item.id)
      : "defi-detail.html?id=" + encodeURIComponent(item.id);
  }

  function selected(kind) {
    var params = new URLSearchParams(global.location.search);
    var id = params.get("id");
    var item = id ? findItem(id) : null;
    if (item && item.kind === kind) return item;
    var list = kind === "lesson" ? data().lessons : data().challenges;
    return list[0] || null;
  }

  function levelClass(level) {
    var lv = String(level || "N1").slice(0, 2);
    return { N1: "lv-n1", N2: "lv-n2", N3: "lv-n3", N4: "lv-n4", N5: "lv-n5", N6: "lv-n5" }[lv] || "lv-n2";
  }

  /* ---------- progression réelle ---------- */

  function isSolved(id) { return !!_progress.solved[id]; }
  function stats() { return _progress.stats; }

  function prereqsMet(item) {
    var ids = item.prerequisite_ids || [];
    for (var i = 0; i < ids.length; i++) if (!_progress.solved[ids[i]]) return false;
    return true;
  }

  function flatItems() {
    var flat = [];
    data().sections.forEach(function (s) { s.items.forEach(function (i) { flat.push(i); }); });
    return flat;
  }

  /* État d'un élément : done / current / ready / locked. */
  function stateOf(item) {
    if (item.kind === "lesson") {
      var sec = null;
      data().sections.forEach(function (s) {
        s.items.forEach(function (i) { if (i.id === item.id) sec = s; });
      });
      return sec && sectionState(sec) === "done" ? "done" : "ready";
    }
    if (isSolved(item.id)) return "done";
    if (!prereqsMet(item)) return "locked";
    var flat = flatItems();
    for (var i = 0; i < flat.length; i++) {
      var it = flat[i];
      if (it.kind === "challenge" && !isSolved(it.id) && prereqsMet(it)) return it.id === item.id ? "current" : "ready";
    }
    return "ready";
  }

  function currentItem() {
    var flat = flatItems();
    for (var i = 0; i < flat.length; i++) {
      if (flat[i].kind === "challenge" && !isSolved(flat[i].id) && prereqsMet(flat[i])) return flat[i];
    }
    return flat[0] || null;
  }

  function sectionState(sec) {
    var challenges = sec.items.filter(function (i) { return i.kind === "challenge"; });
    if (!challenges.length) return "done";
    var allDone = challenges.every(function (c) { return isSolved(c.id); });
    if (allDone) return "done";
    var cur = currentItem();
    if (cur && challenges.some(function (c) { return c.id === cur.id; })) return "current";
    var sections = data().sections;
    var idx = sections.indexOf(sec);
    for (var i = 0; i < idx; i++) {
      var sChallenges = sections[i].items.filter(function (x) { return x.kind === "challenge"; });
      var ok = sChallenges.every(function (c) { return isSolved(c.id); });
      if (!ok) return "locked";
    }
    return "ready";
  }

  function statusOf(sectionIndex) {
    var sec = data().sections[sectionIndex - 1];
    return sec ? sectionState(sec) : "locked";
  }

  function currentSection() {
    var cur = currentItem();
    if (!cur) return null;
    var found = null;
    data().sections.forEach(function (s) {
      s.items.forEach(function (i) { if (i.id === cur.id) found = s; });
    });
    return found;
  }

  function upcoming(count) {
    var flat = flatItems();
    var cur = currentItem();
    var start = 0;
    if (cur) {
      for (var i = 0; i < flat.length; i++) {
        if (flat[i].id === cur.id) { start = i + 1; break; }
      }
    }
    return flat.slice(start, start + (count || 3));
  }

  function firstItems(count) {
    return flatItems().slice(0, count || 3);
  }

  /* ---------- construction du catalogue depuis l'API ---------- */

  function toChallengeItem(c) {
    return {
      id: c.id,
      title: c.title,
      category: c.category,
      level: c.difficulty,
      points: c.points,
      minutes: c.estimated_minutes,
      objective: c.objective || "",
      scenario: c.scenario_fr || c.scenario || "",
      environment: c.environment || "",
      instructions: c.instructions || "",
      expected_submission: c.expected_submission || "",
      hints: (c.hints || []).map(function (h) {
        return { order: h.hint_order, content: h.content, cost: h.points_cost };
      }),
      materials: (c.materials || []).map(function (m) {
        return { name: m.name, kind: m.kind, url: m.url };
      }),
      tags: c.tags || [],
      kind: "challenge",
      section: c.chapter || c.stage_code || "Divers",
      stage_order: c.stage_order,
      challenge_order: c.challenge_order,
      prerequisite_ids: c.prerequisite_ids || [],
      status: c.status
    };
  }

  function toLessonItem(l) {
    return {
      id: l.id,
      title: l.title,
      content: l.content,
      minutes: l.estimated_minutes,
      kind: "lesson",
      section: l.chapter || "Divers",
      order: l.order
    };
  }

  function buildSections(challenges, lessons) {
    var order = [];
    var byKey = {};

    function sectionFor(key, stageOrder) {
      if (!byKey[key]) {
        byKey[key] = { key: key, title: key, stageOrder: stageOrder, items: [], lessons: [], challenges: [] };
        order.push(byKey[key]);
      }
      if (stageOrder < byKey[key].stageOrder) byKey[key].stageOrder = stageOrder;
      return byKey[key];
    }

    lessons.forEach(function (l) {
      sectionFor(l.section, 0).lessons.push(l);
    });
    challenges.forEach(function (c) {
      sectionFor(c.section, c.stage_order || 99).challenges.push(c);
    });

    order.sort(function (a, b) { return a.stageOrder - b.stageOrder; });

    return order.map(function (sec, i) {
      sec.lessons.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      sec.challenges.sort(function (a, b) { return (a.challenge_order || 0) - (b.challenge_order || 0); });
      sec.items = sec.lessons.concat(sec.challenges);
      sec.index = i + 1;
      sec.icon = SECTION_ICONS[i % SECTION_ICONS.length];
      sec.label = "ÉTAPE " + String(sec.index).padStart(2, "0");
      sec.short = sec.title.toUpperCase();
      sec.desc = "Étape " + sec.index + " du parcours : " + sec.title + ".";
      sec.points = sec.challenges.reduce(function (s, c) { return s + (c.points || 0); }, 0);
      sec.minutes = sec.items.reduce(function (s, it) { return s + (it.minutes || 0); }, 0);
      delete sec.stageOrder;
      return sec;
    });
  }

  var _loading = null;

  function load() {
    if (global.PIGHACK_DATA) return Promise.resolve(global.PIGHACK_DATA);
    if (_loading) return _loading;

    _loading = Promise.all([
      global.PigHackAPI.request("GET", "/challenges/"),
      global.PigHackAPI.request("GET", "/lessons/"),
      global.PigHackAPI.isLoggedIn() ? global.PigHackAPI.myStats().catch(function () { return null; }) : Promise.resolve(null)
    ]).then(function (results) {
      var rawChallenges = results[0] || [];
      var rawLessons = results[1] || [];
      var statsData = results[2];

      var challenges = rawChallenges.map(toChallengeItem);
      var lessons = rawLessons.map(toLessonItem);
      var sections = buildSections(challenges, lessons);

      _progress.solved = {};
      if (statsData && statsData.solved_ids) {
        statsData.solved_ids.forEach(function (id) { _progress.solved[id] = true; });
      }
      _progress.stats = statsData;

      global.PIGHACK_DATA = {
        meta: {
          title: "Parcours d'initiation",
          locale: "fr-FR",
          counts: {
            sections: sections.length,
            challenges: challenges.length,
            lessons: lessons.length,
            points: challenges.reduce(function (s, c) { return s + (c.points || 0); }, 0),
            minutes: challenges.concat(lessons).reduce(function (s, i) { return s + (i.minutes || 0); }, 0)
          }
        },
        sections: sections,
        challenges: challenges,
        lessons: lessons
      };
      return global.PIGHACK_DATA;
    });

    return _loading;
  }

  global.PIGHACK = {
    esc: esc, md: md, icon: icon, statuses: STATUS,
    data: data, load: load,
    findChallenge: findChallenge, findLesson: findLesson,
    findItem: findItem, urlFor: urlFor, selected: selected, levelClass: levelClass,
    statusOf: statusOf, stateOf: stateOf, sectionState: sectionState,
    isSolved: isSolved, stats: stats,
    currentSection: currentSection, currentItem: currentItem,
    upcoming: upcoming, firstItems: firstItems
  };
})(window);
