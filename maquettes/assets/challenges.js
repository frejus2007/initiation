/* PIGHACK — catalogue d'administration, 100 % API.
   Plus de localStorage : chaque lecture/écriture passe par le backend. */
(function (global) {
  "use strict";

  var CATEGORY_MAP = { "Réseaux": "Réseau", "Analyse": "Forensic", "Mission": "Linux" };
  var DIFFICULTY_MAP = { "N4": "N3", "N5": "N3", "N6": "N3" };

  function normalizeCategory(v) { return CATEGORY_MAP[v] || v || "Linux"; }
  function normalizeDifficulty(v) {
    var lv = String(v || "N1").slice(0, 2);
    return DIFFICULTY_MAP[lv] || lv;
  }

  /* API -> format écrans d'admin */
  function toRecord(c) {
    var hints = (c.hints || []).map(function (h) { return h.content; });
    return {
      id: c.id,
      title: c.title,
      category: c.category,
      level: c.difficulty,
      points: c.points,
      status: c.status || "draft",
      objective: c.objective || "",
      scenario: c.scenario_fr || c.scenario || "",
      instructions: c.instructions || "",
      result: c.expected_submission || "",
      flag: "",
      hint1: hints[0] || "",
      hint2: hints[1] || "",
      hints: hints,
      section: c.chapter || c.stage_code || "",
      minutes: c.estimated_minutes || 20,
      tags: c.tags || [],
      author: c.author || "",
      solution: c.solution || ""
    };
  }

  function list() {
    return global.PigHackAPI.request("GET", "/challenges/all").then(function (items) {
      return items.map(toRecord);
    });
  }

  function byId(id) {
    return global.PigHackAPI.request("GET", "/challenges/" + encodeURIComponent(id) + "/admin").then(toRecord);
  }

  function buildPayload(record, existing) {
    return {
      id: record.id,
      path_id: (existing && existing.path_id) || "admin",
      stage_code: (existing && existing.stage_code) || "admin",
      stage_order: (existing && existing.stage_order) || 90,
      challenge_order: (existing && existing.challenge_order) || 0,
      chapter: record.section || null,
      title: record.title,
      category: normalizeCategory(record.category),
      difficulty: normalizeDifficulty(record.level),
      estimated_minutes: Number(record.minutes) || 20,
      prerequisite_ids: [],
      status: record.status === "published" ? "published" : record.status === "archived" ? "archived" : "draft",
      points: Number(record.points) || 100,
      objective: record.objective || null,
      scenario: record.scenario || null,
      environment: record.environment || null,
      instructions: record.instructions || null,
      expected_submission: record.result || null,
      solution: record.solution || null,
      safety_and_cleanup: null,
      tags: record.tags || [],
      version: 1,
      hints: (record.hints || []).filter(Boolean).map(function (content, i) {
        return { hint_order: i + 1, content: content, points_cost: 0 };
      }),
      materials: [],
      flag_secret: record.flag || undefined
    };
  }

  function save(record, existing) {
    var payload = buildPayload(record, existing);
    if (existing) {
      var flag = payload.flag_secret;
      delete payload.flag_secret;
      return global.PigHackAPI.request("PUT", "/challenges/" + encodeURIComponent(record.id), payload).then(function () {
        if (flag && flag !== "••••••••••••••••••••" && /^PGH\{[^}]+\}$/.test(flag)) {
          return global.PigHackAPI.request("PUT", "/challenges/" + encodeURIComponent(record.id) + "/flag", { flag: flag });
        }
      });
    }
    return global.PigHackAPI.request("POST", "/challenges/", payload);
  }

  function setStatus(id, status) {
    return global.PigHackAPI.request("PUT", "/challenges/" + encodeURIComponent(id), { status: status });
  }

  function remove(id) {
    return global.PigHackAPI.request("DELETE", "/challenges/" + encodeURIComponent(id));
  }

  global.PigHackChallenges = {
    list: list,
    byId: byId,
    save: save,
    setStatus: setStatus,
    remove: remove,
    normalizeCategory: normalizeCategory,
    normalizeDifficulty: normalizeDifficulty
  };
})(window);
