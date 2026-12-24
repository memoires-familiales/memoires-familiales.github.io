// Code d'installation de l'application télé. L'icône de l'application est une photo de la famille : le fichier
// (prive/memoires-tv.apk) reste donc dans l'espace famille. Un membre connecté demande un code sur connecter/ ;
// tapé sur la télé, il ouvre le téléchargement pendant une demi-heure. Il ne donne accès à rien d'autre.
import { preparer as preparerMembres, maintenantISO, journal } from "./membres.js";
import { LETTRES, membreAutorise, tirer } from "./televiseurs.js";

export const DUREE_INSTALLATION_MIN = 30;
const LONGUEUR = 6;

let tablePrete;

async function preparer(db) {
  await preparerMembres(db);
  tablePrete ??= db.prepare(`CREATE TABLE IF NOT EXISTS codes_installation (
    code TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, expire_le TEXT NOT NULL)`).run().catch(e => { tablePrete = null; throw e; });
  await tablePrete;
}

export function lireCodeInstallation(t) {
  const code = String(t || "").toUpperCase().replace(/[^A-Z]/g, "");
  return code.length === LONGUEUR && [...code].every(c => LETTRES.includes(c)) ? code : "";
}

// { code, expire_le }, ou null si le compte n'est pas autorisé. Un nouveau code remplace le précédent.
export async function creerCodeInstallation(db, email) {
  await preparer(db);
  if (!(await membreAutorise(db, email))) return null;
  const code = tirer(LONGUEUR), expire_le = new Date(Date.now() + DUREE_INSTALLATION_MIN * 60_000).toISOString();
  await db.batch([
    db.prepare("DELETE FROM codes_installation WHERE email = ?1 OR expire_le <= ?2").bind(email, maintenantISO()),
    db.prepare("INSERT INTO codes_installation (code, email, expire_le) VALUES (?1, ?2, ?3)").bind(code, email, expire_le),
    journal(db, { email, action: "code d’installation télé", par: email })
  ]);
  return { code: code.slice(0, 3) + "-" + code.slice(3), expire_le };
}

// Réutilisable jusqu'à son terme : Downloader demande l'adresse plusieurs fois pour un seul téléchargement.
export async function codeInstallationValable(db, code) {
  if (!code) return false;
  await preparer(db);
  return Boolean(await db.prepare(`SELECT 1 AS n FROM codes_installation c JOIN membres m ON m.email = c.email
    WHERE c.code = ?1 AND c.expire_le > ?2 AND m.statut = 'autorisé'`).bind(code, maintenantISO()).first());
}
