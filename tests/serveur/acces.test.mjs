// Vérification des jetons Cloudflare Access (functions/_lib/acces.js) : c'est elle qui décide
// qui est connecté et qui est administrateur, partout dans l'espace famille.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, AUDIENCE, DOMAINE, JWK, jeton, reseau } from "./outils.mjs";

const { identiteAccess, estAdministrateur, administrateur } = await import("../../functions/_lib/acces.js");

const env = { ACCESS_TEAM_DOMAIN: DOMAINE, ACCESS_AUDIENCE: AUDIENCE, RESPONSABLES: ADMIN };
const requete = entetes => new Request("https://espace-famille.pages.dev/", { headers: entetes });
const email = async (entetes, e = env) => (await identiteAccess(requete(entetes), e)).email;

test("jeton valide : adresse reconnue (en minuscules), par l'en-tête comme par le cookie", async () => {
  const j = await jeton("Marie@Essai.fr");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": j }), "marie@essai.fr");
  assert.equal(await email({ Cookie: "autre=1; CF_Authorization=" + j }), "marie@essai.fr");
  const { iat } = await identiteAccess(requete({ "Cf-Access-Jwt-Assertion": j }), env);
  assert.ok(iat > 0, "heure d'authentification transmise");
});

test("jetons refusés : absent, expiré, autre audience, autre émetteur, signature fausse, modifié", async () => {
  assert.equal(await email({}), "");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": await jeton("a@essai.fr", { charge: { exp: Math.floor(Date.now() / 1000) - 10 } }) }), "");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": await jeton("a@essai.fr", { charge: { aud: ["autre-audience"] } }) }), "");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": await jeton("a@essai.fr", { charge: { iss: "https://pirate.cloudflareaccess.com" } }) }), "");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": await jeton("a@essai.fr", { autreCle: true }) }), "");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": await jeton("a@essai.fr", { entete: { alg: "none" } }) }), "");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": await jeton("a@essai.fr", { charge: { nbf: Math.floor(Date.now() / 1000) + 600 } }) }), "");
  // Charge remplacée (adresse de l'administrateur) en gardant la signature d'un autre jeton
  const [entete, , signature] = (await jeton("a@essai.fr")).split(".");
  const fausse = Buffer.from(JSON.stringify({ iss: DOMAINE, aud: [AUDIENCE], sub: "x", email: ADMIN,
    exp: Math.floor(Date.now() / 1000) + 600 })).toString("base64url");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": [entete, fausse, signature].join(".") }), "");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": "n'importe.quoi.ici" }), "");
});

test("configuration absente ou douteuse : personne n'est reconnu", async () => {
  const j = await jeton("a@essai.fr");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": j }, { ...env, ACCESS_AUDIENCE: "" }), "");
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": j }, { ...env, ACCESS_TEAM_DOMAIN: "https://exemple.com" }), "");
});

test("administrateur : seulement l'adresse configurée", async () => {
  assert.equal(estAdministrateur(ADMIN, env), true);
  assert.equal(estAdministrateur("marie@essai.fr", env), false);
  assert.equal(estAdministrateur("", env), false);
  assert.equal(estAdministrateur(ADMIN, {}), false);
  assert.equal(estAdministrateur(ADMIN, { ADMIN_CORRECTIONS_EMAIL: ADMIN }), true);
  assert.equal(await administrateur(requete({ "Cf-Access-Jwt-Assertion": await jeton(ADMIN) }), env), ADMIN);
  assert.equal(await administrateur(requete({ "Cf-Access-Jwt-Assertion": await jeton("marie@essai.fr") }), env), "");
});

test("clés de secours (ACCESS_JWKS) si Cloudflare ne répond pas, et seulement avant leur échéance", async () => {
  const domaine = "https://secours-essai.cloudflareaccess.com";
  reseau.certsEnPanne.add(domaine);
  const j = await jeton("a@essai.fr", { charge: { iss: domaine } });
  const base = { ...env, ACCESS_TEAM_DOMAIN: domaine };
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": j }, base), "", "sans secours : refus");
  const perime = { ...base, ACCESS_JWKS: JSON.stringify({ keys: [JWK], expire: Date.now() - 1000 }) };
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": j }, perime), "", "secours périmé : refus");
  const secours = { ...base, ACCESS_JWKS: JSON.stringify({ keys: [JWK], expire: Date.now() + 3600_000 }) };
  assert.equal(await email({ "Cf-Access-Jwt-Assertion": j }, secours), "a@essai.fr");
});
