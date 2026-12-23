import { ENTETES, page, onglets, refus } from "../_lib/page-admin.js";

export async function onRequest(contexte) {
  const { request } = contexte;
  const non = await refus(contexte);
  if (non) return non;
  const contenu = `
  ${onglets("/administration/membres")}
  <div class="tete">
    <h1>Gestion des membres</h1>
    <p class="resume">Demandes d’accès, comptes autorisés, suspendus ou révoqués, et fréquentation de l’espace famille. Vous seul décidez : aucune adresse n’entre sans votre accord.</p>
  </div>
  <div class="indicateurs-admin" id="indicateurs-membres" aria-label="État des accès"></div>
  <div id="alertes-membres"></div>
  <section aria-labelledby="titre-demandes">
    <h2 id="titre-demandes">Demandes d’accès</h2>
    <div class="filtres-admin filtres-membres">
      <label>État<select id="etat-demandes"><option value="en attente">En attente</option><option value="">Toutes</option><option value="acceptée">Acceptées</option><option value="refusée">Refusées</option></select></label>
    </div>
    <div id="liste-demandes"></div>
  </section>
  <section aria-labelledby="titre-membres">
    <h2 id="titre-membres">Membres</h2>
    <div class="filtres-admin filtres-membres">
      <label>Recherche<input id="q-membres" type="search" placeholder="Nom, adresse…" autocomplete="off"></label>
      <label>Statut<select id="statut-membres"><option value="">Tous</option><option value="autorisé">Autorisés</option><option value="suspendu">Suspendus</option><option value="révoqué">Révoqués</option><option value="inactif">Inactifs</option><option value="synchro">Synchronisation à faire</option></select></label>
    </div>
    <div class="exports-admin">
      <button type="button" class="bouton bouton--discret" id="ajouter-membre">Ajouter un membre</button>
      <button type="button" class="bouton bouton--discret" id="importer-cloudflare" hidden>Importer les adresses déjà autorisées dans Cloudflare</button>
      <a class="bouton bouton--discret" href="/api/membres/export?format=csv">Exporter (CSV)</a>
      <a class="bouton bouton--discret" href="/favoris/index.html#membres">Favoris des membres</a>
      <a class="bouton bouton--discret" href="/connecter/index.html">Télés connectées</a>
    </div>
    <div id="liste-membres"></div>
  </section>
  <section aria-labelledby="titre-journal">
    <h2 id="titre-journal">Journal des décisions</h2>
    <ol id="journal-membres" class="journal-membres"></ol>
  </section>
  <p id="message-membres" class="avis" role="status" aria-atomic="true">Chargement…</p>
  <dialog id="fiche-membre" class="fiche-membre" aria-labelledby="fiche-membre-titre"></dialog>
  <dialog id="dialogue-membre" class="fiche-membre" aria-labelledby="dialogue-membre-titre"></dialog>`;
  const scripts = `
<script src="/assets/js/site.js"></script>
<script src="/assets/js/administration-membres.js"></script>`;
  return new Response(request.method === "HEAD" ? null : page("Gestion des membres", contenu, scripts), { headers: ENTETES });
}
