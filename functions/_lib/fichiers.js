// Envoie un fichier publié du site (liaison ASSETS de Cloudflare Pages) à la place de son adresse protégée.
// Le contrôle d'accès est fait avant, par la fonction appelante. Cloudflare Pages ne sait pas envoyer un
// fichier par morceaux (Range), nécessaires pour avancer dans un enregistrement : ils sont découpés ici.
import { lirePlage, reponseTexte } from "./films.js";

const TYPES = { js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", jpg: "image/jpeg", mp3: "audio/mpeg", mp4: "video/mp4", m4v: "video/mp4", apk: "application/vnd.android.package-archive" };

export async function servirFichier(request, env, chemin, cache) {
  const media = /\.(mp3|mp4|m4v)$/.test(chemin), condition = request.headers.get("If-None-Match");
  const r = await env.ASSETS.fetch(new Request(new URL(chemin, request.url), { headers: condition ? { "If-None-Match": condition } : {} }));
  if (r.status !== 200 && r.status !== 304) return reponseTexte(404, "Contenu introuvable.");
  const entetes = new Headers({
    "Content-Type": TYPES[chemin.split(".").pop()], "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow", "Cross-Origin-Resource-Policy": "same-origin"
  });
  if (r.headers.get("ETag")) entetes.set("ETag", r.headers.get("ETag"));
  if (r.status === 304) return new Response(null, { status: 304, headers: entetes });
  if (media) entetes.set("Accept-Ranges", "bytes");
  if (request.method === "HEAD") return new Response(null, { headers: entetes });
  const plage = media ? lirePlage(request.headers.get("Range")) : null;
  if (!plage) return new Response(r.body, { headers: entetes });

  const octets = await r.arrayBuffer(), taille = octets.byteLength;
  const debut = "suffixe" in Object(plage) ? Math.max(0, taille - plage.suffixe) : plage.debut;
  const fin = Math.min(plage.fin ?? taille - 1, taille - 1);
  if (plage === "impossible" || plage.suffixe === 0 || debut >= taille) {
    return reponseTexte(416, "Plage demandée hors du fichier.", { "Content-Range": `bytes */${taille}` });
  }
  entetes.set("Content-Range", `bytes ${debut}-${fin}/${taille}`);
  entetes.set("Content-Length", String(fin - debut + 1));
  return new Response(octets.slice(debut, fin + 1), { status: 206, headers: entetes });
}
