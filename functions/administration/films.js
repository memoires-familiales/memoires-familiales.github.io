import { ENTETES, page, onglets, refus } from "../_lib/page-admin.js";

export async function onRequest(contexte) {
  const { request } = contexte;
  const non = await refus(contexte);
  if (non) return non;
  const contenu = `
  ${onglets("/administration/films")}
  <div class="tete">
    <h1>Films en ligne</h1>
    <p class="resume">Les films de l’espace famille sont rangés dans Cloudflare R2, lisibles seulement par la famille connectée. Choisissez les films exportés par la vidéothèque (dossier « 04-Films-valides ») : ils sont envoyés par morceaux, sous leur nom court (VHS001-S001.mp4). Un film déjà en ligne n’est jamais remplacé, et rien ne peut être supprimé d’ici.</p>
  </div>
  <section aria-labelledby="titre-envoi">
    <h2 id="titre-envoi">Envoyer des films</h2>
    <p><label class="bouton" for="fichiers-films">Choisir des films…</label>
    <input id="fichiers-films" type="file" accept=".mp4,.m4v,.jpg,.jpeg" multiple hidden></p>
    <ol id="envois-films" class="envois-films"></ol>
  </section>
  <section aria-labelledby="titre-presents">
    <h2 id="titre-presents">Déjà en ligne</h2>
    <div id="liste-films-r2"></div>
  </section>
  <p id="message-films" class="avis" role="status" aria-atomic="true">Chargement…</p>`;
  const scripts = `
<script src="/assets/js/site.js"></script>
<script src="/assets/js/administration-films.js"></script>`;
  return new Response(request.method === "HEAD" ? null : page("Films en ligne", contenu, scripts), { headers: ENTETES });
}
