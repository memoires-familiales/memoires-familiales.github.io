// Télés connectées à l'espace famille, côté membre (page connecter/, derrière Cloudflare Access) :
//   GET  /api/televiseurs            les télés de la personne connectée
//   GET  /api/televiseurs?toutes=1   administrateur : les télés de toute la famille
//   GET  /api/televiseurs?code=…     la télé qui montre ce code
//   POST /api/televiseurs            { action: "approuver", code, nom } | { action: "refuser", code } | { action: "retirer", id }
//                                | { action: "installation" } : un code pour télécharger l'application sur une télé
import { courrielAccess, estAdministrateur } from "../_lib/acces.js";
import { reponse, erreur, texte } from "../_lib/membres.js";
import { enApercu } from "../_lib/confidentialite.js";
import { creerCodeInstallation, DUREE_INSTALLATION_MIN } from "../_lib/installation.js";
import { preparer, lireCode, codeEnAttente, codeLisible, approuver, refuser, retirer, listerTeles, MAX_PAR_MEMBRE } from "../_lib/televiseurs.js";

const FERME = "Votre accès à l’espace famille est fermé.";
const PERIME = "Ce code n’est plus valable. Demandez-en un nouveau sur la télé.";

export async function onRequest({ request, env }) {
  const email = await courrielAccess(request, env), db = env.CORRECTIONS;
  if (!email) return erreur(401, "connexion", "Connectez-vous à l’espace famille pour connecter une télé.");
  if (!db) return erreur(503, "base", "Les télés ne peuvent pas être connectées pour le moment.");
  const url = new URL(request.url), apercu = enApercu(request);
  const admin = !apercu && estAdministrateur(email, env);

  if (request.method === "GET") {
    await preparer(db);
    if (url.searchParams.has("code")) {
      const c = await codeEnAttente(db, "code", lireCode(url.searchParams.get("code")));
      return c ? reponse({ code: codeLisible(c.code), modele: c.modele, expire_le: c.expire_le }) : erreur(404, "code", PERIME);
    }
    const toutes = url.searchParams.get("toutes") === "1";
    if (toutes && !admin) return erreur(403, "admin", "Réservé à l’administrateur.");
    const teles = await listerTeles(db, toutes ? "" : email);
    return reponse({ admin, teles: teles.map(t => ({ id: t.id, nom: t.nom, modele: t.modele, connecte_le: t.connecte_le, vu_le: t.vu_le,
      ...(toutes ? { membre: [t.prenom, t.famille].filter(Boolean).join(" ") || t.email, active: t.statut === "autorisé" } : {}) })) });
  }

  if (request.method !== "POST") return erreur(405, "methode", "Méthode non prise en charge.", { Allow: "GET, POST" });
  if (request.headers.get("Origin") !== url.origin) return erreur(403, "origine", "Requête refusée.");
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) return erreur(415, "format", "Format JSON attendu.");
  if (apercu) return erreur(403, "apercu", "Vue « comme un membre » : consultation seulement.");
  let c;
  try { c = JSON.parse((await request.text()).slice(0, 2000)); } catch { return erreur(400, "format", "Requête illisible."); }
  await preparer(db);

  if (c?.action === "retirer") {
    if (!Number.isSafeInteger(c.id) || !(await retirer(db, c.id, email, admin))) return erreur(404, "tele", "Cette télé est introuvable ou déjà déconnectée.");
    return reponse({ ok: true });
  }
  if (c?.action === "installation") {
    const d = await creerCodeInstallation(db, email);
    return d ? reponse({ code: d.code, minutes: DUREE_INSTALLATION_MIN }) : erreur(403, "membre", FERME);
  }
  const code = lireCode(c?.code);
  if (!code) return erreur(404, "code", PERIME);
  if (c.action === "refuser") { await refuser(db, code); return reponse({ ok: true }); }
  if (c.action !== "approuver") return erreur(400, "action", "Action inconnue.");
  const suite = await approuver(db, code, email, texte(c.nom, 60) || "Télé");
  if (suite === "ok") return reponse({ ok: true });
  if (suite === "membre") return erreur(403, "membre", FERME);
  if (suite === "limite") return erreur(409, "limite", `Vous avez déjà ${MAX_PAR_MEMBRE} télés connectées. Déconnectez-en une d’abord.`);
  return erreur(404, "code", PERIME);
}
