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
    <a href="/administration/membres">Membres</a>
    <a href="/administration/films" aria-current="page">Films</a>
  </nav>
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
