// Télés connectées à l'espace famille (application télé, chemins /tele/accueil, /tele/api, /tele/prive).
// Une télé ne connaît aucun mot de passe : elle tire une clé au hasard, gardée dans un cookie que la page ne
// peut pas lire, et montre un code (et son QR code). Un membre connecté approuve ce code sur son téléphone
// (page connecter/, derrière Cloudflare Access) ; la télé est alors rattachée à son compte.
// La base ne garde que l'empreinte de la clé. Une télé est refusée dès qu'elle est retirée, ou dès que le
// compte du membre n'est plus « autorisé » : les autorisations restent celles de l'espace famille.
import { preparer as preparerMembres, texte, maintenantISO, journal } from "./membres.js";

export const COOKIE = "__Secure-tele";
export const DUREE_CODE_MIN = 10;
export const MAX_PAR_MEMBRE = 10;
const DUREE_COOKIE = 400 * 86400;        // le plus long qu'un navigateur accepte ; renouvelé à chaque ouverture
const CODES_PAR_CONNEXION = 10, CODES_EN_COURS = 100;
const MEMOIRE_MS = 60_000;               // une télé retirée est refusée au plus tard une minute après
const LETTRES = "BCDFGHJKLMNPQRSTVWXZ";  // sans voyelle ni chiffre : rien à confondre, aucun mot formé (RFC 8628)

let tablesPretes;

export async function preparer(db) {
  await preparerMembres(db);
  tablesPretes ??= db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS televiseurs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, empreinte TEXT NOT NULL UNIQUE, email TEXT NOT NULL,
      nom TEXT NOT NULL, modele TEXT NOT NULL DEFAULT '', connecte_le TEXT NOT NULL, vu_le TEXT,
      retire_le TEXT, retire_par TEXT)`),
    db.prepare("CREATE INDEX IF NOT EXISTS televiseurs_email ON televiseurs (email)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS codes_televiseurs (
      code TEXT PRIMARY KEY, empreinte TEXT NOT NULL UNIQUE, modele TEXT NOT NULL DEFAULT '',
      connexion TEXT NOT NULL, expire_le TEXT NOT NULL)`)
  ]).catch(e => { tablesPretes = null; throw e; });
  await tablesPretes;
}

// ——— Clé de la télé ———
async function sha256(t) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function nouvelleCle() {
  const b = String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)));
  return btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function cleRecue(requete) {
  return /(?:^|;\s*)__Secure-tele=([A-Za-z0-9_-]{43})(?:;|$)/.exec(requete.headers.get("Cookie") || "")?.[1] || "";
}
export async function empreinteRecue(requete) {
  const cle = cleRecue(requete);
  return cle ? sha256(cle) : "";
}
function cookie(cle) {
  return `${COOKIE}=${cle}; Path=/tele; Max-Age=${DUREE_COOKIE}; HttpOnly; Secure; SameSite=Lax`;
}
export function cookieRenouvele(requete) { return cookie(cleRecue(requete)); }

// ——— Contrôle d'accès ———
const vues = new Map();   // empreinte ou numéro → { le, tele } : évite une lecture de la base par photo

// Télé autorisée, ou null. frais : relire la base (ouverture de la page, vérification périodique).
export async function televiseur(requete, env, frais = false) {
  return autorisee(env, "empreinte", await empreinteRecue(requete), frais);
}
// La même règle pour une demande sans cookie, avec la clé de lecture d'une télé (functions/_lib/tele.js).
export function televiseurNumero(id, env) { return autorisee(env, "id", id, false); }

async function autorisee(env, colonne, valeur, frais) {
  if (!valeur || !env.CORRECTIONS) return null;
  const connue = vues.get(valeur);
  if (!frais && connue && Date.now() - connue.le < MEMOIRE_MS) return connue.tele;
  vues.delete(valeur);
  let tele;
  try {
    tele = await env.CORRECTIONS.prepare(`SELECT t.id, t.nom, t.email FROM televiseurs t JOIN membres m ON m.email = t.email
      WHERE t.${colonne === "id" ? "id" : "empreinte"} = ?1 AND t.retire_le IS NULL AND m.statut = 'autorisé'`).bind(valeur).first();
  } catch (e) {
    if (/no such table/i.test(String(e?.message))) return null;   // aucune télé n'a encore été connectée
    throw e;
  }
  if (!tele) return null;
  if (vues.size > 200) vues.clear();
  vues.set(valeur, { le: Date.now(), tele });
  return tele;
}

export function noterVue(db, id) {
  return db.prepare("UPDATE televiseurs SET vu_le = ?2 WHERE id = ?1").bind(id, maintenantISO()).run();
}

// Une clé connue de la base mais refusée : télé retirée, ou compte suspendu.
export async function televiseurRefuse(requete, db) {
  const empreinte = await empreinteRecue(requete);
  if (!empreinte) return false;
  return Boolean(await db.prepare("SELECT 1 AS n FROM televiseurs WHERE empreinte = ?1").bind(empreinte).first());
}

// ——— Demande de connexion, faite par la télé (sans compte) ———
export function codeLisible(code) { return code.slice(0, 4) + "-" + code.slice(4); }
export function lireCode(t) {
  const code = String(t || "").toUpperCase().replace(/[^A-Z]/g, "");
  return code.length === 8 && [...code].every(c => LETTRES.includes(c)) ? code : "";
}
function nouveauCode() {
  let code = "";
  while (code.length < 8) {
    for (const o of crypto.getRandomValues(new Uint8Array(16))) if (o < 240 && code.length < 8) code += LETTRES[o % 20];
  }
  return code;
}

// { code, expire_le, cookie } ou { limite: true }
export async function demanderCode(requete, env, modele) {
  const db = env.CORRECTIONS;
  await preparer(db);
  const maintenant = maintenantISO();
  const connexion = (await sha256((env.ACCESS_AUDIENCE || "memoires-familiales") + "|tele|" + (requete.headers.get("CF-Connecting-IP") || ""))).slice(0, 24);
  await db.prepare("DELETE FROM codes_televiseurs WHERE expire_le <= ?1").bind(maintenant).run();
  const n = await db.prepare(`SELECT COUNT(*) AS tous, COALESCE(SUM(connexion = ?1), 0) AS siens FROM codes_televiseurs`).bind(connexion).first();
  if (n.tous >= CODES_EN_COURS || n.siens >= CODES_PAR_CONNEXION) return { limite: true };
  const cle = nouvelleCle(), code = nouveauCode();
  const expire_le = new Date(Date.now() + DUREE_CODE_MIN * 60_000).toISOString();
  await db.prepare("INSERT INTO codes_televiseurs (code, empreinte, modele, connexion, expire_le) VALUES (?1, ?2, ?3, ?4, ?5)")
    .bind(code, await sha256(cle), texte(modele, 80), connexion, expire_le).run();
  return { code, expire_le, cookie: cookie(cle) };
}

export async function codeEnAttente(db, colonne, valeur) {
  const c = { code: "code", empreinte: "empreinte" }[colonne];
  if (!valeur) return null;
  return db.prepare(`SELECT code, modele, expire_le FROM codes_televiseurs WHERE ${c} = ?1 AND expire_le > ?2`).bind(valeur, maintenantISO()).first();
}

// ——— Décisions d'un membre connecté ———
// « ok », « introuvable » (code inconnu, périmé ou déjà utilisé), « limite » ou « membre » (compte non autorisé).
export async function approuver(db, code, email, nom) {
  await preparer(db);
  const maintenant = maintenantISO();
  // Adresse autorisée dans Cloudflare mais pas encore vue : même enregistrement qu'à sa première visite.
  await db.prepare(`INSERT OR IGNORE INTO membres (email, statut, origine, ajoute_le, autorise_le, synchro, synchro_le)
    VALUES (?1, 'autorisé', 'déjà autorisé dans Cloudflare (repéré à sa connexion)', ?2, ?2, 'à jour', ?2)`).bind(email, maintenant).run();
  const membre = await db.prepare(`SELECT statut, (SELECT COUNT(*) FROM televiseurs WHERE email = ?1 AND retire_le IS NULL) AS n
    FROM membres WHERE email = ?1`).bind(email).first();
  if (membre?.statut !== "autorisé") return "membre";
  if (membre.n >= MAX_PAR_MEMBRE) return "limite";
  // Usage unique : la télé est ajoutée et le code effacé ensemble.
  const [ajout] = await db.batch([
    db.prepare(`INSERT INTO televiseurs (empreinte, email, nom, modele, connecte_le)
      SELECT empreinte, ?2, ?3, modele, ?4 FROM codes_televiseurs WHERE code = ?1 AND expire_le > ?4`).bind(code, email, nom, maintenant),
    db.prepare("DELETE FROM codes_televiseurs WHERE code = ?1").bind(code)
  ]);
  if (!ajout.meta?.changes) return "introuvable";
  await journal(db, { email, action: "télé connectée", par: email, detail: nom }).run();
  return "ok";
}

export async function refuser(db, code) {
  await db.prepare("DELETE FROM codes_televiseurs WHERE code = ?1").bind(code).run();
}

// Un membre retire ses télés ; l'administrateur, toutes.
export async function retirer(db, id, email, admin) {
  const t = await db.prepare("SELECT email, nom, empreinte FROM televiseurs WHERE id = ?1 AND retire_le IS NULL").bind(id).first();
  if (!t || (t.email !== email && !admin)) return false;
  await db.batch([
    db.prepare("UPDATE televiseurs SET retire_le = ?2, retire_par = ?3 WHERE id = ?1").bind(id, maintenantISO(), email),
    journal(db, { email: t.email, action: "télé déconnectée", par: email, detail: t.nom })
  ]);
  vues.delete(t.empreinte); vues.delete(id);
  return true;
}

export async function listerTeles(db, email) {
  const sql = `SELECT t.id, t.nom, t.modele, t.connecte_le, t.vu_le, t.email, m.prenom, m.nom AS famille, m.statut
    FROM televiseurs t LEFT JOIN membres m ON m.email = t.email WHERE t.retire_le IS NULL`;
  const r = email ? await db.prepare(sql + " AND t.email = ?1 ORDER BY t.id DESC").bind(email).all()
    : await db.prepare(sql + " ORDER BY t.email, t.id DESC").all();
  return r.results || [];
}
