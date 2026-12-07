// Liens « télé » pour les films affichés (voir functions/_lib/tele.js) : GET /api/tele?f=<clé>&f=<clé>…
// Réservé à la famille connectée ; réponse { expire, liens: { <clé>: "/tele/…" } }, jamais mise en cache.
import { courrielAccess } from "../_lib/acces.js";
import { CLE_FILM } from "../_lib/films.js";
import { lienTele, secretTele } from "../_lib/tele.js";

const MAX_FILMS = 200;

function json(statut, donnees) {
  return new Response(JSON.stringify(donnees), {
    status: statut,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
  });
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json(405, { erreur: "Méthode non prise en charge." });
  if (!(await courrielAccess(request, env))) return json(403, { erreur: "Réservé à la famille connectée." });
  if (!secretTele(env)) return json(503, { erreur: "La lecture sur la télévision n’est pas encore réglée." });
  const cles = [...new Set(new URL(request.url).searchParams.getAll("f"))]
    .filter(c => CLE_FILM.test(c) && /\.(mp4|m4v)$/i.test(c));
  if (!cles.length) return json(400, { erreur: "Aucun film demandé." });
  if (cles.length > MAX_FILMS) return json(400, { erreur: "Trop de films demandés à la fois." });
  const maintenant = Date.now();
  const liens = {};
  let expire = 0;
  for (const cle of cles) {
    const l = await lienTele(cle, env, maintenant);
    liens[cle] = l.lien;
    expire = l.expire;
  }
  return json(200, { expire, liens });
}
