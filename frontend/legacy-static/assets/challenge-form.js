/* ==========================================================================
   PIGHACK — formulaire de création de défi (espace admin).
   Reproduit la disposition de components/ChallengeForm.tsx de benincTF :
   grille 2 colonnes, mêmes libellés, mêmes textes d'aide, sections en cartes.
   Les sections propres aux instances Docker et aux sous-questions ne sont pas
   reprises : notre modèle est un Jeopardy à flag unique et scoring statique.
   ========================================================================== */
(function (global) {
  "use strict";

  var API = global.Pighack, UI = window.UI;

  var inputClass = "w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-red-500";
  var sectionCard = "rounded-xl border border-zinc-800 bg-zinc-950/30 p-4";

  var DIFFICULTIES = ["easy", "medium", "hard", "insane"];
  var DIFF_LABEL = { easy: "Facile", medium: "Moyen", hard: "Difficile", insane: "Extrême" };

  // Valeurs par défaut : cohérentes avec le Jeopardy (paliers 100 → 500).
  function valeursInitiales(categories, defautCat) {
    return {
      title: "",
      category_id: defautCat || (categories[0] && categories[0].id) || 0,
      difficulty: "easy",
      points: 100,
      max_attempts: null,
      flag: "",
      flag_format: "PGH{...}",
      description: "",
      author_name: "",
      status: "active",
      target_type: "file",  // "file" (artefact) ou "url" (adresse a visiter)
      target_url: "",
      hints: [{ content: "", cost: 0, order_index: 1 }],
      fichiers: []          // File[] — deposes APRES la creation du defi
    };
  }

  /**
   * Construit le formulaire et le monte dans `hote`.
   * @param {HTMLElement} hote          conteneur
   * @param {Array}       categories     catégories déjà chargées
   * @param {Function}   onSuccess      appelé après création
   */
  function monter(hote, categories, onSuccess, defi) {
    var edition = !!defi;
    // En modification, on part des valeurs existantes ; en creation, des defauts.
    var v = edition ? {
      title: defi.title || "",
      category_id: defi.category_id,
      difficulty: defi.difficulty || "easy",
      points: defi.points != null ? defi.points : 100,
      max_attempts: (defi.max_attempts != null) ? defi.max_attempts : null,
      flag: defi.flag || "",
      flag_format: defi.flag_format || "PGH{...}",
      description: defi.description || "",
      author_name: defi.author_name || "",
      status: defi.status || "active",
      target_type: defi.target_type || "file",
      target_url: defi.target_url || "",
      hints: [],
      fichiers: []
    } : valeursInitiales(categories);

    var form = UI.el("form", { class: "cf-form" });
    var err = UI.el("p", { class: "alert alert-err", hidden: "hidden" });

    // --- Erreur ---
    form.appendChild(err);

    // --- Grille principale : Titre / Catégorie / Difficulté / Points / etc. ---
    function champ(label, node, aide, pleine) {
      return UI.el("div", { class: "cf-champ" + (pleine ? " cf-large" : "") }, [
        UI.el("label", { text: label }),
        node,
        aide ? UI.el("p", { class: "cf-aide", text: aide }) : null
      ]);
    }

    var inTitle = UI.el("input", { class: inputClass, required: true, minLength: 3, maxLength: 150 });
    inTitle.addEventListener("input", function () { v.title = inTitle.value; });

    var selCat = UI.el("select", { class: inputClass });
    categories.forEach(function (c) {
      selCat.appendChild(UI.el("option", { value: c.id, text: c.name }));
    });
    selCat.value = String(v.category_id);
    selCat.addEventListener("change", function () { v.category_id = parseInt(selCat.value, 10); });

    var selDiff = UI.el("select", { class: inputClass });
    DIFFICULTIES.forEach(function (d) {
      selDiff.appendChild(UI.el("option", { value: d, text: DIFF_LABEL[d] }));
    });
    selDiff.addEventListener("change", function () { v.difficulty = selDiff.value; });

    var inPts = UI.el("input", { class: inputClass, type: "number", min: 0, max: 100000, required: true });
    inPts.value = v.points;
    inPts.addEventListener("input", function () { v.points = Number(inPts.value) || 0; });

    var inTent = UI.el("input", { class: inputClass, type: "number", min: 1, max: 10000, placeholder: "Illimité" });
    inTent.addEventListener("input", function () { v.max_attempts = inTent.value === "" ? null : Number(inTent.value); });

    var inFlag = UI.el("input", { class: inputClass + " font-mono", placeholder: "PGH{...}" });
    inFlag.addEventListener("input", function () { v.flag = inFlag.value; });

    var inFmt = UI.el("input", { class: inputClass + " font-mono" });
    inFmt.value = v.flag_format;
    inFmt.addEventListener("input", function () { v.flag_format = inFmt.value; });

    var grid = UI.el("div", { class: "cf-grille" });
    grid.appendChild(champ("Titre", inTitle, null, true));
    grid.appendChild(champ("Catégorie", selCat));
    grid.appendChild(champ("Difficulté", selDiff));

    // Type de cible : decide si l on affiche le depot de fichiers ou l URL.
    var selCible = UI.el("div", { class: "cf-cible" });
    var btnFile = UI.el("button", { type: "button", class: "cf-cible-btn is-active",
      text: "Fichier à télécharger", onclick: function () { definirCible("file"); } });
    var btnUrl = UI.el("button", { type: "button", class: "cf-cible-btn",
      text: "Adresse à visiter", onclick: function () { definirCible("url"); } });
    selCible.appendChild(btnFile);
    selCible.appendChild(btnUrl);

    var inUrl = UI.el("input", { class: "font-mono", type: "url",
      placeholder: "https://cible.exemple.bj/page-vulnerable" });

    function definirCible(type) {
      v.target_type = type;
      btnFile.className = "cf-cible-btn" + (type === "file" ? " is-active" : "");
      btnUrl.className = "cf-cible-btn" + (type === "url" ? " is-active" : "");
      inUrl.value = v.target_url;
      // `blocUrl` et `sectionFichiers` sont déclarés plus bas (après cette
      // fonction) : on ne touche leur affichage que s'ils existent déjà.
      if (typeof blocUrl !== "undefined" && blocUrl) blocUrl.hidden = (type !== "url");
      if (typeof sectionFichiers !== "undefined" && sectionFichiers) {
        sectionFichiers.hidden = (type === "url");
      }
      // L aide change avec le type choisi.
      aideCible.textContent = type === "url"
        ? "Adresse servie au joueur : page web vulnérable, service en ligne, interface à exploiter."
        : "Le joueur télécharge les fichiers déposés ci-dessous.";
    }
    inUrl.addEventListener("input", function () { v.target_url = inUrl.value.trim(); });

    var aideCible = UI.el("p", { class: "cf-aide",
      text: "Le joueur télécharge les fichiers déposés ci-dessous." });

    var blocUrl = champ("Adresse de la cible", inUrl, null, true);
    blocUrl.hidden = true;

    grid.appendChild(champ("Type de cible", selCible, null, true));
    grid.appendChild(blocUrl);
    grid.appendChild(champ("Points", inPts,
      "Facile 100 · Moyen 200 · Difficile 300 · Extrême 500"));
    grid.appendChild(champ("Tentatives max (par joueur)", inTent,
      "Laisser vide = illimité. Bloque la soumission du flag après ce nombre d’essais (faux compris)."));
    grid.appendChild(champ("Flag attendu", inFlag, "Jamais affiché aux participants."));
    grid.appendChild(champ("Format du flag", inFmt, "Affiché aux joueurs comme modèle de saisie."));

    grid.appendChild(aideCible);
    form.appendChild(grid);

    // --- Énoncé ---
    var inDesc = UI.el("textarea", { class: inputClass, rows: "5",
      placeholder: "Consigne, indices, contexte…" });
    inDesc.addEventListener("input", function () { v.description = inDesc.value; });
    var entete = UI.el("div", { class: sectionCard }, [
      UI.el("h3", { text: edition ? ("Modifier : " + (defi.title || "")) : "Nouveau défi" }),
      edition ? UI.el("p", { class: "cf-aide",
        text: "Les fichiers et indices déjà attachés sont conservés ; utilisez les boutons ci-dessous pour les gérer." }) : null
    ]);
    form.appendChild(entete);

    form.appendChild(UI.el("div", { class: sectionCard }, [
      UI.el("h3", { text: "Énoncé" }),
      UI.el("div", { class: "cf-corps" }, inDesc),
      UI.el("p", { class: "cf-aide", text: "Markdown accepté : **gras**, `code`, listes à puces." })
    ]));

    /* --- Cibles et artefacts --- */
    var listeFichiers = UI.el("div", { class: "cf-liste-fichiers" });

    function humaniser(octets) {
      if (octets < 1024) return octets + " o";
      if (octets < 1024 * 1024) return Math.round(octets / 1024) + " Ko";
      return (octets / (1024 * 1024)).toFixed(1) + " Mo";
    }

    if (edition && Array.isArray(defi.hints)) {
      v.hints = defi.hints.map(function (h) {
        return { content: h.content || "", cost: h.cost || 0, order_index: h.order_index || 1, id: h.id };
      });
    }

    function rendreFichiers() {
      UI.clear(listeFichiers);
      if (!v.fichiers.length) return;
      v.fichiers.forEach(function (f, i) {
        listeFichiers.appendChild(UI.el("div", { class: "cf-fichier" }, [
          UI.el("span", { class: "n", text: f.name }),
          UI.el("span", {}, [
            UI.el("span", { class: "t", text: humaniser(f.size) + " " }),
            UI.el("button", {
              class: "adm-btn adm-btn-danger", type: "button", text: "Retirer",
              onclick: function () { v.fichiers.splice(i, 1); rendreFichiers(); }
            })
          ])
        ]));
      });
    }

    var inFiles = UI.el("input", { type: "file", multiple: true });
    inFiles.addEventListener("change", function () {
      Array.prototype.forEach.call(inFiles.files, function (f) {
        v.fichiers.push(f);
      });
      rendreFichiers();
      inFiles.value = "";
    });

    var sectionFichiers = UI.el("div", { class: sectionCard }, [
      UI.el("h3", { text: "Cibles et artefacts" }),
      UI.el("p", { class: "cf-aide",
        text: "Archive, binaire, capture, script de démarrage… Tout ce que le joueur doit télécharger ou lancer. 50 Mo maximum par fichier. Le nom d'origine est conservé, le fichier est stocké sous un nom interne." }),
      edition
        ? UI.el("p", { class: "cf-aide", text: "Les fichiers se gèrent depuis le tableau des défis (bouton « Fichiers »)." })
        : UI.el("div", { class: "cf-fichiers" }, [inFiles]),
      listeFichiers
    ]);
    form.appendChild(sectionFichiers);

    // --- Indices payants ---
    var hintBox = UI.el("div", { class: "cf-indices" });
    function renderHints() {
      UI.clear(hintBox);
      v.hints.forEach(function (h, i) {
        var row = UI.el("div", { class: "cf-ligne-indice" });
        var ti = UI.el("input", { class: inputClass, placeholder: "Contenu de l’indice " + (i + 1) });
        ti.value = h.content;
        ti.addEventListener("input", function () { h.content = ti.value; });
        var co = UI.el("input", { class: inputClass, type: "number", min: 0, placeholder: "Coût" });
        co.value = h.cost || 0;
        co.addEventListener("input", function () { h.cost = Number(co.value) || 0; });
        var rm = UI.el("button", { class: "adm-btn adm-btn-danger", type: "button", text: "Retirer",
          onclick: function () { v.hints.splice(i, 1); if (!v.hints.length) v.hints = [{ content: "", cost: 0, order_index: 1 }]; renderHints(); } });
        row.appendChild(ti); row.appendChild(co); row.appendChild(rm);
        hintBox.appendChild(row);
      });
    }
    renderHints();
    form.appendChild(UI.el("div", { class: sectionCard }, [
      UI.el("h3", { text: "Indices payants" }),
      UI.el("p", { class: "cf-aide",
        text: "Le coût est retiré du score du joueur au déblocage, une seule fois. 0 = gratuit." }),
      hintBox,
      UI.el("button", { class: "adm-btn cf-mt2", type: "button", text: "+ Ajouter un indice",
        onclick: function () { v.hints.push({ content: "", cost: 0, order_index: v.hints.length + 1 }); renderHints(); } })
    ]));

    // --- Auteur et statut ---
    var inAuteur = UI.el("input", { class: inputClass, placeholder: "PIGHACK" });
    inAuteur.addEventListener("input", function () { v.author_name = inAuteur.value; });

    var selStatut = UI.el("select", { class: inputClass });
    [["active", "Publié"], ["hidden", "Masqué"]].forEach(function (s) {
      selStatut.appendChild(UI.el("option", { value: s[0], text: s[1] }));
    });
    selStatut.addEventListener("change", function () { v.status = selStatut.value; });

    var grid2 = UI.el("div", { class: "cf-grille" });
    grid2.appendChild(champ("Auteur", inAuteur, "Nom affiché publiquement sur le défi."));
    grid2.appendChild(champ("Statut", selStatut, "« Masqué » retire le défi de la grille sans le supprimer."));
    form.appendChild(grid2);

    // --- Actions ---
    var actions = UI.el("div", { class: "cf-actions" }, [
      UI.el("button", { class: "adm-btn adm-btn-primary", type: "submit",
        text: edition ? "Enregistrer les modifications" : "Créer le défi" }),
      UI.el("button", { class: "adm-btn", type: "button", text: "Annuler",
        onclick: function () { hote.removeChild(form); } })
    ]);
    form.appendChild(actions);

    // --- Soumission ---
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      UI.hideAlert(err);

      if (!v.title || v.title.length < 3) { UI.showAlert(err, "Le titre doit contenir au moins 3 caractères."); return; }
      if (!v.flag) { UI.showAlert(err, "Le flag est obligatoire."); return; }
      if (v.target_type === "url" && !v.target_url) {
        UI.showAlert(err, "Indiquez l'adresse de la cible (type « adresse à visiter »).");
        return;
      }

      var payload = {
        title: v.title,
        category_id: v.category_id,
        difficulty: v.difficulty,
        points: v.points,
        flag: v.flag,
        flag_format: v.flag_format || "PGH{...}",
        target_type: v.target_type,
        target_url: v.target_type === "url" ? (v.target_url || "").trim() : "",
        description: v.description,
        author_name: v.author_name,
        status: v.status,
        max_attempts: v.max_attempts
      };

      // Les indices sont crees juste apres le defi (endpoint dedie).
      var indices = v.hints.filter(function (h) { return h.content.trim(); });

      API.adminCreateChallenge(payload).then(function (cree) {
        if (!indices.length) return cree;
        // Creation sequentielle des indices rattaches au defi cree.
        return indices.reduce(function (chaine, h) {
          return chaine.then(function () {
            return API.request("POST", "/admin/challenges/" + cree.id + "/hints",
              { content: h.content, cost: h.cost, order_index: h.order_index });
          });
        }, Promise.resolve()).then(function () { return cree; });
      }).then(function (cree) {
        // Les fichiers ne peuvent etre deposes qu'une fois le defi cree
        // (il faut son id). On les envoie en parallele et on tolere un echec
        // partiel : le defi reste cree, l admin peut re-tenter l envoi.
        if (!v.fichiers.length) return cree;
        return Promise.all(v.fichiers.map(function (f) {
          var fd = new FormData();
          fd.append("file", f, f.name);
          return API.request("POST", "/admin/challenges/" + cree.id + "/files", fd);
        })).then(function () { return cree; }).catch(function (err) {
          UI.showAlert(err, err.message || "Defi cree, mais l envoi des fichiers a echoue.");
          return cree;
        });
      }).then(function (cree) {
        if (onSuccess) onSuccess(cree);
        hote.removeChild(form);
      }).catch(function (error) {
        UI.showAlert(err, error.message || "Création impossible.");
      });
    });

    hote.appendChild(form);
    return form;
  }

  global.ChallengeForm = { monter: monter, valeursInitiales: valeursInitiales };
})(window);