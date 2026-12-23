// Favoris personnels (V2, 23/12/2026) : le cœur « Favoris » de chaque membre.
//   GET  /api/favoris            les favoris de la personne connectée, et d'elle seule
//   GET  /api/favoris?membres=1  administrateur : les favoris de chaque membre
//   POST /api/favoris            { type, id, favori: true | false }
// À ne pas confondre avec le champ « favori » des photos, choix éditorial repris d'Apple Photos.
import { courrielAccess, estAdministrateur } from "../_lib/acces.js";
import { reponse, erreur } from "../_lib/membres.js";
import { enApercu } from "../_lib/confidentialite.js";

const TYPES = ["photo", "film", "voix", "livre", "recette", "archive", "personne"];
const MAX = 2000;
let tablePrete;

function preparer(db) {
  tablePrete ??= db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS favoris (
      email TEXT NOT NULL, type TEXT NOT NULL, contenu TEXT NOT NULL, ajoute_le TEXT NOT NULL,
      PRIMARY KEY (email, type, contenu)) WITHOUT ROWID`)
  ]).catch(e => { tablePrete = null; throw e; });
  return tablePrete;
}

export async function onRequest({ request, env }) {
  const email = (await courrielAccess(request, env)).toLowerCase();
  if (!email) return erreur(401, "connexion", "Connectez-vous à l’espace famille pour retrouver vos favoris.");
  const db = env.CORRECTIONS;
  if (!db) return erreur(503, "base", "Les favoris ne peuvent pas être enregistrés pour le moment.");
  const url = new URL(request.url);

  if (request.method === "GET") {
    const membres = url.searchParams.get("membres") === "1";
    if (membres && (enApercu(request) || !estAdministrateur(email, env))) return erreur(403, "admin", "Réservé à l’administrateur.");
    await preparer(db);
    if (membres) {
      const lignes = (await db.prepare("SELECT email, type, contenu AS id, ajoute_le AS le FROM favoris ORDER BY email, ajoute_le DESC").all()).results || [];
      let noms = [];
      try { noms = (await db.prepare("SELECT email, prenom, nom FROM membres").all()).results || []; } catch { /* table absente */ }
      const parEmail = new Map(noms.map(m => [String(m.email).toLowerCase(), [m.prenom, m.nom].filter(Boolean).join(" ")]));
      return reponse({ favoris: lignes.map(l => ({ ...l, membre: parEmail.get(l.email) || l.email })) });
    }
    const lignes = (await db.prepare("SELECT type, contenu AS id, ajoute_le AS le FROM favoris WHERE email = ?1 ORDER BY ajoute_le DESC").bind(email).all()).results || [];
    return reponse({ favoris: lignes });
  }

  if (request.method !== "POST") return erreur(405, "methode", "Méthode non prise en charge.", { Allow: "GET, POST" });
  const origine = request.headers.get("Origin");
  if (origine && origine !== url.origin) return erreur(403, "origine", "Requête refusée.");
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return erreur(415, "format", "Format JSON attendu.");
  if (enApercu(request)) return erreur(403, "apercu", "Vue « comme un membre » : consultation seulement.");
  let c;
  try { c = JSON.parse((await request.text()).slice(0, 2000)); } catch { return erreur(400, "format", "Requête illisible."); }
  const id = typeof c?.id === "string" ? c.id.trim() : "";
  if (!TYPES.includes(c?.type) || !id || id.length > 200 || typeof c.favori !== "boolean") return erreur(400, "contenu", "Contenu non précisé.");
  await preparer(db);
  if (!c.favori) {
    await db.prepare("DELETE FROM favoris WHERE email = ?1 AND type = ?2 AND contenu = ?3").bind(email, c.type, id).run();
    return reponse({ ok: true, favori: false });
  }
  const r = await db.prepare(`INSERT OR IGNORE INTO favoris (email, type, contenu, ajoute_le)
    SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM favoris WHERE email = ?1) < ${MAX}`)
    .bind(email, c.type, id, new Date().toISOString()).run();
  if (!r.meta?.changes) {
    const deja = await db.prepare("SELECT 1 AS n FROM favoris WHERE email = ?1 AND type = ?2 AND contenu = ?3").bind(email, c.type, id).first();
    if (!deja) return erreur(409, "limite", "La liste des favoris est pleine.");
  }
  return reponse({ ok: true, favori: true });
}
