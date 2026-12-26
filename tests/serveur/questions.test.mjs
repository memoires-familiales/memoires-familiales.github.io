// Questions à la famille (functions/api/questions/[[chemin]].js) : validation, publication, réponses, ce que voit chacun.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, ORIGINE, appeler, environnement } from "./outils.mjs";

const { onRequest } = await import("../../functions/api/questions/[[chemin]].js");
const env = environnement();
const MARIE = "marie@essai.fr", JEAN = "jean@essai.fr", APERCU = "memoires-apercu=1";
await env.CORRECTIONS.exec("CREATE TABLE membres (email TEXT PRIMARY KEY, prenom TEXT, nom TEXT)");
await env.CORRECTIONS.exec(`INSERT INTO membres VALUES ('${MARIE}', 'Marie', 'Essai')`);
const api = (email, chemin = "", { query = "", ...o } = {}) => appeler(onRequest, {
  url: ORIGINE + "/api/questions" + (chemin ? "/" + chemin : "") + query, params: chemin ? { chemin: chemin.split("/") } : {}, env, email, ...o });
const envoyer = (email, chemin, corps, o = {}) => api(email, chemin, { methode: "POST", corps, entetes: { Origin: ORIGINE }, ...o });
const lire = async email => (await api(email)).json.questions;
const toutes = async () => (await api(ADMIN, "", { query: "?administration=1" })).json.questions;
let id;

test("une question naît « à valider » : la famille ne la voit pas, même par son numéro", async () => {
  const r = await envoyer(ADMIN, "", { texte: "Où est née Rose Ferrer ?", choix: ["Oran", " Alger ", "Oran", ""], sujet: { type: "personne", id: "rose", titre: "Rose" } });
  assert.equal(r.statut, 201);
  id = r.json.id;
  assert.deepEqual(await lire(MARIE), []);
  assert.deepEqual(await lire(ADMIN), []);
  assert.equal((await envoyer(MARIE, id + "/reponse", { choix: "Oran" })).statut, 404);
  const [q] = await toutes();
  assert.deepEqual([q.statut, q.choix, q.libre, q.sujet.id], ["à valider", ["Oran", "Alger"], true, "rose"]);
});

test("créer, modifier, publier, tout lire : administrateur seulement", async () => {
  for (const [email, o] of [[MARIE, {}], [ADMIN, { cookie: APERCU }], [ADMIN, { entetes: { Origin: "https://exemple.com" } }], [ADMIN, { entetes: {} }]]) {
    assert.equal((await envoyer(email, "", { texte: "Non" }, o)).statut, 403);
    assert.equal((await envoyer(email, String(id), { statut: "publiée" }, o)).statut, 403);
  }
  assert.equal((await api(MARIE, "", { query: "?administration=1" })).statut, 403);
  assert.equal((await api(ADMIN, "", { query: "?administration=1", cookie: APERCU })).statut, 403);
  assert.equal((await api(undefined)).statut, 401);
  assert.equal((await envoyer(ADMIN, "", { texte: "  " })).json.erreur, "vide");
  assert.equal((await envoyer(ADMIN, String(id), { statut: "autre" })).json.erreur, "statut");
});

test("modifiée puis publiée ; ensuite ses mots ne changent plus", async () => {
  assert.equal((await envoyer(ADMIN, String(id), { texte: "Où Rose Ferrer est-elle née ?", choix: ["Oran", "Alger"], libre: false })).statut, 200);
  assert.equal((await envoyer(ADMIN, String(id), { statut: "publiée" })).statut, 200);
  const [q] = await lire(MARIE);
  assert.deepEqual([q.texte, q.libre, q.ma_reponse], ["Où Rose Ferrer est-elle née ?", false, null]);
  assert.equal("statut" in q || "reponses" in q, false);
  assert.equal((await envoyer(ADMIN, String(id), { texte: "Autre" })).statut, 409);
});

test("réponses : une par personne, la dernière compte ; chacun ne lit que la sienne", async () => {
  assert.equal((await envoyer(MARIE, id + "/reponse", { choix: "Paris" })).json.erreur, "choix");
  assert.equal((await envoyer(MARIE, id + "/reponse", { texte: "Chez elle" })).json.erreur, "libre");
  assert.equal((await envoyer(MARIE, id + "/reponse", {})).json.erreur, "vide");
  assert.equal((await envoyer(MARIE, id + "/reponse", { choix: "Oran" }, { cookie: APERCU })).statut, 403);
  await envoyer(MARIE, id + "/reponse", { choix: "Oran" });
  await envoyer(MARIE, id + "/reponse", { choix: "Alger" });
  await envoyer(JEAN, id + "/reponse", { inconnu: true });
  assert.equal((await lire(MARIE))[0].ma_reponse.choix, "Alger");
  const deJean = await api(JEAN);
  assert.equal(deJean.json.questions[0].ma_reponse.inconnu, true);
  assert.equal(deJean.texte.includes("Marie") || deJean.texte.includes(MARIE), false);
  assert.deepEqual((await toutes())[0].reponses.map(r => [r.nom, r.choix, r.inconnu]), [["Marie Essai", "Alger", false], [JEAN, "", true]]);
});

test("terminée : elle disparaît pour la famille, les réponses restent pour l'administrateur", async () => {
  await envoyer(ADMIN, String(id), { statut: "close" });
  assert.deepEqual(await lire(MARIE), []);
  assert.equal((await envoyer(MARIE, id + "/reponse", { choix: "Oran" })).statut, 404);
  assert.equal((await toutes())[0].reponses.length, 2);
});
