/* ==========================================================================
   PIGHACK — client API + session.
   Un seul module, sans dépendance : toutes les pages l'utilisent.
   La session vit dans localStorage (jeton JWT + profil), comme sur l'ancien
   site. Le jeton EST l'autorité ; le profil stocké ne sert qu'à l'affichage
   et n'est jamais utilisé pour décider d'une autorisation côté client.
   ========================================================================== */
(function (global) {
  "use strict";

  // L'API est sur le même domaine, sous /api (reverse-proxy Caddy).
  var API_BASE = global.PIGHACK_API_BASE || "/api";

  var TOKEN_KEY = "pighack_token";
  var USER_KEY = "pighack_user";

  var SESSION_EVENT = "pighack:session";

  /* ------------------------------- Session ------------------------------ */

  function getToken() {
    try { return global.localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
  }

  function getStoredUser() {
    try {
      var raw = global.localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function setSession(token, user) {
    try {
      global.localStorage.setItem(TOKEN_KEY, token);
      global.localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (e) { /* mode privé : la session ne survivra pas, on l'ignore */ }
    notify();
  }

  function clearSession() {
    try {
      global.localStorage.removeItem(TOKEN_KEY);
      global.localStorage.removeItem(USER_KEY);
    } catch (e) { /* rien à faire */ }
    notify();
  }

  function notify() {
    try { global.dispatchEvent(new Event(SESSION_EVENT)); } catch (e) { /* ancien navigateur */ }
  }

  function isLoggedIn() { return !!getToken(); }

  function isAdmin() {
    var u = getStoredUser();
    return !!(u && u.role === "admin");
  }

  /* ---------------------------- Requêtage ------------------------------- */

  /**
   * Appel API générique.
   * @param {string} method  GET, POST, PUT, DELETE…
   * @param {string} path     chemin relatif à /api, ex. "/challenges"
   * @param {object} [body]   corps JSON (ignoré sur GET/HEAD)
   * @param {object} [opts]   { anonymous: true } pour ne pas joindre le jeton
   * @returns {Promise<any>}
   */
  function request(method, path, body, opts) {
    opts = opts || {};
    var headers = { Accept: "application/json" };

    // Un GET/HEAD ne doit jamais porter de corps : certains proxys et
    // navigateurs refusent la requête ("Request with GET/HEAD method cannot
    // have body") — c'est un piège classique.
    var hasBody = body !== undefined && body !== null &&
                  method !== "GET" && method !== "HEAD";

    // FormData (dépôt de fichier) : le navigateur doit lui-même définir le
    // Content-Type, Boundaries comprise. Forcer "application/json" — ou
    // passer le FormData dans JSON.stringify — fait échouer l'envoi.
    var isFormData = (typeof FormData !== "undefined") && (body instanceof FormData);

    if (hasBody && !isFormData) headers["Content-Type"] = "application/json";

    if (!opts.anonymous) {
      var token = getToken();
      if (token) headers["Authorization"] = "Bearer " + token;
    }

    var init = { method: method, headers: headers, cache: "no-store" };
    if (hasBody) init.body = isFormData ? body : JSON.stringify(body);

    return fetch(API_BASE + path, init).then(function (response) {
      if (response.status === 204) return null;

      var isJson = (response.headers.get("content-type") || "").indexOf("application/json") !== -1;

      return (isJson ? response.json() : response.text().then(function (t) {
        return { detail: t };
      })).then(function (payload) {
        if (!response.ok) {
          var message = extractMessage(payload) || ("Erreur " + response.status);

          // 403 « compte banni » : on purge la session et on renvoie vers la
          // page d'accès refusé. Le 401 reste le cas « pas connecté » et ne
          // déclenche PAS cette redirection (une simple expiration de jeton
          // ne doit pas envoyer le joueur sur une page d'erreur).
          if (response.status === 403 && !opts.anonymous) {
            clearSession();
            if (!/\/acces-refuse\.html$/.test(location.pathname)) {
              location.replace("acces-refuse.html");
              // On laisse la redirection se faire : la promesse reste rejetée
              // pour que l'appelant n'aille pas redessiner la page.
            }
          } else if (response.status === 401 && !opts.anonymous) {
            clearSession();
          }

          var err = new Error(message);
          err.status = response.status;
          throw err;
        }
        return payload;
      });
    }, function () {
      var err = new Error("Impossible de joindre le serveur.");
      err.status = 0;
      throw err;
    });
  }

  /** Extrait un message lisible depuis les erreurs FastAPI/Pydantic. */
  function extractMessage(payload) {
    if (!payload) return null;
    if (typeof payload === "string") return payload;
    var detail = payload.detail !== undefined ? payload.detail : payload.message;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      // Pydantic : [{loc, msg, type}, …] — on ne garde que les messages.
      return detail.map(function (d) {
        return typeof d === "string" ? d : (d && d.msg) || "";
      }).filter(Boolean).join(" — ");
    }
    return null;
  }

  var api = {
    // Session
    login: function (identifier, password) {
      return request("POST", "/auth/login", { identifier: identifier, password: password }, { anonymous: true })
        .then(function (tokens) { return tokens.access_token; });
    },
    register: function (username, email, password) {
      return request("POST", "/auth/register", { username: username, email: email, password: password }, { anonymous: true })
        .then(function (tokens) { return tokens.access_token; });
    },
    me: function () { return request("GET", "/auth/me"); },

    /* Connexion complète : jeton PUIS profil.
     * On sauvegarde une session provisoire avant d'appeler /auth/me, sinon
     * l'appel part sans en-tête Authorization et répond 401. */
    signIn: function (identifier, password) {
      return api.login(identifier, password).then(function (token) {
        setSession(token, { username: identifier, role: "user", provisional: true });
        return api.me().then(function (profile) {
          setSession(token, profile);
          return profile;
        }).catch(function (err) {
          clearSession();
          throw err;
        });
      });
    },

    signUp: function (username, email, password) {
      return api.register(username, email, password).then(function (token) {
        setSession(token, { username: username, role: "user", provisional: true });
        return api.me().then(function (profile) {
          setSession(token, profile);
          return profile;
        }).catch(function (err) {
          clearSession();
          throw err;
        });
      });
    },

    signOut: function () { clearSession(); },

    /* Challenges */
    challenges: function () { return request("GET", "/challenges"); },
    categories: function () { return request("GET", "/challenges/categories"); },
    challenge: function (slug) { return request("GET", "/challenges/" + encodeURIComponent(slug)); },
    submitFlag: function (slug, flag) {
      return request("POST", "/challenges/" + encodeURIComponent(slug) + "/submit", { flag: flag });
    },
    revealHint: function (slug, hintId) {
      return request("POST", "/challenges/" + encodeURIComponent(slug) + "/hints/" + hintId + "/reveal", {});
    },

    /* Joueur */
    myStats: function () { return request("GET", "/users/me/stats"); },
    scoreboard: function () { return request("GET", "/users/scoreboard"); },
    changePassword: function (current_password, new_password) {
      return request("PUT", "/auth/me/password", { current_password: current_password, new_password: new_password });
    },

    /* Paramètres publics (affichage « inscriptions ouvertes », etc.) */
    settings: function () { return request("GET", "/settings", null, { anonymous: true }); },

    /* Admin */
    adminStats: function () { return request("GET", "/admin/stats"); },
    adminChallenges: function () { return request("GET", "/admin/challenges"); },
    adminCreateChallenge: function (payload) { return request("POST", "/admin/challenges", payload); },
    adminUpdateChallenge: function (id, payload) { return request("PUT", "/admin/challenges/" + id, payload); },
    adminDeleteChallenge: function (id) { return request("DELETE", "/admin/challenges/" + id); },
    adminUsers: function () { return request("GET", "/admin/users"); },
    adminSetRole: function (id, role) { return request("PUT", "/admin/users/" + id + "/role", { role: role }); },
    adminSetStatus: function (id, status) { return request("PUT", "/admin/users/" + id + "/status", { status: status }); },
    adminSubmissions: function () { return request("GET", "/admin/submissions"); },
    adminLogs: function () { return request("GET", "/admin/logs"); },
    adminCategories: function () { return request("GET", "/admin/categories"); },

    // Bruts
    request: request,
    API_BASE: API_BASE,
    TOKEN_KEY: TOKEN_KEY,
    USER_KEY: USER_KEY,
    SESSION_EVENT: SESSION_EVENT,

    // Session — exposés car chrome.js et les pages s'en servent directement.
    getToken: getToken,
    getStoredUser: getStoredUser,
    setSession: setSession,
    clearSession: clearSession,
    isLoggedIn: isLoggedIn,
    isAdmin: isAdmin
  };

  /* --------------------------- Garde de page ---------------------------- */

  /**
   * À appeler en tête de chaque page protégée.
   * Vérifie le rôle CÔTÉ SERVEUR (/auth/me) : le profil en local peut être
   * périmé ou falsifié, seul le jeton fait foi.
   */
  api.requireAuth = function (options) {
    options = options || {};
    var dest = options.login || "connexion.html";
    var here = location.pathname.split("/").pop() || "index.html";

    if (!isLoggedIn()) {
      location.replace(dest + "?suite=" + encodeURIComponent(here));
      return Promise.resolve(null);
    }

    return api.me().then(function (profile) {
      // Profil rafraîchi : l'affichage ne peut plus diverger du serveur.
      setSession(getToken(), profile);
      if (options.admin && profile.role !== "admin") {
        location.replace("index.html?acces=refuse");
        return null;
      }
      return profile;
    }).catch(function (error) {
      // 403 (compte banni) : la redirection vers acces-refuse.html est déjà
      // déclenchée par `request`. On ne renvoie PAS vers la connexion.
      if (error && error.status === 403) return null;

      clearSession();
      location.replace(dest + "?suite=" + encodeURIComponent(here));
      return null;
    });
  };

  global.Pighack = api;
})(window);