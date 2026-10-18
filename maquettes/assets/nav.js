(function () {
  "use strict";

  var nav = document.getElementById("nav-principale");

  /* --- Lien « Administration » : visible seulement pour les comptes admin ---
     Le lien est relatif à la même origine : la session est donc partagée,
     aucune reconnexion n'est nécessaire. */
  function currentPage() {
    var p = window.location.pathname.split("/").pop();
    return p === "" ? "index.html" : p;
  }

  function addAdminLink() {
    try {
      if (!nav) return;
      if (currentPage() === "admin.html" || currentPage() === "admin-defi.html") return;
      if (nav.querySelector('a[data-admin-link="1"]')) return;
      var a = document.createElement("a");
      a.href = "admin.html";
      a.textContent = "Administration";
      a.setAttribute("data-admin-link", "1");
      nav.appendChild(a);
    } catch (e) { /* silencieux */ }
  }

  function connecteAdmin() {
    var API = window.PigHackAPI;
    if (!API || !API.user) return;
    var me = API.user();
    if (me && me.role === "admin") {
      addAdminLink();
      return;
    }
    /* Profil local périmé ? On demande au serveur (source d'autorité). */
    if (API.isLoggedIn && API.isLoggedIn() && API.request) {
      API.request("GET", "/users/me", null, true).then(function (profil) {
        if (profil && profil.role === "admin") {
          try {
            localStorage.setItem("pighack_user", JSON.stringify(profil));
          } catch (e) { /* silencieux */ }
          addAdminLink();
        }
      }).catch(function () { /* silencieux */ });
    }
  }

  connecteAdmin();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", connecteAdmin);
  }

  /* --- Menu burger --- */
  var toggle = document.querySelector(".nav-toggle");
  if (!toggle || !nav) return;

  function setOpen(open) {
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
    nav.classList.toggle("is-open", open);
    document.body.classList.toggle("nav-open", open);
  }

  toggle.addEventListener("click", function () {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  nav.querySelectorAll("a").forEach(function (link) {
    link.addEventListener("click", function () {
      setOpen(false);
    });
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") setOpen(false);
  });

  window.addEventListener("resize", function () {
    if (window.matchMedia("(min-width: 861px)").matches) setOpen(false);
  });
})();
