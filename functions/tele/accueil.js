// Page de l'application télé : /tele/accueil. Cloudflare Access laisse passer /tele ; la clé de la télé
// (functions/_lib/televiseurs.js) décide seule. Télé connue : l'application. Sinon : le QR code à approuver.
import { televiseur, televiseurRefuse, noterVue, cookieRenouvele, preparer } from "../_lib/televiseurs.js";

const APPLICATION = ["prive/photos.js", "prive/voix.js", "prive/films.js", "prive/livre.js", "prive/livre-texte.js", "prive/cadrages.js", "prive/illustrations.js",
  "app/anciennes.js", "app/samsung.js", "app/lien.js", "app/corrections-validees.js", "app/recit.js", "app/catalogue.js"];
const CONNEXION = ["app/anciennes.js", "app/samsung.js", "app/qr.js", "app/connexion.js"];

function page(scripts) {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=960">
<meta name="robots" content="noindex, nofollow">
<title>Mémoires familiales, télé</title>
<link rel="stylesheet" href="app/tv.css">
</head>
<body>
<main id="ecran"><p class="attente">Chargement des souvenirs…</p></main>
${scripts.map(s => `<script src="${s}"></script>`).join("\n")}
</body>
</html>`;
}

export async function onRequest({ request, env }) {
  const entetes = new Headers({
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
  });
  if (request.method !== "GET" && request.method !== "HEAD") {
    entetes.set("Allow", "GET, HEAD");
    return new Response(null, { status: 405, headers: entetes });
  }
  const db = env.CORRECTIONS;
  if (!db) return new Response("L’espace famille ne répond pas.", { status: 503, headers: entetes });
  const tele = await televiseur(request, env, true);
  if (tele) {
    entetes.append("Set-Cookie", cookieRenouvele(request));
    if (request.method === "GET") await noterVue(db, tele.id);
  } else {
    await preparer(db);
    // Télé retirée ou compte suspendu : les photos et les réglages gardés par la télé sont effacés.
    if (await televiseurRefuse(request, db)) entetes.set("Clear-Site-Data", '"cache", "storage"');
  }
  return new Response(request.method === "HEAD" ? null : page(tele ? APPLICATION : CONNEXION), { headers: entetes });
}
