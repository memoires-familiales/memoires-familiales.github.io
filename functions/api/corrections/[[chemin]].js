// Base D1 commune aux corrections sur les photos, les films et les fiches de l’arbre.
import { courrielAccess, estAdministrateur } from "../../_lib/acces.js";
import { estPrivee, enApercu, champsProposes, tableauAttente } from "../../_lib/confidentialite.js";

const STATUTS = ["proposée", "confirmée", "à vérifier", "appliquée", "rejetée"];
// Statuts dont la valeur retenue s'affiche sur le site (assets/js/corrections-validees.js)
const ACCEPTEES = ["confirmée", "appliquée"];
// Une proposition peut être retirée par son auteur tant que l'administrateur ne l'a pas tranchée.
// Elle n'est pas effacée : statut « retirée », visible du seul administrateur.
const RETIRABLES = ["proposée", "à vérifier"];
const RETIREE = "retirée";
const TAILLE_MAX = 20000;
let tablesPretes;

function reponse(donnees, statut = 200, entetes = {}) {
  return new Response(typeof donnees === "string" ? donnees : JSON.stringify(donnees), {
    status: statut,
    headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff" }, entetes)
  });
}
function erreur(statut, code, message) { return reponse({ erreur: code, message }, statut); }

async function preparer(db) {
  if (!tablesPretes) tablesPretes = db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS corrections (
      id INTEGER PRIMARY KEY AUTOINCREMENT, cree_le TEXT NOT NULL,
      photo_numero TEXT, photo_id TEXT, actuel TEXT, propose TEXT NOT NULL, certitude TEXT,
      auteur_nom TEXT, auteur_email TEXT, statut TEXT NOT NULL DEFAULT 'proposée',
      statut_par TEXT, statut_le TEXT, note TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS avis (
      id INTEGER PRIMARY KEY AUTOINCREMENT, correction_id INTEGER NOT NULL, cree_le TEXT NOT NULL,
      avis TEXT NOT NULL, nom TEXT, email TEXT, personne TEXT NOT NULL,
      UNIQUE (correction_id, personne))`),
    db.prepare("CREATE INDEX IF NOT EXISTS corrections_photo ON corrections (photo_numero, photo_id)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS decisions_corrections (
      correction_id INTEGER NOT NULL, revision INTEGER NOT NULL, decide_le TEXT NOT NULL,
      statut TEXT NOT NULL, courriel TEXT NOT NULL, note TEXT NOT NULL, retenue TEXT,
      PRIMARY KEY (correction_id, revision), FOREIGN KEY (correction_id) REFERENCES corrections(id))`),
    db.prepare(`CREATE TRIGGER IF NOT EXISTS decisions_corrections_statut
      AFTER INSERT ON decisions_corrections BEGIN
        UPDATE corrections SET statut = NEW.statut, statut_le = NEW.decide_le WHERE id = NEW.correction_id;
      END`),
    db.prepare(`INSERT OR IGNORE INTO decisions_corrections (correction_id, revision, decide_le, statut, courriel, note)
      SELECT id, 0, statut_le, statut, COALESCE(statut_par, ''), COALESCE(note, '') FROM corrections
      WHERE statut_le IS NOT NULL AND statut_le <> ''
        AND NOT EXISTS (SELECT 1 FROM decisions_corrections WHERE correction_id = corrections.id)`)
  ]).catch(e => { tablesPretes = null; throw e; });
  await tablesPretes;
}

// Prénom et nom de la personne connectée, d'après sa fiche de membre (table « membres »,
// gérée depuis /administration/membres). Vide si l'adresse n'y figure pas ou sans nom.
async function nomMembre(db, email) {
  if (!db || !email) return "";
  try {
    const m = await db.prepare("SELECT prenom, nom FROM membres WHERE lower(email) = lower(?1)").bind(email).first();
    return m ? [m.prenom, m.nom].map(v => String(v || "").trim()).filter(Boolean).join(" ").slice(0, 120) : "";
  } catch (e) { return ""; } // table des membres pas encore créée
}

function lireJSON(texte, defaut) { try { return JSON.parse(texte); } catch (e) { return defaut; } }
function listeValeurs(v) { return Array.isArray(v) ? v.filter(Boolean) : []; }
function texte(v, max) { return typeof v === "string" ? v.trim().slice(0, max) : ""; }

function propositionRetenue(p, personne) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const remarque = texte(p.remarque, 3000);
  if (personne) {
    const champ = texte(p.champ, 120);
    return champ && remarque ? { champ, remarque, source: texte(p.source, 1500) } : null;
  }
  const retenue = {
    date: texte(p.date, 200), lieu: texte(p.lieu, 500), evenement: texte(p.evenement, 500), remarque,
    remplacer: listeValeurs(p.remplacer).map(r => ({
      avant: texte(r.avant, 300), apres: texte(r.apres, 300), nouveau: r.nouveau === true
    })).filter(r => r.avant && r.apres && r.avant !== r.apres),
    retirer: listeValeurs(p.retirer).map(n => texte(n, 300)).filter(Boolean),
    ajouter: listeValeurs(p.ajouter).map(x => ({
      nom: texte(x.nom, 300), position: texte(x.position, 300), nouveau: x.nouveau === true
    })).filter(x => x.nom)
  };
  return Object.values(retenue).some(v => v.length) ? retenue : null;
}

// Correction acceptée telle qu'elle s'affiche sur le site : la valeur retenue et de quoi l'appliquer,
// jamais son auteur, sa certitude, ses avis ni la proposition d'origine.
function validee(c) {
  const v = c.valeur || {}, a = c.actuel || {};
  const valeur = c.personne ? { champ: v.champ, remarque: v.remarque } : {
    date: v.date, lieu: v.lieu, evenement: v.evenement, retirer: listeValeurs(v.retirer),
    remplacer: listeValeurs(v.remplacer).map(r => ({ avant: r.avant, apres: r.apres })),
    ajouter: listeValeurs(v.ajouter).map(x => ({ nom: x.nom }))
  };
  return { id: c.id, statut: c.statut, photo: c.photo, film: c.film, personne: c.personne, verification: c.verification, validee: true,
    actuel: c.personne ? {} : { date: a.date, lieu: a.lieu, evenement: a.evenement }, valeur };
}

// admin : tableau de modération et exports (toutes les données). privees : les propositions privées
// des autres sont lisibles (l'administrateur qui consulte le site, hors « Voir comme un membre »).
async function lister(db, photo, personne, admin, film, email, privees) {
  const condition = personne ? " WHERE json_extract(actuel, '$.personne.id') = ?1"
    : film ? " WHERE json_extract(actuel, '$.film.id') = ?1"
    : photo ? " WHERE photo_numero = ?1 OR photo_id = ?1" : "";
  const valeur = personne || film || photo;
  const sql = "SELECT * FROM corrections" + condition + " ORDER BY id DESC";
  const lignes = ((await (condition ? db.prepare(sql).bind(valeur) : db.prepare(sql)).all()).results || [])
    .filter(l => admin || l.statut !== RETIREE);
  if (!lignes.length) return [];
  const ids = new Set(lignes.map(l => l.id));
  const avis = new Map();
  const votes = condition
    ? db.prepare("SELECT correction_id, avis, nom, email, cree_le FROM avis WHERE correction_id IN (SELECT id FROM corrections" + condition + ") ORDER BY id").bind(valeur)
    : db.prepare("SELECT correction_id, avis, nom, email, cree_le FROM avis ORDER BY id");
  for (const a of (await votes.all()).results || []) {
    if (!avis.has(a.correction_id)) avis.set(a.correction_id, []);
    avis.get(a.correction_id).push(a);
  }
  // Historique des décisions : complet pour l'administrateur ; pour les autres, seulement
  // la date de décision et la valeur retenue (affichée sur le site), jamais les notes.
  const decisions = new Map();
  const historique = await db.prepare("SELECT * FROM decisions_corrections ORDER BY correction_id, revision DESC").all();
  for (const d of historique.results || []) {
    if (!ids.has(d.correction_id)) continue;
    if (!decisions.has(d.correction_id)) decisions.set(d.correction_id, []);
    decisions.get(d.correction_id).push({ revision: d.revision, date: d.decide_le,
      statut: d.statut, courriel: d.courriel, note: d.note, retenue: lireJSON(d.retenue, null) });
  }
  const moi = String(email || "").toLowerCase();
  return lignes.map(l => {
    const siens = avis.get(l.id) || [];
    const actuel = lireJSON(l.actuel, {}) || {};
    const historique = decisions.get(l.id) || [];
    const retenue = historique.find(d => d.retenue)?.retenue || null;
    const mien = !!moi && String(l.auteur_email || "").toLowerCase() === moi;
    const correction = {
      personne: actuel.personne || null,
      film: actuel.film || null,
      // Question posée par le site sur une date déjà affichée (voir « verifier ») : personne n'a rien proposé
      verification: actuel.verification || undefined,
      id: l.id, cree_le: l.cree_le, photo: { numero: l.photo_numero || "", id: l.photo_id || "" },
      actuel, propose: lireJSON(l.propose, {}), certitude: l.certitude || "",
      // Qui propose et qui donne son avis ne se lit que dans l'administration (Samuel, 26/12/2026)
      auteur: { nom: admin || mien ? l.auteur_nom || "" : "", email: admin ? l.auteur_email || "" : (l.auteur_email ? "connecté(e)" : "") },
      statut: l.statut,
      mien,
      privee: estPrivee(l.certitude),
      avis: {
        confirme: siens.filter(a => a.avis === "confirme").length,
        doute: siens.filter(a => a.avis === "doute").length,
        ...(admin ? { liste: siens.map(a => ({ avis: a.avis, nom: a.nom || a.email || "", cree_le: a.cree_le })) } : {})
      },
      mon_avis: (moi && siens.find(a => String(a.email || "").toLowerCase() === moi)?.avis) || ""
    };
    // Ce qui s'affiche sur le site : la valeur retenue par la modération, sinon la proposition
    if (ACCEPTEES.includes(l.statut)) correction.valeur = retenue || correction.propose;
    // L'auteur suit ses propositions : date de la décision et version retenue si elle a été modifiée
    if (mien && !admin) {
      correction.statut_le = historique[0]?.date || l.statut_le || "";
      correction.retenue = retenue;
    }
    if (admin) {
      correction.revision = historique[0]?.revision || 0;
      correction.retenue = retenue;
      correction.historique = historique;
      correction.statut_par = historique[0]?.courriel || l.statut_par || "";
      correction.statut_le = historique[0]?.date || l.statut_le || "";
      correction.note = historique[0]?.note ?? l.note ?? "";
      if (!historique.length && l.statut_le) historique.push({
        revision: 0, date: l.statut_le, statut: l.statut, courriel: l.statut_par || "", note: l.note || ""
      });
    }
    return correction;
  }).filter(c => admin || privees || c.mien || !c.privee || ACCEPTEES.includes(c.statut));
}

async function lireAvis(db, corps, email) {
  const avis = ["confirme", "doute"].includes(corps.avis) ? corps.avis : "";
  const nom = await nomMembre(db, email) || String(corps.nom || "").trim().slice(0, 120);
  if (!avis) return { refus: erreur(400, "avis", "Avis inconnu.") };
  if (!nom && !email) return { refus: erreur(400, "nom", "Indiquez votre nom.") };
  return { avis, nom };
}
// Une voix par personne et par proposition : la dernière compte
function enregistrerAvis(db, id, { avis, nom }, email, maintenant) {
  return db.prepare(`INSERT INTO avis (correction_id, cree_le, avis, nom, email, personne) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT (correction_id, personne) DO UPDATE SET avis = excluded.avis, cree_le = excluded.cree_le, nom = excluded.nom`)
    .bind(id, maintenant, avis, nom, email, email || "nom:" + nom.toLowerCase()).run();
}

function enCSV(corrections) {
  const champ = v => {
    let s = v == null ? "" : String(v);
    if (/^\s*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
    return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const tete = ["id", "cree_le", "photo", "photo_id", "date_actuelle", "date_proposee", "lieu_actuel", "lieu_propose",
    "evenement_actuel", "evenement_propose", "personnes_a_remplacer", "personnes_a_retirer", "personnes_a_ajouter",
    "remarque", "certitude", "auteur", "auteur_email", "statut", "confirmations", "doutes", "propose_json", "personne_id", "personne_nom",
    "note_decision", "date_decision", "proposition_initiale_json", "champ_fiche", "source_fiche", "film_id", "film_titre"];
  const lignes = corrections.map(c => {
    const p = c.retenue || c.propose || {}, a = c.actuel || {};
    return [c.id, c.cree_le, c.photo.numero, c.photo.id, a.date, p.date, a.lieu, p.lieu, a.evenement, p.evenement,
      listeValeurs(p.remplacer).map(r => r.avant + " → " + r.apres).join(" ; "), listeValeurs(p.retirer).join(" ; "),
      listeValeurs(p.ajouter).map(x => x.nom + (x.position ? " (" + x.position + ")" : "")).join(" ; "),
      p.remarque, c.certitude, c.auteur.nom, c.auteur.email, c.statut, c.avis.confirme, c.avis.doute, JSON.stringify(p), c.personne?.id || "", c.personne?.nom || "",
      c.note, c.statut_le, JSON.stringify(c.propose), p.champ, p.source, c.film?.id || "", c.film?.titre || ""
    ].map(champ).join(";");
  });
  return "﻿" + tete.join(";") + "\n" + lignes.join("\n") + "\n";
}

// Informations déjà proposées et pas encore tranchées, sous une forme qui ne désigne rien
// (functions/_lib/confidentialite.js) : « Au fil » ne les redemande pas.
async function enAttente(db, env) {
  const lignes = (await db.prepare(`SELECT photo_id, photo_numero, actuel, propose FROM corrections
    WHERE statut IN (${RETIRABLES.map(s => `'${s}'`).join(", ")})`).all()).results || [];
  const cles = lignes.flatMap(l => {
    const actuel = lireJSON(l.actuel, {}) || {};
    const id = actuel.film?.id || l.photo_id || l.photo_numero;
    return id && !actuel.personne && !actuel.verification ? champsProposes(lireJSON(l.propose, {})).map(champ => [id, champ]) : [];
  });
  return tableauAttente(cles, String(env.CLE_TELE || ""));
}

// Corrections validées, telles que la famille les voit sur le site (aussi pour les télés connectées : functions/tele/api/).
export async function correctionsAcceptees(db) {
  await preparer(db);
  return (await lister(db, "", "", false, "", "", false)).filter(c => ACCEPTEES.includes(c.statut)).map(validee);
}

export async function onRequest(contexte) {
  const { request: requete, env, params } = contexte;
  const chemin = [].concat(params.chemin || []).filter(Boolean);
  const db = env.CORRECTIONS;
  const email = await courrielAccess(requete, env);
  const apercu = enApercu(requete);
  const estResponsable = !apercu && estAdministrateur(email, env);
  const url = new URL(requete.url);
  const format = url.searchParams.get("format");
  const listeAdmin = !chemin.length && requete.method === "GET" && (format || url.searchParams.has("moderation"));
  const decisionAdmin = chemin[1] === "statut";
  if ((listeAdmin || decisionAdmin) && !estResponsable) {
    return erreur(403, "interdit", "Cette action est réservée à l’administrateur.");
  }

  if (chemin.length === 1 && chemin[0] === "etat" && requete.method === "GET") {
    return reponse({ base: !!db, email, responsable: estResponsable, nom: await nomMembre(db, email),
      ...(apercu && estAdministrateur(email, env) ? { apercu: true } : {}) });
  }
  if (!db) return erreur(503, "base-absente", "La base des corrections n'est pas encore reliée à l'espace famille.");
  await preparer(db);

  // ---- liste et export
  if (!chemin.length && requete.method === "GET") {
    let corrections = await lister(db, url.searchParams.get("photo") || "", url.searchParams.get("personne") || "", !!listeAdmin,
      url.searchParams.get("film") || "", email, estResponsable);
    if (url.searchParams.get("acceptees") === "1") {
      return reponse({ corrections: corrections.filter(c => ACCEPTEES.includes(c.statut)).map(validee) });
    }
    // Hors modération : la proposition privée d'un autre, une fois acceptée, n'est plus qu'une information
    // validée (texte à montrer sous une fiche de l'arbre ; photos et films portent déjà la valeur).
    if (!listeAdmin && !estResponsable) {
      corrections = corrections.map(c => c.privee && !c.mien ? (c.personne ? validee(c) : null) : c).filter(Boolean);
    }
    if (url.searchParams.get("miennes") === "1") corrections = corrections.filter(c => c.mien);
    const lot = !!listeAdmin && url.searchParams.get("lot") === "1";
    if (lot) corrections = corrections.filter(c => c.statut === "confirmée");
    const date = new Date().toISOString().slice(0, 10);
    const nom = (lot ? "corrections-a-integrer-" : "historique-corrections-") + date;
    if (format === "csv") {
      return reponse(enCSV(corrections), 200, { "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${nom}.csv"` });
    }
    if (format === "json") {
      if (lot) corrections = corrections.map(c => ({
        ...c, proposition_initiale: c.propose, propose: c.retenue || c.propose
      }));
      return reponse({ exporte_le: new Date().toISOString(), corrections }, 200,
        { "Content-Disposition": `attachment; filename="${nom}.json"` });
    }
    return reponse({ corrections, email, responsable: estResponsable, attente: await enAttente(db, env) });
  }

  if (requete.method !== "POST") return erreur(405, "methode", "Méthode non prise en charge.");
  if (apercu) return erreur(403, "apercu", "Vue « comme un membre » : consultation seulement. Revenez à l’administration pour agir.");
  const origine = requete.headers.get("Origin");
  if ((origine && origine !== url.origin) || (decisionAdmin && origine !== url.origin)) {
    return erreur(403, "origine", "Ouvrez le tableau d’administration pour enregistrer cette décision.");
  }
  if (!(requete.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) {
    return erreur(415, "format", "Les données doivent être envoyées au format JSON.");
  }
  const brut = await requete.text();
  if (brut.length > TAILLE_MAX) return erreur(413, "trop-long", "La proposition est trop longue.");
  const corps = lireJSON(brut, null);
  if (!corps || typeof corps !== "object") return erreur(400, "illisible", "Données illisibles.");
  const maintenant = new Date().toISOString();

  // ---- nouvelle proposition
  if (!chemin.length) {
    const photo = corps.photo || {};
    // Une personne connectée et inscrite parmi les membres signe de son nom de membre.
    const nom = await nomMembre(db, email) || String((corps.auteur && corps.auteur.nom) || "").trim().slice(0, 120);
    const personne = corps.personne;
    const film = corps.film;
    const propose = propositionRetenue(corps.propose, personne);
    if (film && (personne || typeof film.id !== "string" || !film.id.trim() || film.id.length > 200 ||
      (film.titre != null && (typeof film.titre !== "string" || film.titre.length > 300)))) {
      return erreur(400, "film", "Film non précisé.");
    }
    if (personne && (typeof personne.id !== "string" || !personne.id.trim() || personne.id.length > 200 ||
      typeof personne.nom !== "string" || !personne.nom.trim() || personne.nom.length > 300 ||
      !propose)) {
      return erreur(400, "personne", "La personne et la correction doivent être précisées.");
    }
    if (!personne && !film && !photo.numero && !photo.id) return erreur(400, "photo", "Photo non précisée.");
    if (!nom && !email) return erreur(400, "nom", "Indiquez votre nom.");
    if (!propose) return erreur(400, "vide", "Aucune correction proposée.");
    const r = await db.prepare(`INSERT INTO corrections (cree_le, photo_numero, photo_id, actuel, propose, certitude, auteur_nom, auteur_email)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`).bind(maintenant, String(photo.numero || "").slice(0, 40),
      String(photo.id || "").slice(0, 80), JSON.stringify(personne ? { personne: { id: personne.id, nom: personne.nom } }
        : film ? Object.assign({}, corps.actuel || {}, { film: { id: film.id.trim(), titre: String(film.titre || "").trim() } })
        : corps.actuel || {}), JSON.stringify(propose),
      String(corps.certitude || "").slice(0, 60), nom, email).run();
    return reponse({ ok: true, id: r.meta && r.meta.last_row_id }, 201);
  }

  // ---- avis sur une date approximative déjà affichée. La question n'a pas d'auteur : elle entre dans la base
  // au premier avis, puis suit le chemin d'une proposition (avis, décision de l'administrateur).
  if (chemin.length === 1 && chemin[0] === "verifier") {
    const photo = corps.photo || {};
    const numero = texte(photo.numero, 40), idPhoto = texte(photo.id, 80), date = texte(corps.date, 200);
    if (!numero && !idPhoto) return erreur(400, "photo", "Photo non précisée.");
    if (!date) return erreur(400, "date", "Date non précisée.");
    const chercher = () => db.prepare(`SELECT id, statut FROM corrections WHERE photo_numero = ?1 AND photo_id = ?2
      AND json_extract(actuel, '$.verification') = 'date' AND json_extract(propose, '$.date') = ?3 ORDER BY id LIMIT 1`)
      .bind(numero, idPhoto, date).first();
    let question = await chercher();
    if (question && !RETIRABLES.includes(question.statut)) return erreur(409, "decidee", "Samuel a déjà vérifié cette date.");
    // L'avis est contrôlé avant de créer la question : un avis refusé ne laisse rien derrière lui
    const vote = await lireAvis(db, corps, email);
    if (vote.refus) return vote.refus;
    if (!question) {
      await db.prepare(`INSERT INTO corrections (cree_le, photo_numero, photo_id, actuel, propose, certitude, auteur_nom, auteur_email)
        SELECT ?4, ?1, ?2, ?5, ?6, 'Je crois, à vérifier', '', '' WHERE NOT EXISTS (SELECT 1 FROM corrections WHERE photo_numero = ?1
          AND photo_id = ?2 AND json_extract(actuel, '$.verification') = 'date' AND json_extract(propose, '$.date') = ?3)`)
        .bind(numero, idPhoto, date, maintenant, JSON.stringify({ date, verification: "date" }), JSON.stringify(propositionRetenue({ date }))).run();
      question = await chercher();
    }
    await enregistrerAvis(db, question.id, vote, email, maintenant);
    return reponse({ ok: true, id: question.id });
  }

  const id = Number(chemin[0]);
  if (chemin.length !== 2 || !Number.isSafeInteger(id) || id < 1) return erreur(404, "introuvable", "Proposition introuvable.");
  const existe = await db.prepare("SELECT id, actuel, propose, certitude, statut, auteur_email FROM corrections WHERE id = ?1").bind(id).first();
  if (!existe || (existe.statut === RETIREE && !estResponsable)) return erreur(404, "introuvable", "Proposition introuvable.");
  // Proposition privée : pour les autres membres, elle n'existe pas (même réponse qu'un numéro inconnu).
  const sienne = !!email && String(existe.auteur_email || "").toLowerCase() === email.toLowerCase();
  const privee = estPrivee(existe.certitude);
  if (privee && !sienne && !estResponsable) return erreur(404, "introuvable", "Proposition introuvable.");

  // ---- retrait par son auteur, tant que la proposition n'est pas tranchée. Il passe par
  // l'historique des décisions (révision suivante) : une décision préparée sur l'ancienne
  // révision est refusée, et un retrait après une décision ne change rien.
  if (chemin[1] === "retirer" && requete.method === "POST") {
    if (!email) return erreur(401, "connexion", "Connectez-vous à l'espace famille pour retirer une proposition.");
    if (String(existe.auteur_email || "").toLowerCase() !== email.toLowerCase()) {
      return erreur(403, "auteur", "Seule la personne qui a fait cette proposition peut la retirer.");
    }
    const r = await db.prepare(`INSERT INTO decisions_corrections (correction_id, revision, decide_le, statut, courriel, note)
      SELECT id, COALESCE((SELECT MAX(revision) FROM decisions_corrections WHERE correction_id = c.id), 0) + 1, ?2, ?3, ?4, ?5
      FROM corrections c WHERE id = ?1 AND lower(auteur_email) = lower(?4) AND statut IN (${RETIRABLES.map(s => `'${s}'`).join(", ")})`)
      .bind(id, maintenant, RETIREE, email, "Retirée par son auteur").run();
    if (!r.meta?.changes) return erreur(409, "decidee", "Samuel a déjà examiné cette proposition : elle ne peut plus être retirée.");
    return reponse({ ok: true });
  }

  // ---- avis d'un proche : une voix par personne et par proposition (la dernière compte)
  if (chemin[1] === "avis") {
    if (privee) return erreur(409, "privee", "Cette proposition est privée : elle n’est pas soumise aux avis de la famille.");
    if (existe.statut === RETIREE) return erreur(409, "retiree", "Cette proposition a été retirée par son auteur.");
    const vote = await lireAvis(db, corps, email);
    if (vote.refus) return vote.refus;
    await enregistrerAvis(db, id, vote, email, maintenant);
    return reponse({ ok: true });
  }

  if (decisionAdmin) {
    if (!STATUTS.includes(corps.statut)) return erreur(400, "statut", "Statut inconnu.");
    if (!Number.isSafeInteger(corps.revision) || corps.revision < 0) {
      return erreur(409, "version", "Rechargez la proposition depuis le tableau d’administration.");
    }
    const personne = lireJSON(existe.actuel, {})?.personne;
    const modifiee = corps.statut === "confirmée" && corps.retenue != null;
    const retenue = modifiee ? propositionRetenue(corps.retenue, personne) : null;
    if (modifiee && !retenue) return erreur(400, "valeur", "Indiquez au moins une correction à retenir.");
    const r = await db.prepare(`INSERT INTO decisions_corrections (correction_id, revision, decide_le, statut, courriel, note, retenue)
      SELECT id, ?2 + 1, ?3, ?4, ?5, ?6, CASE WHEN ?4 = 'confirmée' THEN COALESCE(?7, (
        SELECT retenue FROM decisions_corrections WHERE correction_id = c.id AND retenue IS NOT NULL ORDER BY revision DESC LIMIT 1
      ), c.propose) END FROM corrections c WHERE id = ?1 AND statut <> 'appliquée' AND statut <> 'retirée'
        AND (?4 <> 'appliquée' OR statut = 'confirmée')
        AND COALESCE((SELECT MAX(revision) FROM decisions_corrections WHERE correction_id = c.id), 0) = ?2`)
      .bind(id, corps.revision, maintenant, corps.statut, email, texte(corps.note, 2000), retenue ? JSON.stringify(retenue) : null).run();
    if (!r.meta?.changes) return erreur(409, "version", "La décision a changé ou la proposition est déjà intégrée. Actualisez la liste.");
    return reponse({ ok: true, revision: corps.revision + 1 });
  }
  return erreur(404, "introuvable", "Adresse inconnue.");
}
