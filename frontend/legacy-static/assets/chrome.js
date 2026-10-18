/* ==========================================================================
   PIGHACK — chrome du site.
   Header repris du projet benincTF (Nav.tsx) : logo image, « PIG » cyan +
   « HACK » rouge, séparateur vertical, liens avec état actif, zone compte
   à droite. AUCUNE animation (contrairement à benincTF : pas de transition
   ni d'apparition progressive).
   ========================================================================== */
(function (global) {
  "use strict";

  var API = global.Pighack;

  /* ------------------------------- Helpers ------------------------------ */

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k === "html") node.innerHTML = v;
        else if (k.slice(0, 2) === "on") node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      });
    }
    var list = children === null || children === undefined
      ? []
      : (Array.isArray(children) ? children : [children]);
    list.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === "string" || typeof c === "number"
        ? document.createTextNode(String(c)) : c);
    });
    return node;
  }

  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  function esc(text) {
    return String(text === null || text === undefined ? "" : text)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /**
   * Rendu Markdown minimaliste pour les énoncés : code inline, blocs de
   * code, listes, gras, titres. Aucun HTML arbitraire n'est accepté.
   */
  function markdown(src) {
    if (!src) return "";
    var out = esc(src);
    out = out.replace(/```(\w*)\n?([\s\S]*?)```/g, function (_m, _l, code) {
      return "<pre><code>" + code.replace(/\n$/, "") + "</code></pre>";
    });
    out = out.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/^###\s+(.+)$/gm, "<h3>$1</h3>");
    out = out.replace(/^##\s+(.+)$/gm, "<h2>$1</h2>");
    out = out.replace(/^[-*]\s+(.+)$/gm, "<li>$1</li>");
    out = out.replace(/(<li>[\s\S]*?<\/li>)(?!\s*<li>)/g, "<ul>$1</ul>");
    out = out.replace(/\n{2,}/g, "</p><p>");
    return "<p>" + out.replace(/\n/g, "<br>") + "</p>";
  }

  var DIFF_LABEL = { easy: "Facile", medium: "Moyen", hard: "Difficile", insane: "Extrême" };

  /* --------------------------- Icônes (SVG) ----------------------------- */
  /* Icônes monolinéaires, comme les Icon de components/ui.tsx de benincTF. */

  function icon(path, extraAttrs) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.7");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    if (extraAttrs) Object.keys(extraAttrs).forEach(function (k) { svg.setAttribute(k, extraAttrs[k]); });
    svg.innerHTML = path;
    return svg;
  }

  var ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
    challenges: '<path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16.5 3.13a4 4 0 0 1 0 7.75"/>',
    submissions: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
    log: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6"/><path d="M9 17h6"/>',
    back: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
    menu: '<path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/>'
  };

  /* ------------------------------- Header ------------------------------- */

  function currentPage() {
    return location.pathname.split("/").pop() || "index.html";
  }

  /* Liens principaux — repris de MAIN_LINKS (Nav.tsx), adaptés au Jeopardy */
  var MAIN_LINKS = [
    { href: "defis.html", label: "Défis" },
    { href: "classement.html", label: "Classement" },
    { href: "regles.html", label: "Règles" }
  ];

  function buildHeader() {
    var page = currentPage();
    var user = API.getStoredUser();
    var isAdmin = user && user.role === "admin";

    var links = MAIN_LINKS.map(function (l) {
      return el("a", {
        class: "nav-link" + (l.href === page ? " active" : ""),
        href: l.href, text: l.label
      });
    });

    // Sur le site de jeu, un admin est redirigé vers l'espace dédié.
    if (isAdmin) {
      links.push(el("a", {
        class: "nav-link nav-link-admin",
        href: "https://admin.13.63.167.233.nip.io/",
        text: "Admin"
      }));
    }

    var nav = el("nav", { class: "nav", id: "nav" }, links);

    var right = el("div", { class: "ml-auto row", style: "gap:1rem" });

    if (user) {
      right.appendChild(el("a", { class: "points-pill", href: "profil.html", title: "Mon espace" }, [
        el("b", { text: String(user.points || 0) }),
        document.createTextNode(" pts")
      ]));
      right.appendChild(el("a", { class: "nav-link", href: "profil.html", text: "Compte (" + user.username + ")" }));
      right.appendChild(el("button", {
        class: "btn-logout", text: "Déconnexion",
        onclick: function () { API.signOut(); location.replace("index.html"); }
      }));
    } else {
      right.appendChild(el("a", { class: "nav-link", href: "connexion.html", text: "Connexion" }));
      right.appendChild(el("a", { class: "btn btn-sm btn-primary", href: "inscription.html", text: "S'inscrire" }));
    }

    var toggle = el("button", {
      class: "nav-toggle", type: "button", "aria-label": "Ouvrir le menu", "aria-expanded": "false",
      style: "display:none",
      onclick: function () {
        var open = nav.classList.toggle("is-open");
        this.setAttribute("aria-expanded", open ? "true" : "false");
      }
    }, [icon(ICONS.menu, { width: 20, height: 20 })]);

    var header = el("header", { class: "site-header" }, [
      el("span", { class: "header-rule" }),
      el("nav", { class: "wrap bar" }, [
        // Logo — identique à benincTF : image + mot en deux couleurs
        el("a", { href: "index.html", class: "row", style: "gap:.6rem;font-weight:700" }, [
          el("img", { src: "pighack-logo.webp", alt: "PIGHACK", width: 36, height: 36, style: "width:36px;height:36px;object-fit:contain" }),
          el("span", { class: "logo-word" }, [
            el("span", { class: "logo-pig", text: "PIG" }),
            el("span", { class: "logo-hack", text: "HACK" })
          ])
        ]),
        // Séparateur vertical + liens
        el("div", { class: "nav-divider" }, [nav]),
        right,
        toggle
      ])
    ]);

    // Sur mobile, le menu déroulant doit apparaître : on le force visible via CSS media.
    toggle.style.display = "inline-flex";

    return header;
  }

  function buildFooter() {
    return el("footer", { class: "site-footer" },
      el("div", { class: "wrap" }, [
        el("span", { class: "logo-word" }, [
          el("span", { class: "logo-pig", text: "PIG" }),
          el("span", { class: "logo-hack", text: "HACK" })
        ]),
        document.createTextNode(" — Entraînement CTF · Pigier Bénin · "),
        el("a", { href: "regles.html", text: "Règles" })
      ])
    );
  }

  function mountChrome() {
    var shell = document.querySelector(".shell");
    if (!shell) return;
    var oldHeader = shell.querySelector(".site-header");
    var oldFooter = shell.querySelector(".site-footer");
    if (oldHeader) oldHeader.remove();
    if (oldFooter) oldFooter.remove();
    shell.insertBefore(buildHeader(), shell.firstChild);
    shell.appendChild(buildFooter());
  }

  function goLogin() {
    var here = currentPage();
    if (here === "connexion.html" || here === "inscription.html") return;
    location.replace("connexion.html?suite=" + encodeURIComponent(here));
  }

  function showAlert(node, message, kind) {
    if (!node) return;
    node.className = "alert alert-" + (kind || "err");
    node.textContent = message;
    node.hidden = false;
  }
  function hideAlert(node) { if (node) node.hidden = true; }

  /* ------------------------- Coquille sidebar admin --------------------- */

  var ADMIN_LINKS = [
    { id: "dashboard", label: "Tableau de bord", icon: ICONS.dashboard },
    { id: "challenges", label: "Défis", icon: ICONS.challenges },
    { id: "users", label: "Utilisateurs", icon: ICONS.users },
    { id: "submissions", label: "Soumissions", icon: ICONS.submissions },
    { id: "log", label: "Journal", icon: ICONS.log }
  ];

  /**
   * Construit la coquille admin : sidebar fixe à gauche (identique à
   * admin/layout.tsx de benincTF), onglets mobiles, puis le contenu.
   * Le header joueur n'est PAS monté sur l'admin (comme chez benincTF).
   */
  function mountAdminShell(activeId) {
    var host = document.getElementById("admin-root");
    if (!host) return null;

    var user = API.getStoredUser();
    var initials = user ? user.username.slice(0, 2).toUpperCase() : "AD";

    var sidebar = el("aside", { class: "admin-aside" }, [
      el("div", { class: "admin-sidebar" }, [
        el("div", { class: "admin-brand" }, [
          el("img", { src: "pighack-avatar.webp", alt: "PIGHACK" }),
          el("span", {}, [
            el("span", { class: "t", text: "PIGHACK" }),
            el("span", { class: "s", text: "Administration" })
          ])
        ]),
        el("nav", { class: "admin-nav" }, ADMIN_LINKS.map(function (l) {
          return el("a", {
            class: "admin-link" + (l.id === activeId ? " active" : ""),
            href: "admin.html?vue=" + l.id
          }, [icon(l.icon), l.label]);
        })),
        el("div", { class: "admin-foot" }, [
          user ? el("div", { class: "admin-user" }, [
            el("span", { class: "avatar", text: initials }),
            el("span", {}, [
              el("span", { class: "n", text: user.username }),
              el("span", { class: "r", text: "Organisateur" })
            ])
          ]) : null,
          el("a", { class: "admin-link", href: "index.html" }, [icon(ICONS.back), "Retour au site"])
        ])
      ])
    ]);

    var tabs = el("nav", { class: "admin-tabs" }, ADMIN_LINKS.map(function (l) {
      return el("a", {
        class: "admin-tab" + (l.id === activeId ? " active" : ""),
        href: "admin.html?vue=" + l.id
      }, [icon(l.icon), l.label]);
    }));

    var container = el("div", { class: "admin-shell" }, [sidebar, el("div", { class: "admin-main" }, [tabs])]);
    host.appendChild(container);

    return container.querySelector(".admin-main");
  }

  global.UI = {
    el: el, clear: clear, esc: esc, markdown: markdown,
    mountChrome: mountChrome, mountAdminShell: mountAdminShell,
    goLogin: goLogin, showAlert: showAlert, hideAlert: hideAlert,
    ICONS: ICONS, icon: icon,
    DIFF_LABEL: DIFF_LABEL, currentPage: currentPage
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      if (!document.querySelector("[data-no-chrome]")) mountChrome();
    });
  } else if (!document.querySelector("[data-no-chrome]")) {
    mountChrome();
  }
  global.addEventListener(API.SESSION_EVENT, function () {
    if (!document.querySelector("[data-no-chrome]")) mountChrome();
  });
})(window);