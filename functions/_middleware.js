// Fonctions de l’espace famille : parmi les fichiers statiques, seule prive/voix-provenance.js passe par ici (_routes.json ;
// /prive/videos/* y passe aussi, mais va directement à sa fonction) : la provenance des extraits de la
// voix (« D'où vient cet extrait » : fichiers d'origine, passages, liens Drive) est réservée à
// l'administrateur. Les autres membres reçoivent un refus ; le fichier n'est jamais mis en cache.
import { administrateur } from "./_lib/acces.js";

const RESERVE = "/prive/voix-provenance.js";

export async function onRequest(contexte) {
  const { request, env } = contexte;
  if (new URL(request.url).pathname !== RESERVE) return contexte.next();
  if (!(await administrateur(request, env))) {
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
