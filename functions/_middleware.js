// Fonctions de l’espace famille : parmi les fichiers statiques, seuls prive/voix-provenance.js et
// prive/voix-transcriptions.js passent par ici (_routes.json ;
// /prive/videos/* y passe aussi, mais va directement à sa fonction) : la provenance des extraits de la
// voix (« D'où vient cet extrait » : fichiers d'origine, passages, liens Drive) et leurs
// transcriptions (V2, 23/12/2026) sont réservées à l'administrateur. Les autres membres reçoivent un refus ; le fichier n'est jamais mis en cache.
import { administrateur } from "./_lib/acces.js";
import { enApercu } from "./_lib/confidentialite.js";

const RESERVES = ["/prive/voix-provenance.js", "/prive/voix-transcriptions.js"];

export async function onRequest(contexte) {
  const { request, env } = contexte;
  if (!RESERVES.includes(new URL(request.url).pathname)) return contexte.next();
  if (enApercu(request) || !(await administrateur(request, env))) {
    return new Response("Réservé à l’administrateur.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
  const reponse = await contexte.next();
  const entetes = new Headers(reponse.headers);
  entetes.set("Cache-Control", "private, no-store");
  return new Response(reponse.body, { status: reponse.status, headers: entetes });
}
