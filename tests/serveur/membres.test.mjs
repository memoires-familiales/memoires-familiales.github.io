// Demandes d'accès (functions/api/inscription.js), gestion des membres (functions/api/membres/),
// fichier réservé à l'administrateur (functions/_middleware.js) et pages d'administration.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, ORIGINE, appeler, environnement, reseau } from "./outils.mjs";

const inscription = (await import("../../functions/api/inscription.js")).onRequest;
const membres = (await import("../../functions/api/membres/[[chemin]].js")).onRequest;
const filtre = (await import("../../functions/_middleware.js")).onRequest;
const pageCorrections = (await import("../../functions/administration/index.js")).onRequest;
const pageMembres = (await import("../../functions/administration/membres.js")).onRequest;

const env = environnement();
const db = env.CORRECTIONS;
const PUBLIC = "https://memoires-familiales.github.io";
const MARIE = "marie@essai.fr";

const demande = (corps, ip = "198.51.100.1", origine = PUBLIC) => appeler(inscription, {
  url: ORIGINE + "/api/inscription", methode: "POST", env,
  corps: { prenom: "Lucie", nom: "Essai", email: "lucie@essai.fr", lien: "Champ d'un ancien formulaire",
    message: "", engagement: true, duree: 8000, site_web: "", ...corps },
  entetes: { Origin: origine, "CF-Connecting-IP": ip }
});
const api = (chemin, options = {}) => appeler(membres, {
  url: ORIGINE + "/api/membres" + (chemin ? "/" + chemin : "") + (options.query || ""),
  params: chemin ? { chemin: chemin.split("/") } : {}, env, ...options
});
const action = (corps, email = ADMIN, autreEnv) => appeler(membres, {
  url: ORIGINE + "/api/membres/action", params: { chemin: ["action"] }, methode: "POST", email,
  corps, entetes: { Origin: ORIGINE }, env: autreEnv || env
});
const nombre = async (sql, ...v) => (await db.prepare(sql).bind(...v).first()).n;

// ——— Demandes d'accès depuis le site public ———

test("demande d'accès : état public du formulaire et en-têtes CORS pour le seul site public", async () => {
  const r = await appeler(inscription, { url: ORIGINE + "/api/inscription", env, entetes: { Origin: PUBLIC } });
  assert.deepEqual(r.json, { ouvert: true, base: true, turnstile: false });
  assert.equal(r.entetes.get("Access-Control-Allow-Origin"), PUBLIC);
  const autre = await appeler(inscription, { url: ORIGINE + "/api/inscription", env, entetes: { Origin: "https://exemple.com" } });
  assert.equal(autre.entetes.get("Access-Control-Allow-Origin"), null);
});

test("demande d'accès : enregistrée une seule fois, jamais depuis un autre site", async () => {
  assert.equal((await demande({}, "198.51.100.1", "https://exemple.com")).statut, 403);
  assert.equal((await demande({})).statut, 200);
  assert.equal((await demande({})).statut, 200);
  assert.equal(await nombre("SELECT COUNT(*) AS n FROM demandes_acces WHERE email = ?1", "lucie@essai.fr"), 1);
  assert.equal(await nombre("SELECT COUNT(*) AS n FROM demandes_acces WHERE statut = 'en attente'"), 1);
});

test("demande d'accès : robots ignorés sans le leur dire, champs obligatoires contrôlés", async () => {
  assert.equal((await demande({ email: "robot1@essai.fr", site_web: "http://spam" }, "198.51.100.2")).statut, 200);
  assert.equal((await demande({ email: "robot2@essai.fr", duree: 500 }, "198.51.100.2")).statut, 200);
  assert.equal(await nombre("SELECT COUNT(*) AS n FROM demandes_acces WHERE email LIKE 'robot%'"), 0);
  assert.equal((await demande({ email: "x@essai.fr", engagement: false }, "198.51.100.2")).json.erreur, "engagement");
  assert.equal((await demande({ email: "pas-une-adresse" }, "198.51.100.2")).json.erreur, "email");
});

test("demande d'accès : le lien avec la famille n'est plus demandé ni conservé (V2)", async () => {
  assert.equal(await nombre("SELECT COUNT(*) AS n FROM demandes_acces WHERE lien <> ''"), 0, "ancien formulaire : réponse ignorée");
  assert.equal((await demande({ email: "sanslien@essai.fr", lien: undefined }, "198.51.100.7")).statut, 200);
  assert.equal(await nombre("SELECT COUNT(*) AS n FROM demandes_acces WHERE email = 'sanslien@essai.fr'"), 1);
  await env.CORRECTIONS.prepare("DELETE FROM demandes_acces WHERE email = 'sanslien@essai.fr'").run();
});

test("demande d'accès : trois par heure au plus depuis une même connexion", async () => {
  for (const n of [1, 2, 3]) assert.equal((await demande({ email: `serie${n}@essai.fr` }, "203.0.113.9")).statut, 200);
  assert.equal((await demande({ email: "serie4@essai.fr" }, "203.0.113.9")).statut, 429);
});

// ——— Gestion des membres ———

test("gestion des membres : réservée à l'administrateur", async () => {
  assert.equal((await api("", { email: MARIE })).statut, 403);
  assert.equal((await api("")).statut, 403);
  assert.equal((await api("export", { email: MARIE, query: "?format=csv" })).statut, 403);
  assert.equal((await action({ action: "ajouter", email: "pirate@essai.fr" }, MARIE)).statut, 403);
});

test("visites : connexion obligatoire, membre repéré à sa première visite, pages regroupées", async () => {
  assert.equal((await api("visite", { methode: "POST" })).statut, 401);
  assert.equal((await api("visite", { methode: "POST", email: MARIE })).statut, 204);
  assert.equal((await api("visite", { methode: "POST", email: MARIE })).statut, 204);
  const m = await db.prepare("SELECT * FROM membres WHERE email = ?1").bind(MARIE).first();
  assert.equal(m.statut, "autorisé");
  assert.match(m.origine, /repéré/);
  assert.equal(m.nb_visites, 1);
  assert.equal(await nombre("SELECT COUNT(*) AS n FROM evenements_membres WHERE email = ?1 AND type = 'visite'", MARIE), 1);
});

test("tableau de bord : compteurs, sauvegarde de la base, purge de l'historique au-delà d'un an", async () => {
  await db.prepare("INSERT INTO evenements_membres (email, type, debut, fin) VALUES (?1, 'visite', ?2, ?2)")
    .bind(MARIE, new Date(Date.now() - 400 * 86400_000).toISOString()).run();
  let t = await api("", { email: ADMIN });
  assert.equal(t.statut, 200);
  assert.ok(t.json.indicateurs.en_attente >= 1);
  assert.equal(t.json.sauvegarde, null);
  assert.equal(t.json.sauvegarde_alerte_jours, 9);
  assert.equal(await nombre("SELECT COUNT(*) AS n FROM evenements_membres WHERE fin < ?1",
    new Date(Date.now() - 365 * 86400_000).toISOString()), 0, "événements de plus de 365 jours purgés");
  // Ligne écrite chaque semaine par l'automatisation du dépôt sauvegardes-famille
  await db.exec(`CREATE TABLE sauvegardes (le TEXT PRIMARY KEY, fichier TEXT NOT NULL, octets INTEGER NOT NULL,
    lignes INTEGER NOT NULL, tables TEXT NOT NULL, baisses TEXT);
    INSERT INTO sauvegardes VALUES ('2026-12-01T03:17:00Z', 'sauvegardes/2026/a.sql', 1000, 5, '{}', '{}'),
      ('2026-12-08T03:17:00Z', 'sauvegardes/2026/b.sql', 2000, 6, '{}', '{}');`);
  t = await api("", { email: ADMIN });
  assert.equal(t.json.sauvegarde.le, "2026-12-08T03:17:00Z");
  assert.equal(t.json.sauvegarde.octets, 2000);
});

test("décisions sans synchronisation Cloudflare : accepter, refuser, suspendre, réactiver, ajouter", async () => {
  const lucie = await db.prepare("SELECT id FROM demandes_acces WHERE email = 'lucie@essai.fr'").first();
  const r = await action({ action: "accepter", demande: lucie.id });
  assert.equal(r.statut, 200);
  assert.equal(r.json.synchro.manuelle, true);
  assert.equal((await db.prepare("SELECT statut FROM membres WHERE email = 'lucie@essai.fr'").first()).statut, "autorisé");
  assert.equal((await action({ action: "accepter", demande: lucie.id })).statut, 409);

  const autre = await db.prepare("SELECT id FROM demandes_acces WHERE email = 'serie1@essai.fr'").first();
  assert.equal((await action({ action: "refuser", demande: autre.id, motif: "Inconnu" })).statut, 200);
  assert.equal((await db.prepare("SELECT statut FROM demandes_acces WHERE id = ?1").bind(autre.id).first()).statut, "refusée");

  assert.equal((await action({ action: "suspendre", email: "lucie@essai.fr" })).statut, 200);
  assert.equal((await db.prepare("SELECT statut FROM membres WHERE email = 'lucie@essai.fr'").first()).statut, "suspendu");
  assert.equal((await action({ action: "reactiver", email: "lucie@essai.fr" })).statut, 200);
  assert.equal((await action({ action: "suspendre", email: ADMIN })).statut, 404, "l'administrateur n'est pas un membre de la table");
  await action({ action: "ajouter", email: ADMIN });
  assert.equal((await action({ action: "suspendre", email: ADMIN })).statut, 400, "le compte administrateur ne se suspend pas");
  assert.equal((await action({ action: "ajouter", email: "lucie@essai.fr" })).statut, 409);
  assert.equal((await action({ action: "inventée", email: "lucie@essai.fr" })).statut, 400);
  assert.ok(await nombre("SELECT COUNT(*) AS n FROM journal_membres WHERE email = 'lucie@essai.fr'") >= 4, "décisions journalisées");
});

test("décision envoyée depuis un autre site : refusée", async () => {
  const r = await appeler(membres, { url: ORIGINE + "/api/membres/action", params: { chemin: ["action"] }, methode: "POST",
    email: ADMIN, corps: { action: "ajouter", email: "z@essai.fr" }, entetes: { Origin: "https://exemple.com" }, env });
  assert.equal(r.statut, 403);
});

test("export des membres (CSV) pour l'administrateur", async () => {
  const r = await api("export", { email: ADMIN, query: "?format=csv" });
  assert.equal(r.statut, 200);
  assert.match(r.entetes.get("Content-Type"), /text\/csv/);
  assert.match(r.texte, /email;prenom;nom/);
  assert.match(r.texte, /lucie@essai\.fr/);
});

test("synchronisation Cloudflare : ouvre ou ferme la seule adresse concernée, sans jamais vider la règle", async () => {
  const politique = { id: "pol", name: "Famille", include: [{ email: { email: "marie@essai.fr" } }, { ip: { ip: "192.0.2.0/24" } }] };
  const ecrites = [];
  reseau.cloudflare = async (url, options) => {
    if (url.includes("/access/policies/") && (options.method || "GET") === "GET") return { json: { success: true, result: politique } };
    if (url.includes("/access/policies/") && options.method === "PUT") {
      const corps = JSON.parse(options.body);
      ecrites.push(corps);
      politique.include = corps.include;
      return { json: { success: true, result: politique } };
    }
    if (url.includes("/access/organizations/revoke_user")) return { json: { success: true, result: true } };
    if (url.includes("/access/users")) return { json: { success: true, result: [] } };
    return { statut: 404, json: { success: false, errors: [{ message: "inconnu" }] } };
  };
  const envCF = { ...env, CF_API_TOKEN: "jeton-essai", CF_ACCOUNT_ID: "compte", CF_ACCESS_POLICY_ID: "pol" };

  const ajout = await action({ action: "ajouter", email: "paul@essai.fr" }, ADMIN, envCF);
  assert.equal(ajout.json.synchro.faite, true);
  assert.deepEqual(ecrites.at(-1).include.map(r => r.email?.email || r.ip?.ip), ["marie@essai.fr", "192.0.2.0/24", "paul@essai.fr"]);
  assert.equal(ecrites.at(-1).id, undefined, "champs en lecture seule retirés");

  const retrait = await action({ action: "revoquer", email: "paul@essai.fr" }, ADMIN, envCF);
  assert.equal(retrait.json.synchro.faite, true);
  assert.deepEqual(ecrites.at(-1).include.map(r => r.email?.email || r.ip?.ip), ["marie@essai.fr", "192.0.2.0/24"]);
  assert.ok(reseau.appels.some(a => a.url.endsWith("/revoke_user") && a.corps.includes("paul@essai.fr")), "sessions fermées");

  // Une règle qui ne contiendrait plus rien n'est jamais écrite
  politique.include = [{ email: { email: "lucie@essai.fr" } }];
  const avant = ecrites.length;
  const vide = await action({ action: "revoquer", email: "lucie@essai.fr" }, ADMIN, envCF);
  assert.equal(vide.json.synchro.faite, false);
  assert.equal(ecrites.length, avant);
  assert.equal((await db.prepare("SELECT synchro FROM membres WHERE email = 'lucie@essai.fr'").first()).synchro, "erreur");
  reseau.cloudflare = null;
});

// ——— Fichier réservé et pages d'administration ———

for (const fichier of ["voix-provenance.js", "voix-transcriptions.js"]) test(fichier + " : réservé à l'administrateur, jamais mis en cache ; le reste passe", async () => {
  const url = ORIGINE + "/prive/" + fichier;
  const apercu = await appeler(filtre, { url, env, email: ADMIN, cookie: "memoires-apercu=1" });
  assert.deepEqual([apercu.statut, apercu.suivant], [403, false], "« Voir comme un membre »");
  const admin = await appeler(filtre, { url, env, email: ADMIN });
  assert.equal(admin.statut, 200);
  assert.equal(admin.suivant, true);
  assert.equal(admin.entetes.get("Cache-Control"), "private, no-store");
  for (const email of [MARIE, undefined]) {
    const r = await appeler(filtre, { url, env, email });
    assert.equal(r.statut, 403);
    assert.equal(r.suivant, false, "le fichier n'est pas lu");
  }
  const autre = await appeler(filtre, { url: ORIGINE + "/prive/photos.js", env });
  assert.equal(autre.suivant, true);
});

test("pages d'administration : réservées à l'administrateur, lecture seule", async () => {
  for (const [page, titre] of [[pageCorrections, "Administration des corrections"], [pageMembres, "Gestion des membres"]]) {
    const admin = await appeler(page, { url: ORIGINE + "/administration/", env, email: ADMIN });
    assert.equal(admin.statut, 200);
    assert.ok(admin.texte.includes(titre));
    assert.equal(admin.entetes.get("Cache-Control"), "private, no-store");
    // thème clair ou sombre comme le reste du site, et « Voir comme un membre »
    assert.match(admin.texte, /<script src="\/assets\/js\/theme\.js">/);
    assert.match(admin.texte, /data-voir-comme-membre>Voir comme un membre</);
    const membre = await appeler(page, { url: ORIGINE + "/administration/", env, email: MARIE });
    assert.equal(membre.statut, 403);
    assert.ok(!membre.texte.includes(titre));
    assert.equal((await appeler(page, { url: ORIGINE + "/administration/", env, email: ADMIN, methode: "POST", corps: {} })).statut, 405);
  }
});
