// Lecture d'un film par la télévision (AirPlay, Chromecast) : /tele/<clé>?e=…&s=… (functions/_lib/tele.js).
// Cloudflare Access laisse passer ce seul chemin : la signature, datée et propre à un film, fait foi.
import { CLE_FILM, reponseTexte, servirFilm } from "../_lib/films.js";
import { lienTeleValide } from "../_lib/tele.js";

export async function onRequest({ request, env, params }) {
  if (request.method !== "GET" && request.method !== "HEAD") return reponseTexte(405, "Méthode non prise en charge.", { Allow: "GET, HEAD" });
  const cle = Array.isArray(params.chemin) ? params.chemin.join("/") : String(params.chemin || "");
  if (!CLE_FILM.test(cle) || !/\.(mp4|m4v)$/i.test(cle)) return reponseTexte(404, "Film introuvable.");
  const adresse = new URL(request.url);
  if (!(await lienTeleValide(cle, adresse.searchParams.get("e"), adresse.searchParams.get("s"), env))) {
    return reponseTexte(403, "Lien expiré ou invalide : relancez la lecture sur la télévision depuis l’espace famille.");
  }
  // Pas de cache partagé : la réponse ne doit servir qu'à la télévision qui l'a demandée.
  return servirFilm(request, env, cle, "private, no-transform, max-age=3600");
}
