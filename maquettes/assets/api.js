/* PIGHACK — client API. Tout passe par le backend : plus aucune donnée
   statique ni validation côté navigateur. */
(function (global) {
  "use strict";

  var TOKEN_KEY = "pighack_token";
  var USER_KEY = "pighack_user";

  function _get(store, key) { try { return store.getItem(key); } catch (_) { return null; } }
  function _set(store, key, value) { try { store.setItem(key, value); } catch (_) {} }
  function _del(store, key) { try { store.removeItem(key); } catch (_) {} }

  function token() {
    return _get(sessionStorage, TOKEN_KEY) || _get(localStorage, TOKEN_KEY);
  }

  function user() {
    var raw = _get(sessionStorage, USER_KEY) || _get(localStorage, USER_KEY);
    try { return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
  }

  function saveSession(profile, accessToken, remember) {
    var primary = remember ? localStorage : sessionStorage;
    var secondary = remember ? sessionStorage : localStorage;
    _del(secondary, TOKEN_KEY); _del(secondary, USER_KEY);
    _set(primary, TOKEN_KEY, accessToken);
    _set(primary, USER_KEY, JSON.stringify(profile));
  }

  function clearSession() {
    _del(sessionStorage, TOKEN_KEY); _del(sessionStorage, USER_KEY);
    _del(localStorage, TOKEN_KEY); _del(localStorage, USER_KEY);
  }

  function request(method, path, body, silent401) {
    var headers = { "Content-Type": "application/json" };
    var tok = token();
    if (tok) headers["Authorization"] = "Bearer " + tok;
    var hasBody = body !== undefined && body !== null && method !== "GET" && method !== "HEAD";
    return fetch("/api/v1" + path, {
      method: method,
      headers: headers,
      body: hasBody ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (res.ok) return data;
        if (res.status === 401 && silent401) return null;
        var msg = "Erreur " + res.status;
        if (data && data.detail) {
          if (typeof data.detail === "string") msg = data.detail;
          else if (Array.isArray(data.detail)) {
            msg = data.detail.map(function (d) { return (d.msg || "") + (d.loc ? " (" + d.loc.join(".") + ")" : ""); }).join(" ; ");
          }
        }
        var err = new Error(msg);
        err.status = res.status;
        throw err;
      });
    });
  }

  global.PigHackAPI = {
    token: token,
    user: user,
    isLoggedIn: function () { return !!token(); },
    request: request,
    clearSession: clearSession,

    login: function (identifier, password, remember) {
      return request("POST", "/auth/login", { identifier: identifier, password: password }).then(function (tokens) {
        /* Sauvegarder le jeton AVANT d'appeler /users/me (sinon l'appel part sans en-tête). */
        var provisional = { id: 0, email: "", username: identifier, role: "student", is_active: true, is_verified: false };
        saveSession(provisional, tokens.access_token, remember === true);
        return request("GET", "/users/me", null).then(function (profile) {
          saveSession(profile, tokens.access_token, remember === true);
          return profile;
        }).catch(function (err) {
          clearSession();
          throw err;
        });
      });
    },

    register: function (email, username, password) {
      return request("POST", "/auth/register", { email: email, username: username, password: password }).then(function () {
        return global.PigHackAPI.login(username, password, false);
      });
    },

    myStats: function () {
      return request("GET", "/users/me/stats");
    },

    scoreboard: function () {
      return request("GET", "/users/scoreboard");
    }
  };
})(window);
