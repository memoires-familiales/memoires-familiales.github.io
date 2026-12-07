// Films rangés dans Cloudflare R2 (liaison FILMS du projet Pages espace-famille).
// Une clé est un nom de fichier simple, sans dossier : VHS001-S001.mp4, VHS001-S001.jpg…

export const CLE_FILM = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(mp4|m4v|jpg|jpeg|vtt)$/;

export const TYPES_FILM = {
  mp4: "video/mp4", m4v: "video/mp4", jpg: "image/jpeg", jpeg: "image/jpeg", vtt: "text/vtt; charset=utf-8"
};

export function typeFilm(cle) {
  return TYPES_FILM[String(cle).split(".").pop().toLowerCase()] || "application/octet-stream";
}

// Nom donné par le kit de la vidéothèque (VHS001-M001-S001_00-00-00_00-03-49.mp4) → clé R2 (VHS001-S001.mp4).
export function cleDepuisNom(nom) {
  const m = /^((?:VHS|VHSC|DVD|CD|DV|NUM|8MM)\d{3}|(?:HI8|V8|D8|S8|8MM)-\d{3})-M\d{3}-(S\d{3})_[\d-]+_[\d-]+\.(mp4|jpg)$/i.exec(nom);
  return m ? `${m[1].toUpperCase()}-${m[2].toUpperCase()}.${m[3].toLowerCase()}` : nom;
}

function texte(statut, message, extra = {}) {
  return new Response(message, {
    status: statut,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra }
  });
}
export { texte as reponseTexte };

// Plage demandée par le navigateur (une seule) : « bytes=a-b », « bytes=a- » ou « bytes=-n ».
// La plage est lue ici plutôt que dans la réponse de R2, dont l'objet « range » n'a pas la même forme
// selon la demande (tous ses champs présents, certains indéfinis) : d'où un Content-Range « NaN »
// et une vidéo illisible au premier essai réel, le 5 décembre 2026.
export function lirePlage(entete) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(entete || "").trim());
  if (!m || (m[1] === "" && m[2] === "")) return null;
  if (m[1] === "") return { suffixe: Number(m[2]) };
  const debut = Number(m[1]);
  if (m[2] === "") return { debut };
  const fin = Number(m[2]);
  return fin < debut ? "impossible" : { debut, fin };
}

// Envoie un film (ou une affiche) rangé dans R2, entier ou par plage (Range), avec 304 et HEAD.
// Le contrôle d'accès est fait avant, par la fonction appelante.
export async function servirFilm(request, env, cle, cache) {
  if (!env.FILMS) return texte(503, "L’hébergement des films n’est pas encore relié à l’espace famille.");
  const plage = request.method === "GET" ? lirePlage(request.headers.get("Range")) : null;
  let objet;
  try {
    if (plage === "impossible" || (plage && "suffixe" in plage && plage.suffixe === 0)) throw new Error("plage");
    const range = !plage ? undefined
      : "suffixe" in plage ? { suffix: plage.suffixe }
      : "fin" in plage ? { offset: plage.debut, length: plage.fin - plage.debut + 1 }
      : { offset: plage.debut };
    objet = request.method === "HEAD"
      ? await env.FILMS.head(cle)
      : await env.FILMS.get(cle, range ? { range, onlyIf: request.headers } : { onlyIf: request.headers });
  } catch {
    // Plage impossible (au-delà de la fin du fichier)
    const tete = await env.FILMS.head(cle);
    if (!tete) return texte(404, "Film introuvable.");
    return texte(416, "Plage demandée hors du fichier.", { "Content-Range": `bytes */${tete.size}` });
  }
  if (!objet) return texte(404, "Film introuvable.");

  const entetes = new Headers({
    "Content-Type": typeFilm(cle),
    "Accept-Ranges": "bytes",
    "ETag": objet.httpEtag,
    "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff"
  });
  if (objet.uploaded) entetes.set("Last-Modified", new Date(objet.uploaded).toUTCString());
  const taille = objet.size;
  if (request.method === "HEAD") {
    entetes.set("Content-Length", String(taille));
    return new Response(null, { status: 200, headers: entetes });
  }
  // Condition remplie côté navigateur (If-None-Match…) : R2 ne renvoie pas de contenu.
  if (!("body" in objet) || !objet.body) return new Response(null, { status: 304, headers: entetes });
  if (plage) {
    const debut = "suffixe" in plage ? Math.max(0, taille - plage.suffixe) : plage.debut;
    const fin = "fin" in plage ? Math.min(plage.fin, taille - 1) : taille - 1;
    if (debut >= taille) return texte(416, "Plage demandée hors du fichier.", { "Content-Range": `bytes */${taille}` });
    entetes.set("Content-Range", `bytes ${debut}-${fin}/${taille}`);
    entetes.set("Content-Length", String(fin - debut + 1));
    return new Response(objet.body, { status: 206, headers: entetes });
  }
  entetes.set("Content-Length", String(taille));
  return new Response(objet.body, { status: 200, headers: entetes });
}
