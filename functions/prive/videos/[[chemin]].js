// Lecture des films de l'espace famille rangés dans Cloudflare R2 : /prive/videos/<clé>.
// Cloudflare Access protège déjà tout le site ; la fonction revérifie la session avant de lire.
// Requêtes partielles (Range) pour la lecture progressive et l'avance rapide, y compris sur iPhone
// (lecture commune avec /tele/ dans functions/_lib/films.js).
import { courrielAccess } from "../../_lib/acces.js";
import { CLE_FILM, lirePlage, reponseTexte, servirFilm } from "../../_lib/films.js";

export { lirePlage };

export async function onRequest({ request, env, params }) {
  if (request.method !== "GET" && request.method !== "HEAD") return reponseTexte(405, "Méthode non prise en charge.", { Allow: "GET, HEAD" });
  if (!(await courrielAccess(request, env))) return reponseTexte(403, "Réservé à la famille connectée.");
  const cle = Array.isArray(params.chemin) ? params.chemin.join("/") : String(params.chemin || "");
  if (!CLE_FILM.test(cle)) return reponseTexte(404, "Film introuvable.");
  return servirFilm(request, env, cle, "private, max-age=604800");
}
