/* PIGHACK — garde d'authentification et formulaires branchés sur l'API.
   Connexion par pseudonyme OU adresse e-mail (le backend accepte les deux). */

(function () {
  "use strict";

  var API = global_PigHackAPI();
  function global_PigHackAPI() { return window.PigHackAPI; }

  var PUBLIC_PAGES = ["bienvenue.html", "connexion.html", "inscription.html"];
  var currentPage = window.location.pathname.split("/").pop() || "index.html";

  function showMessage(text) {
    var message = document.getElementById("auth-message");
    if (!message) return;
    message.textContent = text || "";
    message.hidden = !text;
  }

  /* ---------- garde de route ---------- */
  var isPublic = PUBLIC_PAGES.some(function (p) { return currentPage === p; });
  if (!isPublic && !API.isLoggedIn()) {
    sessionStorage.setItem("pighack_redirect", window.location.href);
    window.location.replace("connexion.html");
    return;
  }

  /* ---------- formulaire de connexion ---------- */
  var authForm = document.querySelector(".auth-form");
  if (authForm) {
    var password = authForm.querySelector("[name=password]");
    var password2 = authForm.querySelector("[name=password2]");
    var rules = authForm.querySelector("[name=rules]");
    var isRegister = !!(password && password2);

    if (password && password2) {
      var checkMatch = function () {
        password2.setCustomValidity(password2.value && password.value !== password2.value
          ? "Les mots de passe ne correspondent pas." : "");
      };
      password.addEventListener("input", checkMatch);
      password2.addEventListener("input", checkMatch);
    }

    authForm.addEventListener("submit", function (e) {
      e.preventDefault();
      showMessage("");
      if (password && password2) {
        password2.setCustomValidity(password2.value !== password.value
          ? "Les mots de passe ne correspondent pas." : "");
      }
      if (!authForm.reportValidity()) return;
      if (rules && !rules.checked) {
        showMessage("Vous devez accepter les règles d’utilisation des laboratoires.");
        rules.focus();
        return;
      }

      var identifierField = authForm.querySelector("[name=email]");
      var pseudoField = authForm.querySelector("[name=pseudo]");
      var rememberField = authForm.querySelector("[name=remember]");
      var identifier = identifierField ? identifierField.value.trim() : "";
      var pass = password ? password.value : "";

      var action;
      if (isRegister) {
        action = API.register(identifier, pseudoField.value.trim(), pass);
      } else {
        action = API.login(identifier, pass, !!(rememberField && rememberField.checked));
      }

      action.then(function () {
        var target = sessionStorage.getItem("pighack_redirect") || "index.html";
        sessionStorage.removeItem("pighack_redirect");
        try {
          var parsed = new URL(target, window.location.href);
          if (parsed.origin !== window.location.origin) target = "index.html";
        } catch (_) { target = "index.html"; }
        window.location.replace(target);
      }).catch(function (err) {
        showMessage(isRegister
          ? "Inscription impossible : " + err.message
          : "Connexion impossible : identifiants incorrects.");
      });
    });
  }

  /* ---------- déconnexion ---------- */
  document.querySelectorAll("[data-action=logout]").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      API.clearSession();
      window.location.replace("connexion.html");
    });
  });

  /* ---------- affichage du compte connecté ---------- */
  var me = API.user();
  if (me) {
    document.querySelectorAll("[data-user-name]").forEach(function (el) {
      el.textContent = me.username;
    });
    var profileName = document.getElementById("profile-pseudo");
    if (profileName) {
      profileName.value = me.username || "";
      profileName.readOnly = true;
    }
    var profileEmail = document.getElementById("email");
    if (profileEmail) profileEmail.value = me.email || "";

    API.myStats().then(function (stats) {
      document.querySelectorAll(".points-pill").forEach(function (el) {
        el.textContent = String(stats.points || 0) + " pts";
      });
    }).catch(function () {});

    var profileForm = document.getElementById("profile-form");
    if (profileForm) {
      profileForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var feedback = document.getElementById("profile-feedback");
        if (feedback) {
          feedback.textContent = "Le pseudonyme et l’adresse e-mail sont gérés par l’administration.";
          feedback.hidden = false;
        }
      });
    }
  }
})();
