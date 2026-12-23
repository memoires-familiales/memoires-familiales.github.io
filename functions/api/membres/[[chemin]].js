// Gestion des membres de l’espace famille (réservée à l’administrateur) et journal des visites.
//   GET  /api/membres            tableau de bord : demandes, membres, compteurs, écarts avec Cloudflare
//   GET  /api/membres/fiche      fiche d’un membre (?email=) avec l’historique des connexions et visites
//   GET  /api/membres/export     liste des membres (?format=csv|json)
//   POST /api/membres/action     décision de l’administrateur (accepter, refuser, suspendre…)
//   POST /api/membres/visite     appelé par chaque page de l’espace famille (tout membre connecté)
import { identiteAccess, estAdministrateur } from "../../_lib/acces.js";
import {
  preparer, reponse, erreur, texte, adresseValide, maintenantISO, journal, purger,
  cloudflareConfigure, lirePolitique, emailsPolitique, ouvrirAcces, fermerAcces, placesUtilisees,
  PLACES_ACCESS, CONSERVATION_JOURS, PAUSE_VISITE_MIN
} from "../../_lib/membres.js";
import { enApercu } from "../../_lib/confidentialite.js";

const INACTIF_JOURS = 60;
const SAUVEGARDE_ALERTE_JOURS = 9;   // sauvegarde hebdomadaire (dépôt privé sauvegardes-famille) : alerte au-delà
const il_y_a = jours => new Date(Date.now() - jours * 86400_000).toISOString();

// Dernière sauvegarde notée dans la table « sauvegardes » par l'automatisation du dépôt
// memoires-familiales/sauvegardes-famille. null si la table n'existe pas encore.
async function derniereSauvegarde(db) {
  try {
    return await db.prepare("SELECT le, fichier, octets, lignes, baisses FROM sauvegardes ORDER BY le DESC LIMIT 1").first() || null;
  } catch {
    return null;
  }
}

async function enregistrerVisite(db, email, iat) {
  const maintenant = maintenantISO();
  const authentification = iat ? new Date(iat * 1000).toISOString() : "";
  let nouvelleConnexion = false;
  if (authentification) {
    const r = await db.prepare(`INSERT OR IGNORE INTO evenements_membres (email, type, debut, fin)
      VALUES (?1, 'authentification', ?2, ?2)`).bind(email, authentification).run();
    nouvelleConnexion = Boolean(r.meta?.changes);
  }
  const derniere = await db.prepare(`SELECT id, fin FROM evenements_membres WHERE email = ?1 AND type = 'visite'
    ORDER BY fin DESC LIMIT 1`).bind(email).first();
  const nouvelleVisite = !derniere || derniere.fin < new Date(Date.now() - PAUSE_VISITE_MIN * 60_000).toISOString();
  const premiere = authentification || maintenant;
  const ajout = await db.prepare(`INSERT OR IGNORE INTO membres (email, statut, origine, ajoute_le, autorise_le, synchro, synchro_le)
    VALUES (?1, 'autorisé', 'déjà autorisé dans Cloudflare (repéré à sa connexion)', ?2, ?2, 'à jour', ?2)`).bind(email, maintenant).run();
  const ops = [
    nouvelleVisite
      ? db.prepare("INSERT INTO evenements_membres (email, type, debut, fin) VALUES (?1, 'visite', ?2, ?2)").bind(email, maintenant)
      : db.prepare("UPDATE evenements_membres SET fin = ?2 WHERE id = ?1").bind(derniere.id, maintenant),
    db.prepare(`UPDATE membres SET derniere_visite = ?2, nb_visites = nb_visites + ?3,
        premiere_connexion = CASE WHEN premiere_connexion IS NULL OR premiere_connexion > ?4 THEN ?4 ELSE premiere_connexion END,
        derniere_connexion = CASE WHEN ?5 = 1 THEN ?4 ELSE COALESCE(derniere_connexion, ?4) END,
        nb_connexions = nb_connexions + ?5
      WHERE email = ?1`).bind(email, maintenant, nouvelleVisite ? 1 : 0, premiere, nouvelleConnexion ? 1 : 0)
  ];
  if (ajout.meta?.changes) ops.push(journal(db, { email, action: "membre repéré", par: "connexion",
    detail: "Adresse déjà autorisée dans Cloudflare Access, enregistrée à sa première visite." }));
  if (nouvelleVisite) {
    const m = await db.prepare("SELECT statut FROM membres WHERE email = ?1").bind(email).first();
    if (m && m.statut !== "autorisé") ops.push(journal(db, { email, action: "connexion malgré le statut", par: "connexion",
      detail: `Visite d’un compte ${m.statut} : l’accès est encore ouvert dans Cloudflare.` }));
  }
  await db.batch(ops);
  if (nouvelleVisite) await purger(db);
}

async function appliquerCloudflare(env, db, email, ouvrir, par) {
  if (!cloudflareConfigure(env)) {
    return { faite: false, manuelle: true, message: "Synchronisation automatique non configurée : à reporter dans Cloudflare." };
  }
  try {
    const message = ouvrir ? await ouvrirAcces(env, email) : await fermerAcces(env, email);
    await db.batch([
      db.prepare("UPDATE membres SET synchro = 'à jour', synchro_le = ?2, synchro_erreur = NULL WHERE email = ?1").bind(email, maintenantISO()),
      journal(db, { email, action: "synchronisation Cloudflare", par, detail: (ouvrir ? "Accès ouvert : adresse " : "Accès fermé : adresse ") + message })
    ]);
    return { faite: true, message };
  } catch (e) {
    await db.batch([
      db.prepare("UPDATE membres SET synchro = 'erreur', synchro_le = ?2, synchro_erreur = ?3 WHERE email = ?1").bind(email, maintenantISO(), e.message.slice(0, 500)),
      journal(db, { email, action: "échec de synchronisation", par, detail: e.message })
    ]);
    return { faite: false, message: e.message };
  }
}

async function ecarts(env, membres) {
  if (!cloudflareConfigure(env)) return null;
  try {
    const politique = await lirePolitique(env);
    const dansCF = new Set(emailsPolitique(politique));
    const connus = new Map(membres.map(m => [m.email, m]));
    const autres = (politique.include || []).filter(r => !r?.email).map(r => Object.keys(r || {})[0] || "inconnue");
    return {
      politique: politique.name || "",
      inconnus: [...dansCF].filter(e => !connus.has(e)),
      a_ouvrir: membres.filter(m => m.statut === "autorisé" && !dansCF.has(m.email)).map(m => m.email),
      a_fermer: membres.filter(m => m.statut !== "autorisé" && dansCF.has(m.email)).map(m => m.email),
      autres_regles: autres,
      places_utilisees: await placesUtilisees(env)
    };
  } catch (e) {
    return { erreur: e.message };
  }
}

async function tableau(env, db, admin) {
  await purger(db);
  const [demandes, membres, journ, stats, alertes] = await Promise.all([
    db.prepare(`SELECT id, cree_le, prenom, nom, email, lien, message, statut, decide_le, decide_par, motif
      FROM demandes_acces ORDER BY (statut = 'en attente') DESC, id DESC LIMIT 500`).all(),
    db.prepare("SELECT * FROM membres ORDER BY statut, nom, prenom, email").all(),
    db.prepare("SELECT * FROM journal_membres ORDER BY id DESC LIMIT 200").all(),
    db.prepare(`SELECT
        (SELECT COUNT(DISTINCT email) FROM evenements_membres WHERE type = 'visite' AND fin > ?1) AS visiteurs7,
        (SELECT COUNT(DISTINCT email) FROM evenements_membres WHERE type = 'visite' AND fin > ?2) AS visiteurs30`)
      .bind(il_y_a(7), il_y_a(30)).first(),
    db.prepare(`SELECT DISTINCT m.email, m.statut FROM membres m JOIN evenements_membres e ON e.email = m.email
      WHERE m.statut <> 'autorisé' AND e.type = 'visite'
        AND e.fin > COALESCE((SELECT MAX(le) FROM journal_membres j WHERE j.email = m.email AND j.action IN ('suspendu', 'révoqué')), '')`).all()
  ]);
  const liste = membres.results || [];
  const autorises = liste.filter(m => m.statut === "autorisé");
  const cf = await ecarts(env, liste);
  const sauvegarde = await derniereSauvegarde(db);
  const placesUtil = cf?.places_utilisees ?? null;
  return {
    admin, places: PLACES_ACCESS, conservation_jours: CONSERVATION_JOURS, inactif_jours: INACTIF_JOURS,
    cloudflare: { configure: cloudflareConfigure(env), ...(cf || {}) },
    indicateurs: {
      en_attente: (demandes.results || []).filter(d => d.statut === "en attente").length,
      autorises: autorises.length,
      inscrits: autorises.filter(m => m.premiere_connexion).length,
      places_restantes: PLACES_ACCESS - (placesUtil ?? autorises.length),
      places_source: placesUtil == null ? "estimation d’après les comptes autorisés" : "sièges consommés dans Cloudflare",
      visiteurs7: stats.visiteurs7, visiteurs30: stats.visiteurs30,
      inactifs: autorises.filter(m => !m.derniere_visite || m.derniere_visite < il_y_a(INACTIF_JOURS)).length,
      a_synchroniser: liste.filter(m => m.synchro !== "à jour").length
    },
    alertes: alertes.results || [],
    sauvegarde, sauvegarde_alerte_jours: SAUVEGARDE_ALERTE_JOURS,
    demandes: demandes.results || [], membres: liste, journal: journ.results || []
  };
}

function csv(lignes, colonnes) {
  const cell = v => { const s = v == null ? "" : String(v); return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "﻿" + [colonnes.join(";"), ...lignes.map(l => colonnes.map(c => cell(l[c])).join(";"))].join("\r\n") + "\r\n";
}

async function action(env, db, admin, c) {
  const quoi = texte(c.action, 40);
  const motif = texte(c.motif, 1000);
  const maintenant = maintenantISO();
  const adresseAdmin = admin;

  if (quoi === "accepter" || quoi === "refuser") {
    const id = Number(c.demande);
    if (!Number.isSafeInteger(id)) return erreur(400, "demande", "Demande inconnue.");
    const d = await db.prepare("SELECT * FROM demandes_acces WHERE id = ?1").bind(id).first();
    if (!d) return erreur(404, "demande", "Demande introuvable.");
    if (d.statut === "acceptée") return erreur(409, "statut", "Cette demande est déjà acceptée.");
    if (quoi === "refuser") {
      if (d.statut !== "en attente") return erreur(409, "statut", "Cette demande est déjà traitée.");
      await db.batch([
        db.prepare("UPDATE demandes_acces SET statut = 'refusée', decide_le = ?2, decide_par = ?3, motif = ?4 WHERE id = ?1").bind(id, maintenant, admin, motif),
        journal(db, { email: d.email, demande: id, action: "demande refusée", par: admin, detail: motif })
      ]);
      return reponse({ ok: true });
    }
    await db.batch([
      db.prepare("UPDATE demandes_acces SET statut = 'acceptée', decide_le = ?2, decide_par = ?3, motif = ?4 WHERE id = ?1").bind(id, maintenant, admin, motif),
      db.prepare(`INSERT INTO membres (email, prenom, nom, lien, statut, origine, demande_id, ajoute_le, autorise_le, synchro)
          VALUES (?1, ?2, ?3, ?4, 'autorisé', 'demande d’accès', ?5, ?6, ?6, 'à faire')
        ON CONFLICT (email) DO UPDATE SET prenom = excluded.prenom, nom = excluded.nom,
          lien = CASE WHEN excluded.lien = '' THEN membres.lien ELSE excluded.lien END,
          statut = 'autorisé', demande_id = excluded.demande_id, autorise_le = excluded.autorise_le, synchro = 'à faire'`)
        .bind(d.email, d.prenom, d.nom, d.lien, id, maintenant),
      journal(db, { email: d.email, demande: id, action: "demande acceptée", par: admin, detail: motif })
    ]);
    const synchro = await appliquerCloudflare(env, db, d.email, true, admin);
    return reponse({ ok: true, email: d.email, synchro });
  }

  if (quoi === "importer") {
    if (!cloudflareConfigure(env)) return erreur(400, "cloudflare", "Synchronisation Cloudflare non configurée.");
    const emails = emailsPolitique(await lirePolitique(env));
    const ops = emails.flatMap(e => [
      db.prepare(`INSERT OR IGNORE INTO membres (email, statut, origine, ajoute_le, autorise_le, synchro, synchro_le)
        VALUES (?1, 'autorisé', 'déjà autorisé dans Cloudflare (importé)', ?2, ?2, 'à jour', ?2)`).bind(e, maintenant)
    ]);
    const avant = (await db.prepare("SELECT COUNT(*) AS n FROM membres").first()).n;
    if (ops.length) await db.batch(ops);
    const apres = (await db.prepare("SELECT COUNT(*) AS n FROM membres").first()).n;
    await journal(db, { action: "import depuis Cloudflare", par: admin, detail: `${apres - avant} adresse(s) ajoutée(s) sur ${emails.length}` }).run();
    return reponse({ ok: true, ajoutes: apres - avant });
  }

  const email = texte(c.email, 200).toLowerCase();
  if (!adresseValide(email)) return erreur(400, "email", "Adresse électronique invalide.");

  if (quoi === "ajouter") {
    const existe = await db.prepare("SELECT statut FROM membres WHERE email = ?1").bind(email).first();
    if (existe) return erreur(409, "existe", `Ce membre existe déjà (${existe.statut}).`);
    await db.batch([
      db.prepare(`INSERT INTO membres (email, prenom, nom, lien, statut, origine, ajoute_le, autorise_le, synchro)
        VALUES (?1, ?2, ?3, ?4, 'autorisé', 'ajout par l’administrateur', ?5, ?5, 'à faire')`)
        .bind(email, texte(c.prenom, 80), texte(c.nom, 80), texte(c.lien, 300), maintenant),
      journal(db, { email, action: "membre ajouté", par: admin, detail: motif })
    ]);
    return reponse({ ok: true, email, synchro: await appliquerCloudflare(env, db, email, true, admin) });
  }

  const m = await db.prepare("SELECT * FROM membres WHERE email = ?1").bind(email).first();
  if (!m) return erreur(404, "membre", "Membre introuvable.");

  if (quoi === "suspendre" || quoi === "revoquer") {
    if (email === adresseAdmin) return erreur(400, "admin", "Le compte administrateur ne peut pas être suspendu ici.");
    const statut = quoi === "suspendre" ? "suspendu" : "révoqué";
    if (m.statut === statut) return erreur(409, "statut", `Ce compte est déjà ${statut}.`);
    await db.batch([
      db.prepare("UPDATE membres SET statut = ?2, synchro = 'à faire' WHERE email = ?1").bind(email, statut),
      journal(db, { email, action: statut, par: admin, detail: motif })
    ]);
    return reponse({ ok: true, synchro: await appliquerCloudflare(env, db, email, false, admin) });
  }
  if (quoi === "reactiver") {
    if (m.statut === "autorisé") return erreur(409, "statut", "Ce compte est déjà autorisé.");
    await db.batch([
      db.prepare("UPDATE membres SET statut = 'autorisé', autorise_le = ?2, synchro = 'à faire' WHERE email = ?1").bind(email, maintenant),
      journal(db, { email, action: "réactivé", par: admin, detail: motif })
    ]);
    return reponse({ ok: true, synchro: await appliquerCloudflare(env, db, email, true, admin) });
  }
  if (quoi === "resynchroniser") {
    return reponse({ ok: true, synchro: await appliquerCloudflare(env, db, email, m.statut === "autorisé", admin) });
  }
  if (quoi === "invitation") {
    await db.batch([
      db.prepare("UPDATE membres SET invitation_le = ?2 WHERE email = ?1").bind(email, maintenant),
      journal(db, { email, action: "invitation envoyée", par: admin, detail: motif })
    ]);
    return reponse({ ok: true });
  }
  if (quoi === "synchro-faite") {
    await db.batch([
      db.prepare("UPDATE membres SET synchro = 'à jour', synchro_le = ?2, synchro_erreur = NULL WHERE email = ?1").bind(email, maintenant),
      journal(db, { email, action: "report manuel dans Cloudflare", par: admin,
        detail: m.statut === "autorisé" ? "Adresse ajoutée à la règle « Famille »." : "Adresse retirée de la règle et sessions révoquées." })
    ]);
    return reponse({ ok: true });
  }
  return erreur(400, "action", "Action inconnue.");
}

export async function onRequest({ request, env, params }) {
  const chemin = (Array.isArray(params.chemin) ? params.chemin : params.chemin ? [params.chemin] : []).join("/");
  const db = env.CORRECTIONS;
  const origine = request.headers.get("Origin");
  if (request.method === "POST" && origine && origine !== new URL(request.url).origin) {
    return erreur(403, "origine", "Requête refusée.");
  }

  const { email, iat } = await identiteAccess(request, env);
  if (chemin === "visite") {
    if (request.method !== "POST") return erreur(405, "methode", "Méthode non prise en charge.");
    if (!email) return erreur(401, "connexion", "Connexion requise.");
    if (enApercu(request)) return reponse(null, 204);   // « Voir comme un membre » ne compte pas comme une visite
    if (!db) return reponse(null, 204);
    await preparer(db);
    await enregistrerVisite(db, email, iat);
    return reponse(null, 204);
  }

  if (!estAdministrateur(email, env)) return erreur(403, "admin", "Réservé à l’administrateur de l’espace famille.");
  if (!db) return erreur(503, "base", "Base de données non reliée (liaison CORRECTIONS).");
  await preparer(db);

  if (request.method === "GET" && chemin === "") return reponse(await tableau(env, db, email));
  if (request.method === "GET" && chemin === "fiche") {
    const cible = texte(new URL(request.url).searchParams.get("email"), 200).toLowerCase();
    const membre = await db.prepare("SELECT * FROM membres WHERE email = ?1").bind(cible).first();
    if (!membre) return erreur(404, "membre", "Membre introuvable.");
    const [evenements, journ, demandes] = await Promise.all([
      db.prepare("SELECT type, debut, fin FROM evenements_membres WHERE email = ?1 ORDER BY debut DESC LIMIT 300").bind(cible).all(),
      db.prepare("SELECT le, action, par, detail FROM journal_membres WHERE email = ?1 ORDER BY id DESC LIMIT 200").bind(cible).all(),
      db.prepare("SELECT id, cree_le, prenom, nom, lien, message, statut, decide_le, motif FROM demandes_acces WHERE email = ?1 ORDER BY id DESC").bind(cible).all()
    ]);
    return reponse({ membre, evenements: evenements.results || [], journal: journ.results || [], demandes: demandes.results || [],
      conservation_jours: CONSERVATION_JOURS });
  }
  if (request.method === "GET" && chemin === "export") {
    const lignes = (await db.prepare("SELECT * FROM membres ORDER BY nom, prenom, email").all()).results || [];
    if (new URL(request.url).searchParams.get("format") === "json") return reponse(lignes);
    const colonnes = ["email", "prenom", "nom", "lien", "statut", "origine", "ajoute_le", "autorise_le", "invitation_le",
      "premiere_connexion", "derniere_connexion", "nb_connexions", "derniere_visite", "nb_visites", "synchro"];
    return new Response(csv(lignes, colonnes), { headers: {
      "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="membres-espace-famille-${maintenantISO().slice(0, 10)}.csv"` } });
  }
  if (request.method === "POST" && chemin === "action") {
    let corps;
    try { corps = JSON.parse(await request.text()); } catch { return erreur(400, "format", "Requête illisible."); }
    return action(env, db, email, corps || {});
  }
  return erreur(404, "introuvable", "Adresse inconnue.");
}

