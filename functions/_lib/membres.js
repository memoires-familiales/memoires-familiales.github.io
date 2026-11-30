// Demandes d’accès, membres de l’espace famille et synchronisation avec Cloudflare Access.
// Les données vivent dans la base D1 des corrections (liaison CORRECTIONS) ; aucun mot de passe n’est stocké.

export const STATUTS_DEMANDE = ["en attente", "acceptée", "refusée"];
export const STATUTS_MEMBRE = ["autorisé", "suspendu", "révoqué"];
export const PLACES_ACCESS = 50;            // offre Cloudflare Zero Trust Free
export const CONSERVATION_JOURS = 365;      // historique des connexions et visites : douze mois glissants
export const PAUSE_VISITE_MIN = 30;         // une visite se termine après 30 minutes sans page vue

let tablesPretes;

export function maintenantISO() { return new Date().toISOString(); }

export function reponse(donnees, statut = 200, entetes = {}) {
  return new Response(donnees == null ? null : typeof donnees === "string" ? donnees : JSON.stringify(donnees), {
    status: statut,
    headers: Object.assign({
      "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff"
    }, entetes)
  });
}
export function erreur(statut, code, message, entetes) { return reponse({ erreur: code, message }, statut, entetes); }

export function texte(v, max) {
  return typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max) : "";
}
export function adresseValide(email) {
  return typeof email === "string" && email.length <= 200 && /^[^\s@,;<>()]+@[^\s@,;<>()]+\.[^\s@,;<>()]{2,}$/.test(email);
}

export async function preparer(db) {
  if (!tablesPretes) tablesPretes = db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS demandes_acces (
      id INTEGER PRIMARY KEY AUTOINCREMENT, cree_le TEXT NOT NULL,
      prenom TEXT NOT NULL, nom TEXT NOT NULL, email TEXT NOT NULL, lien TEXT NOT NULL, message TEXT,
      engagement INTEGER NOT NULL, statut TEXT NOT NULL DEFAULT 'en attente',
      decide_le TEXT, decide_par TEXT, motif TEXT, empreinte TEXT)`),
    db.prepare("CREATE INDEX IF NOT EXISTS demandes_email ON demandes_acces (email)"),
    db.prepare("CREATE INDEX IF NOT EXISTS demandes_empreinte ON demandes_acces (empreinte, cree_le)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS membres (
      email TEXT PRIMARY KEY, prenom TEXT, nom TEXT, lien TEXT,
      statut TEXT NOT NULL, origine TEXT NOT NULL, demande_id INTEGER,
      ajoute_le TEXT NOT NULL, autorise_le TEXT, invitation_le TEXT,
      synchro TEXT NOT NULL DEFAULT 'à faire', synchro_le TEXT, synchro_erreur TEXT,
      premiere_connexion TEXT, derniere_connexion TEXT, nb_connexions INTEGER NOT NULL DEFAULT 0,
      derniere_visite TEXT, nb_visites INTEGER NOT NULL DEFAULT 0)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS journal_membres (
      id INTEGER PRIMARY KEY AUTOINCREMENT, le TEXT NOT NULL, email TEXT, demande_id INTEGER,
      action TEXT NOT NULL, par TEXT NOT NULL, detail TEXT)`),
    db.prepare("CREATE INDEX IF NOT EXISTS journal_email ON journal_membres (email)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS evenements_membres (
      id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, type TEXT NOT NULL,
      debut TEXT NOT NULL, fin TEXT NOT NULL, UNIQUE (email, type, debut))`),
    db.prepare("CREATE INDEX IF NOT EXISTS evenements_email ON evenements_membres (email, type, fin)"),
    db.prepare("CREATE INDEX IF NOT EXISTS evenements_debut ON evenements_membres (debut)")
  ]).catch(e => { tablesPretes = null; throw e; });
  await tablesPretes;
}

export function journal(db, { email = null, demande = null, action, par, detail = "" }) {
  return db.prepare("INSERT INTO journal_membres (le, email, demande_id, action, par, detail) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
    .bind(maintenantISO(), email, demande, action, par, String(detail || "").slice(0, 2000));
}

// Historique des connexions et visites : douze mois glissants, rien de plus ancien.
export function purger(db) {
  const limite = new Date(Date.now() - CONSERVATION_JOURS * 86400_000).toISOString();
  return db.prepare("DELETE FROM evenements_membres WHERE fin < ?1").bind(limite).run();
}

// ——— Cloudflare Access (facultatif) ———
// Variables : CF_API_TOKEN (secret), CF_ACCOUNT_ID, CF_ACCESS_POLICY_ID (règle réutilisable « Famille »).
// Sans elles, les changements sont à reporter à la main dans Cloudflare : la page l’indique.

export function cloudflareConfigure(env) {
  return Boolean(env.CF_API_TOKEN && env.CF_ACCOUNT_ID && env.CF_ACCESS_POLICY_ID);
}

async function appelCF(env, chemin, options = {}) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}${chemin}`, {
    method: options.method || "GET",
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, "Content-Type": "application/json" },
    body: options.corps ? JSON.stringify(options.corps) : undefined,
    signal: AbortSignal.timeout(8000)
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.success === false) {
    const m = d.errors?.[0]?.message || `HTTP ${r.status}`;
    throw new Error(`Cloudflare : ${m}`);
  }
  return d.result;
}

const CHAMPS_LECTURE_SEULE = ["id", "uid", "created_at", "updated_at", "app_count", "reusable"];

export async function lirePolitique(env) {
  return appelCF(env, `/access/policies/${encodeURIComponent(env.CF_ACCESS_POLICY_ID)}`);
}

export function emailsPolitique(politique) {
  return (politique?.include || []).map(r => r?.email?.email).filter(Boolean).map(e => String(e).trim().toLowerCase());
}

async function ecrirePolitique(env, politique, include) {
  if (!include.length) throw new Error("La règle Cloudflare ne peut pas rester vide : modification refusée.");
  const corps = { ...politique, include };
  for (const k of CHAMPS_LECTURE_SEULE) delete corps[k];
  return appelCF(env, `/access/policies/${encodeURIComponent(env.CF_ACCESS_POLICY_ID)}`, { method: "PUT", corps });
}

// Ajoute une adresse à la règle sans toucher aux autres (adresses existantes, plages d’adresses IP…).
export async function ouvrirAcces(env, email) {
  const politique = await lirePolitique(env);
  if (emailsPolitique(politique).includes(email)) return "déjà présente";
  await ecrirePolitique(env, politique, [...(politique.include || []), { email: { email } }]);
  return "ajoutée";
}

// Retire l’adresse de la règle, puis ferme ses sessions en cours (permission « Access: Organizations Revoke »).
export async function fermerAcces(env, email) {
  const politique = await lirePolitique(env);
  const include = (politique.include || []).filter(r => String(r?.email?.email || "").trim().toLowerCase() !== email);
  let etat = "absente de la règle";
  if (include.length !== (politique.include || []).length) {
    await ecrirePolitique(env, politique, include);
    etat = "retirée";
  }
  try {
    await appelCF(env, "/access/organizations/revoke_user", { method: "POST", corps: { email } });
    return etat + ", sessions fermées";
  } catch (e) {
    return etat + " ; sessions non fermées (" + e.message + ")";
  }
}

// Places réellement consommées dans Cloudflare (permission de lecture des utilisateurs, facultative).
export async function placesUtilisees(env) {
  try {
    let page = 1, total = 0, n = 0;
    do {
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/access/users?per_page=100&page=${page}`, {
        headers: { Authorization: `Bearer ${env.CF_API_TOKEN}` }, signal: AbortSignal.timeout(8000)
      });
      const d = await r.json();
      if (!r.ok || d.success === false) return null;
      const liste = d.result || [];
      total += liste.filter(u => u.access_seat).length;
      n = liste.length;
      page += 1;
    } while (n === 100 && page < 10);
    return total;
  } catch {
    return null;
  }
}
