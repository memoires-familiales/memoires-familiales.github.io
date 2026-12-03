// Lecture des films de l'espace famille rangés dans Cloudflare R2 : /prive/videos/<clé>.
// Cloudflare Access protège déjà tout le site ; la fonction revérifie la session avant de lire.
// Requêtes partielles (Range) pour la lecture progressive et l'avance rapide, y compris sur iPhone.
import { courrielAccess } from "../../_lib/acces.js";
import { CLE_FILM, typeFilm } from "../../_lib/films.js";

function texte(statut, message, extra = {}) {
  return new Response(message, {
    status: statut,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra }
  });
}

export async function onRequest({ request, env, params }) {
  if (request.method !== "GET" && request.method !== "HEAD") return texte(405, "Méthode non prise en charge.", { Allow: "GET, HEAD" });
  if (!(await courrielAccess(request, env))) return texte(403, "Réservé à la famille connectée.");
  const cle = Array.isArray(params.chemin) ? params.chemin.join("/") : String(params.chemin || "");
  if (!CLE_FILM.test(cle)) return texte(404, "Film introuvable.");
  if (!env.FILMS) return texte(503, "L’hébergement des films n’est pas encore relié à l’espace famille.");

  let objet;
  try {
    objet = request.method === "HEAD"
      ? await env.FILMS.head(cle)
      : await env.FILMS.get(cle, { range: request.headers, onlyIf: request.headers });
  } catch {
    // Plage impossible (au-delà de la fin du fichier)
    const tete = await env.FILMS.head(cle);
    if (!tete) return texte(404, "Film introuvable.");
    return texte(416, "Plage demandée hors du fichier.", { "Content-Range": `bytes */${tete.size}` });
  }
  if (!objet) return texte(404, "Film introuvable.");

  const entetes = new Headers({
    "Content-Type": typeFilm(cle),
    "Accept-Ranges": "bytes",
    "ETag": objet.httpEtag,
    "Cache-Control": "private, max-age=604800",
    "X-Content-Type-Options": "nosniff"
  });
  if (objet.uploaded) entetes.set("Last-Modified", new Date(objet.uploaded).toUTCString());
  const taille = objet.size;
  if (request.method === "HEAD") {
    entetes.set("Content-Length", String(taille));
    return new Response(null, { status: 200, headers: entetes });
  }
  // Condition remplie côté navigateur (If-None-Match…) : R2 ne renvoie pas de contenu.
  if (!("body" in objet) || !objet.body) return new Response(null, { status: 304, headers: entetes });
  if (request.headers.has("Range") && objet.range) {
    const p = objet.range;
    const longueur = "suffix" in p ? Math.min(p.suffix, taille) : (p.length ?? taille - (p.offset ?? 0));
    const debut = "suffix" in p ? taille - longueur : (p.offset ?? 0);
    entetes.set("Content-Range", `bytes ${debut}-${debut + longueur - 1}/${taille}`);
    entetes.set("Content-Length", String(longueur));
    return new Response(objet.body, { status: 206, headers: entetes });
  }
  entetes.set("Content-Length", String(taille));
  return new Response(objet.body, { status: 200, headers: entetes });
}
