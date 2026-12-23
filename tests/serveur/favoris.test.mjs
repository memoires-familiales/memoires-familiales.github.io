// Favoris personnels (functions/api/favoris.js) et recherche dans les transcriptions (functions/api/voix/recherche.js).
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, ORIGINE, appeler, environnement } from "./outils.mjs";

const { onRequest: favoris } = await import("../../functions/api/favoris.js");
const { onRequest: rechercher } = await import("../../functions/api/voix/recherche.js");
const env = environnement();
const MARIE = "marie@essai.fr", JEAN = "jean@essai.fr";
await env.CORRECTIONS.exec("CREATE TABLE membres (email TEXT PRIMARY KEY, prenom TEXT, nom TEXT)");
await env.CORRECTIONS.exec(`INSERT INTO membres VALUES ('${MARIE}', 'Marie', 'Essai')`);
const appel = (email, options = {}) => appeler(favoris, { url: ORIGINE + "/api/favoris" + (options.query || ""), env, email, ...options });
const mettre = (email, type, id, favori = true, options = {}) => appel(email, { methode: "POST", corps: { type, id, favori }, ...options });
const siens = async email => (await appel(email)).json.favoris.map(f => f.type + ":" + f.id);

test("favoris : ajoutés une seule fois, retirés, et chacun ne voit que les siens", async () => {
  assert.equal((await mettre(MARIE, "photo", "P1")).statut, 200);
  assert.equal((await mettre(MARIE, "photo", "P1")).statut, 200);
  await mettre(MARIE, "film", "F1");
  await mettre(JEAN, "photo", "P2");
  assert.deepEqual((await siens(MARIE)).sort(), ["film:F1", "photo:P1"]);
  assert.deepEqual(await siens(JEAN), ["photo:P2"]);
  assert.equal((await appel(JEAN)).texte.includes("P1"), false);
  await mettre(MARIE, "film", "F1", false);
  assert.deepEqual(await siens(MARIE), ["photo:P1"]);
  assert.equal((await appel(MARIE)).entetes.get("Cache-Control"), "private, no-store");
});

test("favoris de tous les membres : administrateur seulement, avec le nom de chacun", async () => {
  assert.equal((await appel(MARIE, { query: "?membres=1" })).statut, 403);
  assert.equal((await appel(ADMIN, { query: "?membres=1", cookie: "memoires-apercu=1" })).statut, 403);
  const tous = (await appel(ADMIN, { query: "?membres=1" })).json.favoris;
  assert.deepEqual(tous.map(f => [f.membre, f.id]).sort(), [["Marie Essai", "P1"], [JEAN, "P2"]].sort());
  assert.deepEqual(await siens(ADMIN), []);
});

test("favoris refusés : sans connexion, depuis un autre site, contenu inconnu, en vue « membre »", async () => {
  assert.equal((await appel(undefined)).statut, 401);
  assert.equal((await mettre(undefined, "photo", "P1")).statut, 401);
  assert.equal((await mettre(MARIE, "photo", "P9", true, { entetes: { Origin: "https://exemple.com" } })).statut, 403);
  assert.equal((await mettre(MARIE, "autre", "P9")).statut, 400);
  assert.equal((await mettre(MARIE, "photo", "")).statut, 400);
  assert.equal((await mettre(MARIE, "photo", "P9", "oui")).statut, 400);
  assert.equal((await mettre(ADMIN, "photo", "P9", true, { cookie: "memoires-apercu=1" })).statut, 403);
  assert.equal((await appel(MARIE, { methode: "DELETE" })).statut, 405);
});

test("recherche dans les enregistrements : des identifiants, jamais un mot de la transcription", async () => {
  const fichier = 'window.VOIX_TRANSCRIPTIONS = {"v1":{"transcription":"Mamili : Le bateau de Marseille… l\'Œuvre"},"v2":{"transcription":"Une recette"}};';
  const avec = { ...env, ASSETS: { fetch: async r => new URL(r.url).pathname === "/prive/voix-transcriptions.js" ? new Response(fichier) : new Response("", { status: 404 }) } };
  const chercher = (q, email = MARIE) => appeler(rechercher, { url: ORIGINE + "/api/voix/recherche?q=" + encodeURIComponent(q), env: avec, email });
  assert.deepEqual((await chercher("bateau")).json, { ids: ["v1"] });
  assert.deepEqual((await chercher("BATEAUX")).json, { ids: [] });
  assert.deepEqual((await chercher("oeuvre marseil")).json, { ids: ["v1"] });
  assert.deepEqual((await chercher("le")).json, { ids: [] }, "mots trop courts ignorés");
  assert.equal((await chercher("bateau")).texte, '{"ids":["v1"]}');
  assert.equal((await chercher("bateau", null)).statut, 401);
});
