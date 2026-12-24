// Installation de l'application télé, sans session Access (règles : functions/_lib/installation.js) :
//   GET /tele/installer                          la page qui demande le code
//   GET /tele/installer?code=…                   vérifie le code tapé, puis renvoie vers le fichier
//   GET /tele/installer/<code>/memoires-tv.apk   le fichier (Downloader veut une adresse qui finit par .apk)
import { lireCodeInstallation, codeInstallationValable } from "../../_lib/installation.js";
import { servirFichier } from "../../_lib/fichiers.js";

const FICHIER = "memoires-tv.apk";
const PERIME = "Ce code n’est pas valable, ou il a plus d’une demi-heure. Demandez-en un nouveau sur votre téléphone.";

function page(request, statut, message = "") {
  return new Response(request.method === "HEAD" ? null : `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Installer l’application télé</title>
<style>
body { margin: 0; padding: 6vh 6vw; background: #1b1410; color: #f7e8c9; font: 1.25rem/1.5 system-ui, sans-serif; }
h1 { margin: 0 0 1rem; font: 2rem/1.2 Georgia, serif; }
input, button { box-sizing: border-box; min-height: 3.2rem; padding: 0 1rem; border-radius: .5rem; font: inherit; }
input { width: 12rem; max-width: 100%; margin: .4rem .6rem .6rem 0; border: 2px solid #d9a55c; background: #fff; color: #1b1410; font-size: 1.5rem; letter-spacing: .1em; text-transform: uppercase; }
button { border: 0; background: #d9a55c; color: #1b1410; font-weight: 700; }
input:focus, button:focus { outline: 4px solid #fff; outline-offset: 2px; }
label { display: block; }
.message { font-weight: 700; }
</style>
</head>
<body>
<h1>Installer l’application télé</h1>
${message ? `<p class="message" role="alert">${message}</p>` : ""}
<form method="get" action="/tele/installer">
<label for="code">Code d’installation</label>
<input id="code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" required autofocus>
<button type="submit">Télécharger</button>
</form>
<p>Le code se demande sur un téléphone, dans l’espace famille, page « Sur la télé ».</p>
</body>
</html>`, { status: statut, headers: {
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  } });
}

export async function onRequest({ request, env, params }) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  const url = new URL(request.url), morceaux = [].concat(params.chemin || []);
  const direct = morceaux.length === 2 && morceaux[1] === FICHIER;
  if (morceaux.length && !direct) return page(request, 404);
  if (!direct && !url.searchParams.has("code")) return page(request, 200);
  if (!env.CORRECTIONS) return page(request, 503, "L’espace famille ne répond pas. Réessayez dans un instant.");
  const code = lireCodeInstallation(direct ? morceaux[0] : url.searchParams.get("code"));
  if (!(await codeInstallationValable(env.CORRECTIONS, code))) return page(request, 404, PERIME);
  if (!direct) return new Response(null, { status: 302, headers: { Location: `/tele/installer/${code}/${FICHIER}`, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  const r = await servirFichier(request, env, "/prive/" + FICHIER, "private, no-store");
  if (r.ok) r.headers.set("Content-Disposition", `attachment; filename="${FICHIER}"`);
  return r;
}
