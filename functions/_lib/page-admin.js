// Gabarit commun aux trois pages d'administration : en-têtes, page, onglets, accès réservé.
import { administrateur } from "./acces.js";

export const ENTETES = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
};

export function page(titre, corps, scripts = "") {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titre} — Mémoires familiales</title>
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<script src="/assets/js/theme.js"></script>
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

const ONGLETS = [["/administration/", "Corrections"], ["/administration/membres", "Membres"], ["/administration/films", "Films"], ["/administration/questions", "Questions"]];
export function onglets(actif) {
  return `<nav class="onglets-admin" aria-label="Administration">
    ${ONGLETS.map(([url, titre]) => `<a href="${url}"${url === actif ? ' aria-current="page"' : ""}>${titre}</a>`).join("\n    ")}
    <button type="button" class="bouton bouton--discret" data-voir-comme-membre>Voir comme un membre</button>
  </nav>`;
}

// null si l'administrateur peut continuer, sinon la réponse à renvoyer.
export async function refus({ request, env }) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { ...ENTETES, Allow: "GET, HEAD" } });
  }
  if (await administrateur(request, env)) return null;
  return new Response(request.method === "HEAD" ? null : page("Accès réservé", `
      <div class="tete"><h1>Accès réservé</h1>
      <p class="resume">Connectez-vous avec le compte administrateur de l’espace famille.</p></div>
      <p><a class="bouton" href="/cdn-cgi/access/logout">Changer de compte</a></p>`),
  { status: 403, headers: ENTETES });
}
