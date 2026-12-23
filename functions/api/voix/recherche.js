// Recherche dans les transcriptions des enregistrements (V2, 23/12/2026) : GET /api/voix/recherche?q=…
// Les transcriptions sont réservées à l'administrateur. Elles aident à retrouver un enregistrement, mais la
// réponse ne contient que des identifiants : ni texte, ni extrait, ni position, ni nombre d'occurrences.
import { courrielAccess } from "../../_lib/acces.js";
import { reponse, erreur } from "../../_lib/membres.js";

const MOTS_MAX = 6;
let index;   // gardé en mémoire tant que la fonction reste chaude

export const normaliser = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/[^a-z0-9]+/g, " ").trim();

async function lire(env, origine, chemin) {
  const r = await env.ASSETS.fetch(new Request(new URL(chemin, origine)));
  const t = r.ok ? await r.text() : "";
  const debut = t.indexOf("= {");
  return debut < 0 ? null : JSON.parse(t.slice(debut + 2, t.lastIndexOf("}") + 1));
}

async function charger(env, origine) {
  // Avant la séparation des transcriptions (outils/catalogue_voix.py), elles sont encore dans voix.js
  const textes = await lire(env, origine, "/prive/voix-transcriptions.js")
    || Object.fromEntries(((await lire(env, origine, "/prive/voix.js"))?.extraits || []).map(e => [e.id, e]));
  return Object.entries(textes).map(([id, t]) => [id, " " + normaliser(t.transcription) + " "]);
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return erreur(405, "methode", "Méthode non prise en charge.", { Allow: "GET" });
  if (!(await courrielAccess(request, env))) return erreur(401, "connexion", "Connexion requise.");
  const url = new URL(request.url);
  const mots = normaliser((url.searchParams.get("q") || "").slice(0, 160)).split(" ").filter(m => m.length >= 3).slice(0, MOTS_MAX);
  if (!mots.length || !env.ASSETS) return reponse({ ids: [] });
  try {
    index ??= charger(env, url.origin);
    const lignes = await index;
    return reponse({ ids: lignes.filter(([, t]) => mots.every(m => t.includes(" " + m))).map(([id]) => id) });
  } catch {
    index = undefined;
    return reponse({ ids: [] });
  }
}
