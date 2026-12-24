// Code de l'application télé (public, sans aucune donnée) : /tele/app/<fichier>. Le reste de assets/ est
// derrière Cloudflare Access, que la télé ne passe pas.
import { reponseTexte } from "../../_lib/films.js";
import { servirFichier } from "../../_lib/fichiers.js";

const FICHIERS = {
  "tv.css": "/assets/tele/tv.css", "lien.js": "/assets/tele/lien.js", "catalogue.js": "/assets/tele/catalogue.js", "tv.js": "/assets/tele/tv.js",
  "anciennes.js": "/assets/tele/anciennes.js", "souris.js": "/assets/tele/souris.js", "samsung.js": "/assets/tele/samsung.js", "qr.js": "/assets/tele/qr.js", "connexion.js": "/assets/tele/connexion.js",
  "recit.js": "/assets/js/recit.js", "corrections-validees.js": "/assets/js/corrections-validees.js"
};

export async function onRequest({ request, env, params }) {
  if (request.method !== "GET" && request.method !== "HEAD") return reponseTexte(405, "Lecture seulement.", { Allow: "GET, HEAD" });
  const nom = [].concat(params.chemin || []).join("/");
  if (!Object.hasOwn(FICHIERS, nom)) return reponseTexte(404, "Fichier introuvable.");
  return servirFichier(request, env, FICHIERS[nom], "private, no-cache");
}
