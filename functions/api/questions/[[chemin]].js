// Questions à la famille (26/12/2026, demande de Samuel) : rien n'est posé sans sa validation.
//   GET  /api/questions                    questions publiées, avec sa propre réponse (jamais celles des autres)
//   GET  /api/questions?administration=1   administrateur : toutes les questions et toutes les réponses
//   POST /api/questions                    administrateur : nouvelle question, « à valider »
//   POST /api/questions/<id>               administrateur : { statut } et/ou le texte de la question
//   POST /api/questions/<id>/reponse       membre : { choix } ou { texte } ou { inconnu: true } ; la dernière compte
import { courrielAccess, estAdministrateur } from "../../_lib/acces.js";
import { reponse, erreur, texte, maintenantISO } from "../../_lib/membres.js";
import { enApercu } from "../../_lib/confidentialite.js";

const STATUTS = ["à valider", "publiée", "close", "écartée"];
const TAILLE_MAX = 10000;
let tablesPretes;

function preparer(db) {
  tablesPretes ??= db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, cree_le TEXT NOT NULL, texte TEXT NOT NULL, precision TEXT NOT NULL DEFAULT '',
      sujet TEXT NOT NULL DEFAULT 'null', choix TEXT NOT NULL DEFAULT '[]', libre INTEGER NOT NULL DEFAULT 1,
      statut TEXT NOT NULL DEFAULT 'à valider', statut_le TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS reponses_questions (
      question_id INTEGER NOT NULL, email TEXT NOT NULL, repondu_le TEXT NOT NULL,
      choix TEXT NOT NULL DEFAULT '', texte TEXT NOT NULL DEFAULT '', inconnu INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (question_id, email))`)
  ]).catch(e => { tablesPretes = null; throw e; });
  return tablesPretes;
}

function lireJSON(t, defaut) { try { return JSON.parse(t); } catch { return defaut; } }

// Question écrite par l'administrateur ; null si elle ne peut pas être posée
function lireQuestion(c) {
  const enonce = texte(c.texte, 500);
  const choix = [...new Set((Array.isArray(c.choix) ? c.choix : []).map(x => texte(x, 200)).filter(Boolean))].slice(0, 8);
  const s = c.sujet, id = s && texte(s.id, 200);
  const sujet = id && ["photo", "personne"].includes(s.type) ? { type: s.type, id, titre: texte(s.titre, 200) } : null;
  const libre = c.libre !== false || !choix.length;   // sans proposition de réponse, il faut pouvoir écrire
  return enonce ? { enonce, precision: texte(c.precision, 1000), sujet, choix, libre } : null;
}
function versPage(l) {
  return { id: l.id, texte: l.texte, precision: l.precision, sujet: lireJSON(l.sujet, null), choix: lireJSON(l.choix, []), libre: !!l.libre };
}
function versReponse(r) { return { choix: r.choix, texte: r.texte, inconnu: !!r.inconnu, le: r.repondu_le }; }

export async function onRequest({ request, env, params }) {
  const chemin = [].concat(params.chemin || []).filter(Boolean);
  const email = (await courrielAccess(request, env)).toLowerCase();
  if (!email) return erreur(401, "connexion", "Connectez-vous à l’espace famille pour lire les questions.");
  const db = env.CORRECTIONS;
  if (!db) return erreur(503, "base", "Les questions ne sont pas disponibles pour le moment.");
  const url = new URL(request.url), apercu = enApercu(request);
  const admin = !apercu && estAdministrateur(email, env);

  if (request.method === "GET") {
    if (chemin.length) return erreur(404, "introuvable", "Adresse inconnue.");
    const complet = url.searchParams.get("administration") === "1";
    if (complet && !admin) return erreur(403, "admin", "Réservé à l’administrateur.");
    await preparer(db);
    if (!complet) {
      const lignes = (await db.prepare("SELECT * FROM questions WHERE statut = 'publiée' ORDER BY statut_le DESC, id DESC").all()).results || [];
      const siennes = new Map(((await db.prepare("SELECT * FROM reponses_questions WHERE email = ?1").bind(email).all()).results || []).map(r => [r.question_id, r]));
      return reponse({ questions: lignes.map(l => ({ ...versPage(l), ma_reponse: siennes.has(l.id) ? versReponse(siennes.get(l.id)) : null })) });
    }
    const lignes = (await db.prepare("SELECT * FROM questions ORDER BY id DESC").all()).results || [];
    const reponses = (await db.prepare("SELECT * FROM reponses_questions ORDER BY repondu_le").all()).results || [];
    let membres = [];
    try { membres = (await db.prepare("SELECT email, prenom, nom FROM membres").all()).results || []; } catch { /* table absente */ }
    const noms = new Map(membres.map(m => [String(m.email).toLowerCase(), [m.prenom, m.nom].filter(Boolean).join(" ")]));
    return reponse({ questions: lignes.map(l => ({ ...versPage(l), statut: l.statut, cree_le: l.cree_le, statut_le: l.statut_le,
      reponses: reponses.filter(r => r.question_id === l.id).map(r => ({ ...versReponse(r), nom: noms.get(r.email) || r.email })) })) });
  }

  if (request.method !== "POST") return erreur(405, "methode", "Méthode non prise en charge.", { Allow: "GET, POST" });
  const repondre = chemin.length === 2 && chemin[1] === "reponse";
  if (apercu) return erreur(403, "apercu", "Vue « comme un membre » : consultation seulement.");
  if (!repondre && !admin) return erreur(403, "admin", "Réservé à l’administrateur.");
  const origine = request.headers.get("Origin");
  if (origine ? origine !== url.origin : !repondre) return erreur(403, "origine", "Requête refusée.");
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return erreur(415, "format", "Format JSON attendu.");
  const brut = await request.text();
  if (brut.length > TAILLE_MAX) return erreur(413, "trop-long", "Le texte est trop long.");
  const c = lireJSON(brut, null);
  if (!c || typeof c !== "object") return erreur(400, "format", "Requête illisible.");
  await preparer(db);
  const maintenant = maintenantISO();

  if (!chemin.length) {
    const q = lireQuestion(c);
    if (!q) return erreur(400, "vide", "Écrivez la question.");
    const r = await db.prepare("INSERT INTO questions (cree_le, texte, precision, sujet, choix, libre) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
      .bind(maintenant, q.enonce, q.precision, JSON.stringify(q.sujet), JSON.stringify(q.choix), q.libre ? 1 : 0).run();
    return reponse({ ok: true, id: r.meta?.last_row_id }, 201);
  }

  const id = Number(chemin[0]);
  const question = Number.isSafeInteger(id) && id > 0 && chemin.length <= 2
    ? await db.prepare("SELECT * FROM questions WHERE id = ?1").bind(id).first() : null;
  // Pour un membre, une question non publiée n'existe pas
  if (!question || (repondre && question.statut !== "publiée")) return erreur(404, "introuvable", "Cette question n’est plus posée.");

  if (repondre) {
    const inconnu = c.inconnu === true, choix = inconnu ? "" : texte(c.choix, 200), libre = inconnu ? "" : texte(c.texte, 3000);
    if (choix && !lireJSON(question.choix, []).includes(choix)) return erreur(400, "choix", "Cette réponse n’est plus proposée. Rechargez la page.");
    if (libre && !question.libre) return erreur(400, "libre", "Choisissez une des réponses proposées.");
    if (!inconnu && !choix && !libre) return erreur(400, "vide", "Écrivez une réponse.");
    await db.prepare(`INSERT INTO reponses_questions (question_id, email, repondu_le, choix, texte, inconnu) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
      ON CONFLICT (question_id, email) DO UPDATE SET repondu_le = excluded.repondu_le, choix = excluded.choix, texte = excluded.texte, inconnu = excluded.inconnu`)
      .bind(id, email, maintenant, choix, libre, inconnu ? 1 : 0).run();
    return reponse({ ok: true });
  }

  if (chemin.length !== 1) return erreur(404, "introuvable", "Adresse inconnue.");
  if (c.statut !== undefined && !STATUTS.includes(c.statut)) return erreur(400, "statut", "Statut inconnu.");
  if (c.texte !== undefined) {
    // Une question déjà posée garde ses mots : les réponses reçues s'y rapportent
    if (question.statut === "publiée" || question.statut === "close") return erreur(409, "posee", "Une question déjà posée ne se modifie plus. Terminez-la et écrivez-en une autre.");
    const q = lireQuestion(c);
    if (!q) return erreur(400, "vide", "Écrivez la question.");
    await db.prepare("UPDATE questions SET texte = ?2, precision = ?3, sujet = ?4, choix = ?5, libre = ?6 WHERE id = ?1")
      .bind(id, q.enonce, q.precision, JSON.stringify(q.sujet), JSON.stringify(q.choix), q.libre ? 1 : 0).run();
  }
  if (c.statut !== undefined && c.statut !== question.statut) {
    await db.prepare("UPDATE questions SET statut = ?2, statut_le = ?3 WHERE id = ?1").bind(id, c.statut, maintenant).run();
  }
  return reponse({ ok: true });
}
