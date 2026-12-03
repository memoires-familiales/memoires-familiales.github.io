// Envoi des films vers Cloudflare R2, réservé à l'administrateur (page /administration/films).
// Envoi en plusieurs parties (multipart R2) : un film de plusieurs centaines de Mo passe par
// morceaux de 50 Mio, sous la limite des requêtes Workers. Rien n'est jamais remplacé : une clé
// déjà présente est refusée. Aucune suppression de film n'est possible par cette API.
//   GET  /api/films/liste                         films présents
//   POST /api/films/debut     { cle, type }       → { upload }
//   PUT  /api/films/partie?cle=&upload=&n=        corps : le morceau → { n, etag }
//   POST /api/films/fin       { cle, upload, parties: [{ partNumber, etag }] } → { cle, taille }
//   POST /api/films/abandon   { cle, upload }     abandonne un envoi inachevé
import { administrateur } from "../../_lib/acces.js";
import { CLE_FILM, typeFilm } from "../../_lib/films.js";

const ENTETES = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const PARTIE_MAX = 95 * 1024 * 1024;

function json(statut, contenu) {
  return new Response(JSON.stringify(contenu), { status: statut, headers: ENTETES });
}
const erreur = (statut, code, message) => json(statut, { erreur: code, message });

async function corpsJSON(requete) {
  try { return await requete.json(); } catch { return null; }
}

export async function onRequest({ request, env, params }) {
  const email = await administrateur(request, env);
  if (!email) return erreur(403, "interdit", "Réservé à l’administrateur.");
  if (!env.FILMS) return erreur(503, "non-relie", "L’hébergement des films (R2) n’est pas encore relié à l’espace famille.");
  const url = new URL(request.url);
  const action = Array.isArray(params.chemin) ? params.chemin.join("/") : String(params.chemin || "");

  if (action === "liste") {
    if (request.method !== "GET") return erreur(405, "methode", "Méthode non prise en charge.");
    const films = [];
    let curseur;
    do {
      const page = await env.FILMS.list({ cursor: curseur, limit: 1000 });
      for (const o of page.objects) films.push({ cle: o.key, taille: o.size, date: o.uploaded ? new Date(o.uploaded).toISOString() : null });
      curseur = page.truncated ? page.cursor : undefined;
    } while (curseur);
    return json(200, { films });
  }

  // Toute écriture vient de la page d'administration du site lui-même.
  if (request.headers.get("Origin") !== url.origin) return erreur(403, "origine", "Ouvrez la page d’administration des films pour envoyer un fichier.");

  if (action === "debut" && request.method === "POST") {
    const c = await corpsJSON(request);
    const cle = String(c?.cle || "");
    if (!CLE_FILM.test(cle)) return erreur(400, "cle", "Nom de fichier refusé : lettres, chiffres, tirets, et .mp4 ou .jpg.");
    if (await env.FILMS.head(cle)) return erreur(409, "existe", `${cle} est déjà en ligne : rien n’est remplacé.`);
    const envoi = await env.FILMS.createMultipartUpload(cle, {
      httpMetadata: { contentType: typeFilm(cle) },
      customMetadata: { envoyePar: email, envoyeLe: new Date().toISOString() }
    });
    return json(200, { cle, upload: envoi.uploadId });
  }

  if (action === "partie" && request.method === "PUT") {
    const cle = url.searchParams.get("cle") || "";
    const upload = url.searchParams.get("upload") || "";
    const n = Number(url.searchParams.get("n"));
    const taille = Number(request.headers.get("Content-Length"));
    if (!CLE_FILM.test(cle) || !upload || !Number.isInteger(n) || n < 1 || n > 10000) return erreur(400, "partie", "Morceau mal désigné.");
    if (!Number.isFinite(taille) || taille <= 0 || taille > PARTIE_MAX) return erreur(413, "taille", "Morceau trop gros ou vide.");
    const envoi = env.FILMS.resumeMultipartUpload(cle, upload);
    const partie = await envoi.uploadPart(n, request.body);
    return json(200, { n: partie.partNumber, etag: partie.etag });
  }

  if (action === "fin" && request.method === "POST") {
    const c = await corpsJSON(request);
    const cle = String(c?.cle || "");
    const parties = Array.isArray(c?.parties) ? c.parties : [];
    if (!CLE_FILM.test(cle) || !c?.upload || !parties.length || parties.some(p => !Number.isInteger(p?.partNumber) || typeof p?.etag !== "string")) {
      return erreur(400, "fin", "Fin d’envoi mal décrite.");
    }
    if (await env.FILMS.head(cle)) return erreur(409, "existe", `${cle} est déjà en ligne : rien n’est remplacé.`);
    const objet = await env.FILMS.resumeMultipartUpload(cle, String(c.upload)).complete(parties);
    return json(200, { cle, taille: objet.size });
  }

  if (action === "abandon" && request.method === "POST") {
    const c = await corpsJSON(request);
    const cle = String(c?.cle || "");
    if (!CLE_FILM.test(cle) || !c?.upload) return erreur(400, "abandon", "Envoi mal désigné.");
    await env.FILMS.resumeMultipartUpload(cle, String(c.upload)).abort();
    return json(200, { cle, abandonne: true });
  }

  return erreur(404, "inconnu", "Action inconnue.");
}
