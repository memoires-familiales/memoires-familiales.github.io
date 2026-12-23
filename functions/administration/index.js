import { ENTETES, page, onglets, refus } from "../_lib/page-admin.js";

export async function onRequest(contexte) {
  const { request } = contexte;
  const non = await refus(contexte);
  if (non) return non;
  const contenu = `
  ${onglets("/administration/")}
  <div class="tete">
    <h1>Administration des corrections</h1>
    <p class="resume">Examinez les propositions relatives aux photos et aux fiches de l’arbre, puis préparez les corrections à reporter dans les sources.</p>
  </div>
  <div class="indicateurs-admin" id="indicateurs-admin" aria-label="État des corrections"></div>
  <section id="outils-admin" class="outils-admin" aria-label="Filtrer et exporter" hidden>
    <div class="filtres-admin">
      <label>Recherche<input id="q-admin" type="search" placeholder="Nom, photo, remarque…" autocomplete="off"></label>
      <label>Rubrique<select id="type-admin"><option value="">Toutes</option><option value="photo">Photothèque</option><option value="film">Films</option><option value="personne">Arbre</option></select></label>
      <label>État<select id="etat-admin"><option value="ouvert">À examiner</option><option value="">Tous les états</option></select></label>
    </div>
    <div class="exports-admin">
      <span>Lot à intégrer</span>
      <a class="bouton bouton--discret" href="/api/corrections?format=csv&amp;lot=1">CSV</a>
      <a class="bouton bouton--discret" href="/api/corrections?format=json&amp;lot=1">JSON</a>
      <a href="/api/corrections?format=json">Historique complet (JSON)</a>
    </div>
  </section>
  <p id="message-admin" class="avis" role="status" aria-atomic="true">Chargement des propositions…</p>
  <div id="liste-admin"></div>`;
  const scripts = `
<script src="/assets/js/site.js"></script>
<script src="/prive/arbre.js"></script>
<script src="/prive/photos.js"></script>
<script src="/prive/films.js"></script>
<script src="/prive/identites.js"></script>
<script src="/assets/js/identites.js"></script>
<script src="/assets/js/corrections-validees.js"></script>
<script src="/assets/js/administration.js"></script>`;
  return new Response(request.method === "HEAD" ? null : page("Administration des corrections", contenu, scripts), { headers: ENTETES });
}
