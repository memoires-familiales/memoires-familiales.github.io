import { administrateur } from "../_lib/acces.js";

const ENTETES = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};

function page(titre, corps, scripts = "") {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titre} — Mémoires familiales</title>
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/css/site.css">
<link rel="stylesheet" href="/assets/css/administration.css">
</head>
<body data-racine="/" data-page="administration">
<header class="bandeau">
  <a class="bandeau__nom" href="/">Mémoires familiales</a>
  <nav aria-label="Navigation principale" data-nav><a href="/">Accueil</a></nav>
</header>
<main class="page page-administration">${corps}</main>
${scripts}
</body>
</html>`;
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { ...ENTETES, Allow: "GET, HEAD" } });
  }
  const autorise = await administrateur(request, env);
  if (!autorise) {
    return new Response(request.method === "HEAD" ? null : page("Accès réservé", `
      <div class="tete"><h1>Accès réservé</h1>
      <p class="resume">Connectez-vous avec le compte administrateur de l’espace famille.</p></div>
      <p><a class="bouton" href="/cdn-cgi/access/logout">Changer de compte</a></p>`),
    { status: 403, headers: ENTETES });
  }
  const contenu = `
  <nav class="onglets-admin" aria-label="Administration">
    <a href="/administration/">Corrections</a>
    <a href="/administration/membres" aria-current="page">Membres</a>
    <a href="/administration/films">Films</a>
  </nav>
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
