// Propositions de corrections (functions/api/corrections/[[chemin]].js) : envoi, avis, retrait,
// décisions de l'administrateur, exports, et ce que voit chacun.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, ORIGINE, appeler, environnement } from "./outils.mjs";

const { onRequest } = await import("../../functions/api/corrections/[[chemin]].js");

const env = environnement();
const MARIE = "marie@essai.fr", JEAN = "jean@essai.fr";
// Table des membres réduite à ce que lit l'API des corrections (le nom affiché d'un membre)
await env.CORRECTIONS.exec("CREATE TABLE membres (email TEXT PRIMARY KEY, prenom TEXT, nom TEXT)");
await env.CORRECTIONS.exec(`INSERT INTO membres VALUES ('${MARIE}', 'Marie', 'Essai')`);

function api(chemin = "", options = {}) {
  const { query = "", ...reste } = options;
  return appeler(onRequest, {
    url: ORIGINE + "/api/corrections" + (chemin ? "/" + chemin : "") + query,
    params: chemin ? { chemin: chemin.split("/") } : {},
    env, ...reste
  });
}
const proposer = (email, corps, entetes) => api("", { methode: "POST", email, corps, entetes });
const decider = (id, corps, email = ADMIN, entetes = { Origin: ORIGINE }) =>
  api(id + "/statut", { methode: "POST", email, corps, entetes });
const photo = numero => ({ photo: { numero, id: "uuid-" + numero }, actuel: { date: "1948" }, certitude: "sûr" });

let idMarie;

test("état : rôle, adresse et nom de membre de la personne connectée", async () => {
  const marie = await api("etat", { email: MARIE });
  assert.equal(marie.statut, 200);
  assert.deepEqual([marie.json.base, marie.json.responsable, marie.json.nom], [true, false, "Marie Essai"]);
  assert.equal((await api("etat", { email: ADMIN })).json.responsable, true);
  const anonyme = await api("etat");
  assert.deepEqual([anonyme.json.email, anonyme.json.responsable], ["", false]);
});

test("proposition sur une photo : enregistrée, signée du nom de membre quel que soit le nom envoyé", async () => {
  const r = await proposer(MARIE, { ...photo("P0001"), auteur: { nom: "Quelqu'un d'autre" }, propose: { date: "été 1949", remarque: "Au dos" } });
  assert.equal(r.statut, 201);
  idMarie = r.json.id;
  const liste = await api("", { email: JEAN, query: "?photo=P0001" });
  assert.equal(liste.json.corrections.length, 1);
  assert.equal(liste.json.corrections[0].auteur.nom, "Marie Essai");
});

test("propositions refusées : vide, sans photo, sans nom ni connexion, mauvais format, trop longue", async () => {
  assert.equal((await proposer(MARIE, { ...photo("P0002"), propose: {} })).json.erreur, "vide");
  assert.equal((await proposer(MARIE, { propose: { date: "1950" } })).json.erreur, "photo");
  assert.equal((await proposer(undefined, { ...photo("P0002"), propose: { date: "1950" } })).json.erreur, "nom");
  assert.equal((await proposer(MARIE, "date=1950", { "Content-Type": "text/plain" })).statut, 415);
  assert.equal((await proposer(MARIE, { ...photo("P0002"), propose: { remarque: "x".repeat(25000) } })).statut, 413);
});

test("envoi depuis un autre site refusé", async () => {
  const r = await proposer(MARIE, { ...photo("P0003"), propose: { date: "1950" } }, { Origin: "https://exemple.com" });
  assert.equal(r.statut, 403);
});

test("adresse de l'auteur : visible du seul administrateur", async () => {
  const pourJean = await api("", { email: JEAN, query: "?photo=P0001" });
  assert.equal(pourJean.json.corrections[0].auteur.email, "connecté(e)");
  const pourAdmin = await api("", { email: ADMIN, query: "?moderation=1" });
  assert.equal(pourAdmin.json.corrections.find(c => c.id === idMarie).auteur.email, MARIE);
});

test("liste de modération et exports réservés à l'administrateur", async () => {
  for (const query of ["?format=csv", "?format=json", "?moderation=1", "?format=csv&lot=1"]) {
    assert.equal((await api("", { email: JEAN, query })).statut, 403, query);
  }
  const csv = await api("", { email: ADMIN, query: "?format=csv" });
  assert.equal(csv.statut, 200);
  assert.match(csv.entetes.get("Content-Type"), /text\/csv/);
  assert.match(csv.texte, /^﻿?id;cree_le;photo/);
});

test("avis des proches : une voix par personne, la dernière compte", async () => {
  await api(idMarie + "/avis", { methode: "POST", email: JEAN, corps: { avis: "confirme" } });
  await api(idMarie + "/avis", { methode: "POST", email: JEAN, corps: { avis: "confirme" } });
  let c = (await api("", { email: JEAN, query: "?photo=P0001" })).json.corrections[0];
  assert.deepEqual([c.avis.confirme, c.avis.doute], [1, 0]);
  await api(idMarie + "/avis", { methode: "POST", email: JEAN, corps: { avis: "doute" } });
  c = (await api("", { email: JEAN, query: "?photo=P0001" })).json.corrections[0];
  assert.deepEqual([c.avis.confirme, c.avis.doute], [0, 1]);
  assert.equal((await api(idMarie + "/avis", { methode: "POST", email: JEAN, corps: { avis: "peut-être" } })).statut, 400);
});

test("décision : réservée à l'administrateur, depuis l'administration, sur la bonne révision", async () => {
  assert.equal((await decider(idMarie, { statut: "confirmée", revision: 0 }, JEAN)).statut, 403);
  assert.equal((await decider(idMarie, { statut: "confirmée", revision: 0 }, ADMIN, {})).statut, 403, "sans origine");
  assert.equal((await decider(idMarie, { statut: "inventé", revision: 0 })).statut, 400);
  const ok = await decider(idMarie, { statut: "confirmée", revision: 0, retenue: { date: "juillet 1949" }, note: "Vu avec Marie-Jo" });
  assert.equal(ok.statut, 200);
  assert.equal(ok.json.revision, 1);
  assert.equal((await decider(idMarie, { statut: "rejetée", revision: 0 })).statut, 409, "révision dépassée");
});

test("corrections acceptées : valeur retenue par la modération, note jamais montrée à la famille", async () => {
  const acceptees = (await api("", { email: JEAN, query: "?acceptees=1" })).json.corrections;
  const c = acceptees.find(x => x.id === idMarie);
  assert.equal(c.statut, "confirmée");
  assert.equal(c.valeur.date, "juillet 1949");
  assert.equal(c.note, undefined);
  assert.equal(JSON.stringify(acceptees).includes("Vu avec Marie-Jo"), false);
  const lot = await api("", { email: ADMIN, query: "?format=json&lot=1" });
  assert.equal(lot.json.corrections.find(x => x.id === idMarie).propose.date, "juillet 1949");
});

test("retrait : par son auteur seulement, tant que rien n'est décidé ; ensuite invisible pour la famille", async () => {
  const id = (await proposer(MARIE, { ...photo("P0004"), propose: { lieu: "Oran" } })).json.id;
  assert.equal((await api(id + "/retirer", { methode: "POST", email: JEAN, corps: {} })).statut, 403);
  assert.equal((await api(id + "/retirer", { methode: "POST", corps: {} })).statut, 401);
  assert.equal((await api(id + "/retirer", { methode: "POST", email: MARIE, corps: {} })).statut, 200);
  assert.equal((await api("", { email: MARIE, query: "?photo=P0004" })).json.corrections.length, 0);
  assert.equal((await api(id + "/avis", { methode: "POST", email: JEAN, corps: { avis: "confirme" } })).statut, 404);
  const admin = (await api("", { email: ADMIN, query: "?moderation=1" })).json.corrections.find(c => c.id === id);
  assert.equal(admin.statut, "retirée");
  assert.equal((await decider(id, { statut: "confirmée", revision: admin.revision })).statut, 409, "pas de décision sur une proposition retirée");
  // Une proposition déjà tranchée ne peut plus être retirée
  assert.equal((await api(idMarie + "/retirer", { methode: "POST", email: MARIE, corps: {} })).statut, 409);
});

test("« Mes propositions » : seulement les siennes, avec la date de décision", async () => {
  await proposer(JEAN, { ...photo("P0005"), propose: { evenement: "Communion" } });
  const miennes = (await api("", { email: MARIE, query: "?miennes=1" })).json.corrections;
  assert.ok(miennes.length >= 1);
  assert.ok(miennes.every(c => c.mien));
  assert.ok(miennes.find(c => c.id === idMarie).statut_le);
});

test("films et fiches de l'arbre : contrôle des cibles", async () => {
  assert.equal((await proposer(MARIE, { film: { id: "" }, propose: { lieu: "Toulouse" } })).json.erreur, "film");
  const film = await proposer(MARIE, { film: { id: "VHS001-S001", titre: "À table" }, actuel: { lieu: "" }, propose: { lieu: "Fonsorbes" } });
  assert.equal(film.statut, 201);
  const liste = (await api("", { email: JEAN, query: "?film=VHS001-S001" })).json.corrections;
  assert.equal(liste.length, 1);
  assert.equal(liste[0].film.titre, "À table");
  assert.equal((await proposer(MARIE, { personne: { id: "p1", nom: "Rosalie" }, propose: { remarque: "née à Oran" } })).json.erreur, "personne");
  const fiche = await proposer(MARIE, { personne: { id: "p1", nom: "Rosalie" }, propose: { champ: "Naissance", remarque: "née à Oran" } });
  assert.equal(fiche.statut, 201);
  assert.equal((await api("", { email: JEAN, query: "?personne=p1" })).json.corrections.length, 1);
});
