// Échanges de l'application télé, sans session Access (functions/_lib/televiseurs.js) :
//   POST /tele/api/code          une télé inconnue demande un code à approuver sur un téléphone
//   GET  /tele/api/attente       ce code est-il approuvé ?
//   GET  /tele/api/etat          la télé est-elle toujours connectée ? donne aussi sa clé de lecture (sons et films)
//   GET  /tele/api/corrections   corrections validées, comme sur le site (jamais leur auteur)
// Rien d'autre : la télé ne peut rien écrire dans l'espace famille.
import { televiseur, demanderCode, codeEnAttente, codeLisible, empreinteRecue, preparer } from "../../_lib/televiseurs.js";
import { cleLecture } from "../../_lib/tele.js";
import { reponse, erreur } from "../../_lib/membres.js";
import { correctionsAcceptees } from "../../api/corrections/[[chemin]].js";

export async function onRequest({ request, env, params }) {
  const chemin = [].concat(params.chemin || []).join("/"), db = env.CORRECTIONS;
  if (!["code", "attente", "etat", "corrections"].includes(chemin)) return erreur(404, "introuvable", "Adresse inconnue.");
  const methode = chemin === "code" ? "POST" : "GET";
  if (request.method !== methode) return erreur(405, "methode", "Méthode non prise en charge.", { Allow: methode });
  if (!db) return erreur(503, "base", "L’espace famille ne répond pas.");

  if (chemin === "code") {
    if (request.headers.get("Origin") !== new URL(request.url).origin) return erreur(403, "origine", "Requête refusée.");
    let c;
    try { c = JSON.parse((await request.text()).slice(0, 1000)); } catch { return erreur(400, "format", "Requête illisible."); }
    const d = await demanderCode(request, env, c?.modele);
    if (d.limite) return erreur(429, "limite", "Trop de codes demandés. Réessayez dans dix minutes.");
    return reponse({ code: codeLisible(d.code), expire_le: d.expire_le }, 201, { "Set-Cookie": d.cookie });
  }

  const tele = await televiseur(request, env, true);
  if (chemin === "attente") {
    if (tele) return reponse({ etat: "connectee" });
    await preparer(db);
    return reponse({ etat: await codeEnAttente(db, "empreinte", await empreinteRecue(request)) ? "attente" : "expire" });
  }
  if (!tele) return erreur(401, "tele", "Cette télé n’est pas connectée.");
  if (chemin === "etat") return reponse({ nom: tele.nom, lecture: await cleLecture(tele.id, env) });
  return reponse({ corrections: await correctionsAcceptees(db) });
}
