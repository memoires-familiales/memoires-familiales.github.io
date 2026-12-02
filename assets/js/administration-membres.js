/* Gestion des membres de l'espace famille (page /administration/membres, réservée à l'administrateur).
   Toutes les données viennent de /api/membres ; les textes saisis par le public sont toujours insérés
   comme texte (jamais comme HTML). */
(function () {
  "use strict";

  var el = window.SITE.el;
  var $ = function (id) { return document.getElementById(id); };
  var ADRESSE_ESPACE = "https://espace-famille.pages.dev/";
  var donnees = null;
  var filtreIndicateur = "";

  function date(iso, avecHeure) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d)) return iso;
    return avecHeure === false
      ? d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })
      : d.toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  function duree(debut, fin) {
    var min = Math.round((new Date(fin) - new Date(debut)) / 60000);
    if (!(min >= 1)) return "moins d’une minute";
    return min < 60 ? min + " min" : Math.floor(min / 60) + " h " + String(min % 60).padStart(2, "0");
  }
  function nomComplet(x) { return [x.prenom, x.nom].filter(Boolean).join(" ") || x.email; }
  function message(texte, erreur) {
    var m = $("message-membres");
    m.textContent = texte || "";
    m.hidden = !texte;
    m.classList.toggle("avis--erreur", Boolean(erreur));
  }

  function api(chemin, corps) {
    return fetch("/api/membres" + chemin, {
      method: corps ? "POST" : "GET", credentials: "same-origin", cache: "no-store",
      headers: corps ? { "Content-Type": "application/json" } : {},
      body: corps ? JSON.stringify(corps) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.message || "Erreur " + r.status);
        return j;
      });
    });
  }

  // garderMessage : après une décision, le compte rendu reste affiché pendant le rechargement.
  function charger(garderMessage) {
    return api("").then(function (d) {
      donnees = d;
      if (!garderMessage) message("");
      rendre();
    }).catch(function (e) { message(e.message, true); });
  }

  // ——— Courriels préparés (envoyés depuis la messagerie de l'administrateur) ———
  function courrielInvitation(m) {
    var corps = "Bonjour " + (m.prenom || "") + ",\n\n" +
      "Ta demande d’accès à l’espace famille de Mémoires familiales est acceptée.\n\n" +
      "Pour y entrer : " + ADRESSE_ESPACE + "\n" +
      "Si " + m.email + " est une adresse Gmail (ou liée à un compte Google), choisis « Google » : un clic suffit. " +
      "Sinon, indique ton adresse : tu recevras par courriel un code à usage unique, à recopier sur la page. " +
      "La connexion reste ensuite active un mois sur cet appareil.\n\n" +
      "Les photos, enregistrements et documents de l’espace famille sont réservés à la famille : merci de ne pas les diffuser. " +
      "Pour la sécurité du site, les dates de connexion sont conservées douze mois.\n\nÀ bientôt,\nSamuel";
    return "mailto:" + encodeURIComponent(m.email) + "?subject=" +
      encodeURIComponent("Ton accès à l’espace famille « Mémoires familiales »") + "&body=" + encodeURIComponent(corps);
  }
  function courrielRefus(d) {
    var corps = "Bonjour " + (d.prenom || "") + ",\n\nMerci pour ta demande d’accès à l’espace famille de Mémoires familiales. " +
      "Je ne peux pas y donner suite pour le moment.\n\nBien cordialement,\nSamuel";
    return "mailto:" + encodeURIComponent(d.email) + "?subject=" +
      encodeURIComponent("Ta demande d’accès à « Mémoires familiales »") + "&body=" + encodeURIComponent(corps);
  }

  // ——— Indicateurs et alertes ———
  function rendreIndicateurs() {
    var i = donnees.indicateurs;
    var zone = $("indicateurs-membres");
    zone.textContent = "";
    [
      ["en attente", i.en_attente, "demande(s) en attente", "demandes"],
      ["autorisé", i.autorises, "compte(s) autorisé(s)", "autorisé"],
      ["", i.inscrits, "déjà connecté(s) au moins une fois", ""],
      ["", i.places_restantes + " / " + donnees.places, "places restantes (" + i.places_source + ")", ""],
      ["", i.visiteurs7 + " · " + i.visiteurs30, "visiteurs sur 7 jours · 30 jours", ""],
      ["inactif", i.inactifs, "inactif(s) depuis " + donnees.inactif_jours + " jours ou jamais venus", "inactif"],
      ["synchro", i.a_synchroniser, "changement(s) à reporter dans Cloudflare", "synchro"]
    ].forEach(function (x) {
      var b = el("button", { type: "button", "aria-pressed": filtreIndicateur && filtreIndicateur === x[3] ? "true" : "false" },
        [el("strong", { texte: String(x[1]) }), x[2]]);
      if (!x[3]) b.disabled = true;
      b.addEventListener("click", function () {
        if (x[3] === "demandes") { $("etat-demandes").value = "en attente"; rendreDemandes(); $("titre-demandes").scrollIntoView(); return; }
        filtreIndicateur = filtreIndicateur === x[3] ? "" : x[3];
        $("statut-membres").value = filtreIndicateur;
        rendreMembres();
        rendreIndicateurs();
        $("titre-membres").scrollIntoView();
      });
      zone.appendChild(b);
    });
  }

  function rendreAlertes() {
    var zone = $("alertes-membres");
    zone.textContent = "";
    var cf = donnees.cloudflare || {};
    var blocs = [];
    if (!cf.configure) {
      blocs.push(el("div", { classe: "alerte-membres" }, [
        el("strong", { texte: "Synchronisation avec Cloudflare non configurée." }),
        " Chaque acceptation, suspension ou révocation est à reporter à la main dans Cloudflare Zero Trust → Access → Policies → « Famille » (Include → Emails). " +
        "La page indique quoi faire, puis « C’est fait » le note. Pour l’automatiser : voir docs/espace-famille.md, section « Gestion des membres »."
      ]));
    } else if (cf.erreur) {
      blocs.push(el("div", { classe: "alerte-membres alerte-membres--grave" }, [el("strong", { texte: "Cloudflare ne répond pas : " }), cf.erreur]));
    } else {
      if (cf.autres_regles && cf.autres_regles.length) {
        var grave = cf.autres_regles.indexOf("everyone") >= 0;
        blocs.push(el("div", { classe: "alerte-membres" + (grave ? " alerte-membres--grave" : "") }, [
          el("strong", { texte: grave ? "Attention : la règle « " + cf.politique + " » laisse entrer tout le monde (Everyone). " : "La règle « " + cf.politique + " » contient aussi d’autres conditions que des adresses : " }),
          cf.autres_regles.join(", ") + ". Elles ne sont pas gérées ici et ne sont jamais modifiées."
        ]));
      }
      if (cf.inconnus && cf.inconnus.length) {
        blocs.push(el("div", { classe: "alerte-membres" }, [
          el("strong", { texte: cf.inconnus.length + " adresse(s) autorisée(s) dans Cloudflare mais inconnue(s) ici : " }),
          cf.inconnus.join(", ") + ". « Importer » les ajoute à la liste des membres."
        ]));
      }
      if (cf.a_ouvrir && cf.a_ouvrir.length) blocs.push(el("div", { classe: "alerte-membres alerte-membres--grave" }, [
        el("strong", { texte: "Autorisé(s) ici mais absent(s) de Cloudflare : " }), cf.a_ouvrir.join(", ") + ". Utilisez « Réessayer »."]));
      if (cf.a_fermer && cf.a_fermer.length) blocs.push(el("div", { classe: "alerte-membres alerte-membres--grave" }, [
        el("strong", { texte: "Suspendu(s) ou révoqué(s) ici mais encore autorisé(s) dans Cloudflare : " }), cf.a_fermer.join(", ") + ". Utilisez « Réessayer »."]));
    }
    if (donnees.alertes && donnees.alertes.length) {
      blocs.push(el("div", { classe: "alerte-membres alerte-membres--grave" }, [
        el("strong", { texte: "Connexion après suspension ou révocation : " }),
        donnees.alertes.map(function (a) { return a.email + " (" + a.statut + ")"; }).join(", ") +
        ". L’adresse est encore acceptée par Cloudflare : retirez-la de la règle « Famille » et révoquez ses sessions."
      ]));
    }
    blocs.push(blocSauvegarde());
    blocs.forEach(function (b) { zone.appendChild(b); });
    $("importer-cloudflare").hidden = !(cf.configure && !cf.erreur);
  }

  // Sauvegarde hebdomadaire de la base (dépôt privé memoires-familiales/sauvegardes-famille)
  function blocSauvegarde() {
    var s = donnees.sauvegarde;
    var limite = donnees.sauvegarde_alerte_jours || 9;
    var lien = el("a", { href: "https://github.com/memoires-familiales/sauvegardes-famille/actions", texte: "sauvegardes-famille → Actions" });
    if (!s) {
      return el("div", { classe: "alerte-membres" }, [
        el("strong", { texte: "Aucune sauvegarde de la base n’est encore enregistrée. " }),
        "Elle se fait chaque lundi ; pour la lancer tout de suite : ", lien, " → Run workflow."
      ]);
    }
    var jours = (Date.now() - new Date(s.le)) / 86400000;
    var taille = Math.max(1, Math.round((s.octets || 0) / 1024)) + " Ko";
    var baisses = {};
    try { baisses = JSON.parse(s.baisses || "{}") || {}; } catch (e) { baisses = {}; }
    var noms = Object.keys(baisses);
    if (jours > limite) {
      return el("div", { classe: "alerte-membres alerte-membres--grave" }, [
        el("strong", { texte: "Dernière sauvegarde de la base le " + date(s.le) + ", il y a plus de " + limite + " jours. " }),
        "L’automatisation hebdomadaire a sans doute échoué : voir ", lien, "."
      ]);
    }
    if (noms.length) {
      return el("div", { classe: "alerte-membres" }, [
        el("strong", { texte: "Sauvegarde du " + date(s.le) + " (" + taille + ") : " }),
        "moins de lignes qu’à la précédente dans " + noms.map(function (t) {
          return t + " (" + baisses[t].avant + " → " + baisses[t].apres + ")";
        }).join(", ") + ". Si ce n’est pas voulu, la sauvegarde précédente reste disponible."
      ]);
    }
    return el("p", { classe: "discret sauvegarde-membres", texte: "Dernière sauvegarde de la base : " + date(s.le) +
      " (" + taille + ", " + (s.lignes || 0) + " lignes). Elle se fait chaque lundi." });
  }

  // ——— Demandes ———
  function rendreDemandes() {
    var etat = $("etat-demandes").value;
    var liste = donnees.demandes.filter(function (d) { return !etat || d.statut === etat; });
    var zone = $("liste-demandes");
    zone.textContent = "";
    if (!liste.length) { zone.appendChild(el("p", { classe: "discret", texte: etat === "en attente" ? "Aucune demande en attente." : "Aucune demande." })); return; }
    liste.forEach(function (d) {
      var actions = el("div", { classe: "actions-membre" });
      if (d.statut === "en attente") {
        var ok = el("button", { type: "button", classe: "bouton", texte: "Accepter" });
        ok.addEventListener("click", function () { decider({ action: "accepter", demande: d.id }, "Accepter la demande de " + nomComplet(d) + " ?", d); });
        var non = el("button", { type: "button", classe: "bouton bouton--discret", texte: "Refuser" });
        non.addEventListener("click", function () { decider({ action: "refuser", demande: d.id }, "Refuser la demande de " + nomComplet(d) + " ?", d); });
        actions.appendChild(ok); actions.appendChild(non);
      } else if (d.statut === "refusée") {
        actions.appendChild(el("a", { classe: "bouton bouton--discret", href: courrielRefus(d), texte: "Prévenir par courriel" }));
      }
      zone.appendChild(el("article", { classe: "fiche-admin fiche-demande" }, [
        el("div", { classe: "fiche-admin__tete" }, [
          el("h3", { texte: nomComplet(d) }),
          el("span", { classe: "etiquette-statut etiquette-statut--" + d.statut.replace(/\s/g, "-"), texte: d.statut })
        ]),
        el("p", {}, [el("a", { href: "mailto:" + d.email, texte: d.email }), " · demandé le " + date(d.cree_le)]),
        el("p", {}, [el("strong", { texte: "Lien avec la famille : " }), d.lien]),
        d.message ? el("blockquote", { classe: "message-demande", texte: d.message }) : null,
        d.statut !== "en attente" ? el("p", { classe: "discret", texte: d.statut + " le " + date(d.decide_le) + (d.motif ? " — " + d.motif : "") }) : null,
        actions
      ]));
    });
  }

  // ——— Membres ———
  function inactif(m) {
    var limite = Date.now() - donnees.inactif_jours * 86400000;
    return m.statut === "autorisé" && (!m.derniere_visite || new Date(m.derniere_visite) < limite);
  }
  function rendreMembres() {
    var q = window.SITE.normaliser($("q-membres").value.trim());
    var s = $("statut-membres").value;
    var liste = donnees.membres.filter(function (m) {
      if (s === "inactif" && !inactif(m)) return false;
      if (s === "synchro" && m.synchro === "à jour") return false;
      if (s && s !== "inactif" && s !== "synchro" && m.statut !== s) return false;
      return !q || window.SITE.normaliser([m.prenom, m.nom, m.email, m.lien].join(" ")).indexOf(q) >= 0;
    });
    var zone = $("liste-membres");
    zone.textContent = "";
    if (!liste.length) { zone.appendChild(el("p", { classe: "discret", texte: "Aucun membre ne correspond." })); return; }
    var table = el("table", { classe: "table-membres" });
    table.appendChild(el("thead", {}, [el("tr", {}, ["Membre", "Statut", "Dernière visite", "Visites", "Cloudflare", ""].map(function (t) { return el("th", { scope: "col", texte: t }); }))]));
    var corps = el("tbody");
    liste.forEach(function (m) {
      var fiche = el("button", { type: "button", classe: "lien-membre", texte: nomComplet(m) });
      fiche.addEventListener("click", function () { ouvrirFiche(m.email); });
      var synchro = m.synchro === "à jour" ? "à jour" : m.synchro === "erreur" ? "erreur : " + (m.synchro_erreur || "") : "à reporter";
      corps.appendChild(el("tr", { classe: m.statut !== "autorisé" ? "membre-ferme" : null }, [
        el("td", {}, [fiche, el("small", { texte: m.email })]),
        el("td", {}, [el("span", { classe: "etiquette-statut etiquette-statut--" + m.statut, texte: m.statut })]),
        el("td", { texte: m.derniere_visite ? date(m.derniere_visite) : "jamais" }),
        el("td", { texte: String(m.nb_visites || 0) }),
        el("td", { classe: m.synchro === "à jour" ? "" : "synchro-a-faire", texte: synchro }),
        el("td", {}, [actionsMembre(m)])
      ]));
    });
    table.appendChild(corps);
    zone.appendChild(el("div", { classe: "defilement-table" }, [table]));
  }

  function actionsMembre(m) {
    var box = el("div", { classe: "actions-membre" });
    function bouton(libelle, action, question, discret) {
      var b = el("button", { type: "button", classe: "bouton" + (discret ? " bouton--discret" : ""), texte: libelle });
      b.addEventListener("click", function () { decider({ action: action, email: m.email }, question, m); });
      box.appendChild(b);
    }
    var estAdmin = m.email === donnees.admin;
    if (m.statut === "autorisé") {
      box.appendChild(el("a", { classe: "bouton bouton--discret", href: courrielInvitation(m), texte: m.invitation_le ? "Réinviter" : "Inviter" }));
      if (!estAdmin) {
        bouton("Suspendre", "suspendre", "Suspendre l’accès de " + nomComplet(m) + " ? Il pourra être réactivé.", true);
        bouton("Révoquer", "revoquer", "Révoquer l’accès de " + nomComplet(m) + " ? Ses sessions seront fermées.", true);
      }
    } else {
      bouton("Réactiver", "reactiver", "Réactiver l’accès de " + nomComplet(m) + " ?", true);
    }
    if (m.synchro !== "à jour") {
      if (donnees.cloudflare.configure) bouton("Réessayer", "resynchroniser", "Relancer la synchronisation avec Cloudflare pour " + m.email + " ?", true);
      else bouton("C’est fait dans Cloudflare", "synchro-faite",
        (m.statut === "autorisé" ? "Avez-vous ajouté " + m.email + " à la règle « Famille » (Include → Emails) ?"
          : "Avez-vous retiré " + m.email + " de la règle « Famille » et révoqué ses sessions (Team & Resources → Users → Revoke) ?"), true);
    }
    return box;
  }

  // ——— Décisions (fenêtre de confirmation avec motif facultatif) ———
  function decider(corps, question, cible) {
    var d = $("dialogue-membre");
    d.textContent = "";
    var motif = el("textarea", { rows: "2", maxlength: "1000", placeholder: "Facultatif : sera gardé dans le journal" });
    var ok = el("button", { type: "submit", classe: "bouton", texte: "Confirmer" });
    var annuler = el("button", { type: "button", classe: "bouton bouton--discret", texte: "Annuler" });
    var form = el("form", { method: "dialog", classe: "decision-admin" }, [
      el("h2", { id: "dialogue-membre-titre", texte: question }),
      el("label", {}, ["Motif ou note", motif]),
      el("p", { classe: "erreur", role: "alert", hidden: "" }),
      el("div", { classe: "actions-membre" }, [ok, annuler])
    ]);
    annuler.addEventListener("click", function () { d.close(); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      ok.disabled = true;
      corps.motif = motif.value;
      api("/action", corps).then(function (r) {
        d.close();
        apresDecision(corps, r, cible);
        return charger(true);
      }).catch(function (err) {
        ok.disabled = false;
        var p = form.querySelector(".erreur"); p.textContent = err.message; p.hidden = false;
      });
    });
    d.appendChild(form);
    d.showModal();
  }

  function apresDecision(corps, r, cible) {
    var s = r.synchro;
    var email = r.email || corps.email || (cible && cible.email);
    var texteSynchro = !s ? "" : s.faite ? " Cloudflare : adresse " + s.message + "." : s.manuelle
      ? (corps.action === "accepter" || corps.action === "reactiver" || corps.action === "ajouter"
        ? " À faire dans Cloudflare : ajouter " + email + " à la règle « Famille », puis cliquer « C’est fait dans Cloudflare »."
        : " À faire dans Cloudflare : retirer " + email + " de la règle « Famille » et révoquer ses sessions, puis cliquer « C’est fait dans Cloudflare ».")
      : " Échec de la synchronisation : " + s.message;
    var libelles = { accepter: "Demande acceptée.", refuser: "Demande refusée.", suspendre: "Accès suspendu.", revoquer: "Accès révoqué.",
      reactiver: "Accès réactivé.", ajouter: "Membre ajouté.", invitation: "Invitation notée.", "synchro-faite": "Report dans Cloudflare noté.",
      resynchroniser: "Synchronisation relancée.", importer: (r.ajoutes || 0) + " adresse(s) importée(s) depuis Cloudflare." };
    message((libelles[corps.action] || "C’est fait.") + texteSynchro, s && !s.faite && !s.manuelle);
    if (corps.action === "accepter" || corps.action === "ajouter") proposerInvitation({ email: email, prenom: cible && cible.prenom || corps.prenom });
  }

  function proposerInvitation(m) {
    var d = $("dialogue-membre");
    d.textContent = "";
    var envoye = el("button", { type: "button", classe: "bouton bouton--discret", texte: "Invitation envoyée : la noter" });
    var fermer = el("button", { type: "button", classe: "bouton bouton--discret", texte: "Plus tard" });
    envoye.addEventListener("click", function () {
      api("/action", { action: "invitation", email: m.email }).then(function () { d.close(); message("Invitation notée."); charger(true); })
        .catch(function (e) { message(e.message, true); });
    });
    fermer.addEventListener("click", function () { d.close(); });
    d.appendChild(el("div", { classe: "decision-admin" }, [
      el("h2", { id: "dialogue-membre-titre", texte: "Inviter " + (m.prenom || m.email) }),
      el("p", { texte: "Le message est préparé dans votre messagerie : vérifiez-le, envoyez-le, puis notez l’envoi. " +
        "Si la synchronisation n’est pas automatique, ajoutez d’abord l’adresse dans Cloudflare : sinon le code de connexion ne sera pas envoyé." }),
      el("div", { classe: "actions-membre" }, [el("a", { classe: "bouton", href: courrielInvitation(m), texte: "Préparer le courriel" }), envoye, fermer])
    ]));
    d.showModal();
  }

  function ajouterMembre() {
    var d = $("dialogue-membre");
    d.textContent = "";
    var champs = {
      email: el("input", { type: "email", required: "", autocomplete: "off", maxlength: "200" }),
      prenom: el("input", { type: "text", maxlength: "80" }),
      nom: el("input", { type: "text", maxlength: "80" }),
      lien: el("input", { type: "text", maxlength: "300", placeholder: "Par exemple : petite-fille de…" })
    };
    var ok = el("button", { type: "submit", classe: "bouton", texte: "Ajouter et autoriser" });
    var annuler = el("button", { type: "button", classe: "bouton bouton--discret", texte: "Annuler" });
    var form = el("form", { classe: "decision-admin" }, [
      el("h2", { id: "dialogue-membre-titre", texte: "Ajouter un membre" }),
      el("label", {}, ["Adresse électronique", champs.email]),
      el("label", {}, ["Prénom", champs.prenom]),
      el("label", {}, ["Nom", champs.nom]),
      el("label", {}, ["Lien avec la famille", champs.lien]),
      el("p", { classe: "erreur", role: "alert", hidden: "" }),
      el("div", { classe: "actions-membre" }, [ok, annuler])
    ]);
    annuler.addEventListener("click", function () { d.close(); });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var corps = { action: "ajouter" };
      Object.keys(champs).forEach(function (k) { corps[k] = champs[k].value.trim(); });
      ok.disabled = true;
      api("/action", corps).then(function (r) { d.close(); apresDecision(corps, r, corps); return charger(true); })
        .catch(function (err) { ok.disabled = false; var p = form.querySelector(".erreur"); p.textContent = err.message; p.hidden = false; });
    });
    d.appendChild(form);
    d.showModal();
    champs.email.focus();
  }

  // ——— Fiche d'un membre ———
  function ouvrirFiche(email) {
    var d = $("fiche-membre");
    d.textContent = "";
    d.appendChild(el("p", { texte: "Chargement…" }));
    d.showModal();
    api("/fiche?email=" + encodeURIComponent(email)).then(function (f) {
      var m = f.membre;
      d.textContent = "";
      var fermer = el("button", { type: "button", classe: "bouton bouton--discret", texte: "Fermer" });
      fermer.addEventListener("click", function () { d.close(); });
      var infos = [
        ["Adresse", m.email], ["Statut", m.statut], ["Lien avec la famille", m.lien || "—"], ["Origine", m.origine],
        ["Ajouté le", date(m.ajoute_le)], ["Autorisé le", date(m.autorise_le)], ["Invitation envoyée", date(m.invitation_le)],
        ["Première authentification", date(m.premiere_connexion)], ["Dernière authentification", date(m.derniere_connexion)],
        ["Authentifications", String(m.nb_connexions || 0)], ["Dernière visite", date(m.derniere_visite)], ["Visites", String(m.nb_visites || 0)],
        ["Cloudflare", m.synchro + (m.synchro_erreur ? " (" + m.synchro_erreur + ")" : "")]
      ];
      var visites = f.evenements.filter(function (e) { return e.type === "visite"; });
      var auth = f.evenements.filter(function (e) { return e.type === "authentification"; });
      d.appendChild(el("div", { classe: "fiche-membre__tete" }, [el("h2", { id: "fiche-membre-titre", texte: nomComplet(m) }), fermer]));
      d.appendChild(el("dl", { classe: "infos-membre" }, infos.reduce(function (acc, x) {
        acc.push(el("dt", { texte: x[0] })); acc.push(el("dd", { texte: x[1] })); return acc;
      }, [])));
      d.appendChild(el("h3", { texte: "Visites (" + visites.length + ", " + f.conservation_jours + " derniers jours au plus)" }));
      d.appendChild(visites.length ? el("ol", { classe: "historique-membre" }, visites.map(function (v) {
        return el("li", { texte: date(v.debut) + " — " + duree(v.debut, v.fin) });
      })) : el("p", { classe: "discret", texte: "Aucune visite enregistrée." }));
      d.appendChild(el("h3", { texte: "Authentifications (" + auth.length + ")" }));
      d.appendChild(auth.length ? el("ol", { classe: "historique-membre" }, auth.map(function (a) { return el("li", { texte: date(a.debut) }); }))
        : el("p", { classe: "discret", texte: "Aucune authentification enregistrée." }));
      if (f.demandes.length) {
        d.appendChild(el("h3", { texte: "Demandes d’accès" }));
        d.appendChild(el("ul", { classe: "historique-membre" }, f.demandes.map(function (x) {
          return el("li", { texte: date(x.cree_le) + " — " + x.statut + (x.message ? " — « " + x.message + " »" : "") });
        })));
      }
      d.appendChild(el("h3", { texte: "Journal" }));
      d.appendChild(f.journal.length ? el("ol", { classe: "historique-membre" }, f.journal.map(function (j) {
        return el("li", { texte: date(j.le) + " — " + j.action + (j.detail ? " : " + j.detail : "") + " (" + j.par + ")" });
      })) : el("p", { classe: "discret", texte: "Rien pour l’instant." }));
    }).catch(function (e) { d.textContent = ""; d.appendChild(el("p", { classe: "erreur", texte: e.message })); });
  }

  function rendreJournal() {
    var zone = $("journal-membres");
    zone.textContent = "";
    donnees.journal.slice(0, 60).forEach(function (j) {
      zone.appendChild(el("li", {}, [el("time", { datetime: j.le, texte: date(j.le) }), " " + j.action + (j.email ? " — " + j.email : "") +
        (j.detail ? " : " + j.detail : "") + " (" + j.par + ")"]));
    });
    if (!donnees.journal.length) zone.appendChild(el("li", { classe: "discret", texte: "Aucune décision pour l’instant." }));
  }

  function rendre() {
    rendreIndicateurs();
    rendreAlertes();
    rendreDemandes();
    rendreMembres();
    rendreJournal();
  }

  $("etat-demandes").addEventListener("change", rendreDemandes);
  $("statut-membres").addEventListener("change", function () { filtreIndicateur = $("statut-membres").value; rendreMembres(); rendreIndicateurs(); });
  $("q-membres").addEventListener("input", rendreMembres);
  $("ajouter-membre").addEventListener("click", ajouterMembre);
  $("importer-cloudflare").addEventListener("click", function () {
    decider({ action: "importer" }, "Importer les adresses déjà autorisées dans la règle Cloudflare ?", null);
  });
  charger();
})();
