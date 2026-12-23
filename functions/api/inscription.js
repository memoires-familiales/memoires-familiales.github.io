// Demandes d’accès envoyées depuis le site public (memoires-familiales.github.io/demander-un-acces/).
// Seule adresse de l’espace famille ouverte sans connexion : une application Cloudflare Access
// « contourner » (Bypass) doit couvrir exactement /api/inscription (voir docs/espace-famille.md).
// Elle ne fait qu’enregistrer une demande : rien n’est lu ni renvoyé de la base.
import { preparer, reponse, erreur, texte, adresseValide, maintenantISO, journal } from "../_lib/membres.js";

const ORIGINES = ["https://memoires-familiales.github.io"];
const LIMITE_HEURE = 3, LIMITE_JOUR = 6, LIMITE_GLOBALE_JOUR = 60, EN_ATTENTE_MAX = 200;
const DELAI_MIN_MS = 3000;

function origines(env) {
  return ORIGINES.concat(String(env.ORIGINES_INSCRIPTION || "").split(",").map(s => s.trim()).filter(Boolean));
}
function cors(requete, env) {
  const origine = requete.headers.get("Origin") || "";
  return origines(env).includes(origine)
    ? { "Access-Control-Allow-Origin": origine, "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" }
    : { Vary: "Origin" };
}

async function empreinte(requete, env) {
  const ip = requete.headers.get("CF-Connecting-IP") || "inconnue";
  const sel = String(env.SEL_INSCRIPTION || env.ACCESS_AUDIENCE || "memoires-familiales");
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sel + "|" + ip));
  return [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function verifierTurnstile(env, jeton, ip) {
  if (!env.TURNSTILE_SECRET) return true;
  if (!jeton) return false;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: jeton, remoteip: ip || "" }),
      signal: AbortSignal.timeout(6000)
    });
    return (await r.json()).success === true;
  } catch {
    return false;
  }
}

export async function onRequest({ request, env }) {
  const entetes = cors(request, env);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: entetes });
  if (request.method === "GET") return reponse({ ouvert: true, base: Boolean(env.CORRECTIONS), turnstile: Boolean(env.TURNSTILE_SECRET) }, 200, entetes);
  if (request.method !== "POST") return erreur(405, "methode", "Méthode non prise en charge.", { ...entetes, Allow: "GET, POST, OPTIONS" });

  const origine = request.headers.get("Origin");
  if (origine && !origines(env).includes(origine)) return erreur(403, "origine", "Formulaire inconnu.", entetes);
  const db = env.CORRECTIONS;
  if (!db) return erreur(503, "base", "Les demandes ne peuvent pas être enregistrées pour le moment.", entetes);

  const brut = await request.text();
  if (brut.length > 10000) return erreur(413, "taille", "Demande trop longue.", entetes);
  let c;
  try { c = JSON.parse(brut); } catch { return erreur(400, "format", "Demande illisible.", entetes); }
  if (!c || typeof c !== "object") return erreur(400, "format", "Demande illisible.", entetes);

  // Robots : champ piège rempli ou envoi trop rapide → réponse normale, rien n’est enregistré.
  if (texte(c.site_web, 200) || !(Number(c.duree) >= DELAI_MIN_MS)) return reponse({ ok: true }, 200, entetes);

  const d = {
    prenom: texte(c.prenom, 80), nom: texte(c.nom, 80), email: texte(c.email, 200).toLowerCase(),
    message: texte(c.message, 2000), engagement: c.engagement === true
  };
  if (!d.prenom || !d.nom) return erreur(400, "nom", "Indiquez votre prénom et votre nom.", entetes);
  if (!adresseValide(d.email)) return erreur(400, "email", "L’adresse électronique semble incomplète.", entetes);
  if (!d.engagement) return erreur(400, "engagement", "L’engagement de confidentialité est nécessaire.", entetes);

  const ip = request.headers.get("CF-Connecting-IP") || "";
  if (!(await verifierTurnstile(env, texte(c.turnstile, 4000), ip))) {
    return erreur(400, "verification", "La vérification anti-robot a échoué. Rechargez la page et réessayez.", entetes);
  }

  await preparer(db);
  const empr = await empreinte(request, env);
  const heure = new Date(Date.now() - 3600_000).toISOString(), jour = new Date(Date.now() - 86400_000).toISOString();
  const compte = await db.prepare(`SELECT
      (SELECT COUNT(*) FROM demandes_acces WHERE empreinte = ?1 AND cree_le > ?2) AS heure,
      (SELECT COUNT(*) FROM demandes_acces WHERE empreinte = ?1 AND cree_le > ?3) AS jour,
      (SELECT COUNT(*) FROM demandes_acces WHERE cree_le > ?3) AS tous,
      (SELECT COUNT(*) FROM demandes_acces WHERE statut = 'en attente') AS attente,
      (SELECT COUNT(*) FROM demandes_acces WHERE email = ?4 AND statut = 'en attente') AS meme`)
    .bind(empr, heure, jour, d.email).first();
  if (compte.heure >= LIMITE_HEURE || compte.jour >= LIMITE_JOUR) {
    return erreur(429, "limite", "Plusieurs demandes ont déjà été envoyées depuis cette connexion. Réessayez plus tard.", entetes);
  }
  if (compte.tous >= LIMITE_GLOBALE_JOUR || compte.attente >= EN_ATTENTE_MAX) {
    return erreur(503, "limite", "Le formulaire est momentanément saturé. Réessayez demain.", entetes);
  }
  // Une demande déjà en attente pour la même adresse n’est pas dupliquée ; la réponse reste la même
  // pour ne rien révéler sur les adresses connues.
  if (compte.meme) return reponse({ ok: true }, 200, entetes);

  // « Lien avec la famille » n'est plus demandé depuis la V2 (23/12/2026) : la colonne reste, vide pour les
  // nouvelles demandes, et les réponses déjà données sont gardées.
  const r = await db.prepare(`INSERT INTO demandes_acces (cree_le, prenom, nom, email, lien, message, engagement, statut, empreinte)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, 'en attente', ?7)`)
    .bind(maintenantISO(), d.prenom, d.nom, d.email, "", d.message, empr).run();
  await journal(db, { email: d.email, demande: r.meta?.last_row_id ?? null, action: "demande reçue", par: "formulaire public" }).run();
  return reponse({ ok: true }, 200, entetes);
}
