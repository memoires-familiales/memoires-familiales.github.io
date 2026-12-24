// Contenus de l'espace famille pour une télé connectée : /tele/prive/… lit les mêmes fichiers que le site
// (prive/…), sans copie. Lecture seule, et seulement ce que l'application affiche : la liste ci-dessous.
// La provenance et les transcriptions des voix, l'arbre, les archives… n'y sont pas, volontairement.
import { televiseur, televiseurNumero } from "../../_lib/televiseurs.js";
import { teleDeLaCle } from "../../_lib/tele.js";
import { CLE_FILM, reponseTexte, servirFilm } from "../../_lib/films.js";
import { servirFichier } from "../../_lib/fichiers.js";

const SEMAINE = "private, max-age=604800";
const REVERIFIE = "private, no-cache";
const NOM = "[A-Za-z0-9_][A-Za-z0-9._-]*";
const PERMIS = [
  [/^(photos|voix|films|livre|livre-texte|cadrages|illustrations)\.js$/, REVERIFIE],
  [new RegExp(`^images/(web|miniatures)/${NOM}\\.jpg$`), SEMAINE],
  [new RegExp(`^audio/${NOM}\\.mp3$`), SEMAINE],
  [new RegExp(`^films/${NOM}\\.(jpg|mp4|m4v)$`), SEMAINE]
];

export async function onRequest({ request, env, params }) {
  if (request.method !== "GET" && request.method !== "HEAD") return reponseTexte(405, "Lecture seulement.", { Allow: "GET, HEAD" });
  const chemin = [].concat(params.chemin || []).join("/");
  const video = /^videos\/([^/]+)$/.exec(chemin)?.[1];
  const permis = PERMIS.find(([motif]) => motif.test(chemin));
  if (!permis && !(video && CLE_FILM.test(video))) return reponseTexte(404, "Contenu introuvable.");
  // Sans cookie (lecteur des télés Samsung) : la clé de lecture suffit, pour un son ou un film seulement.
  const lecture = video || /\.(mp3|mp4|m4v)$/.test(chemin) ? new URL(request.url).searchParams.get("lecture") : "";
  if (!(await televiseur(request, env)) && !(lecture && await televiseurNumero(await teleDeLaCle(lecture, env), env))) return reponseTexte(401, "Cette télé n’est pas connectée.");
  return video ? servirFilm(request, env, video, SEMAINE) : servirFichier(request, env, "/prive/" + chemin, permis[1]);
}
