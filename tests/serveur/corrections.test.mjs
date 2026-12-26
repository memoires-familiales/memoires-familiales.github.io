// Propositions de corrections (functions/api/corrections/[[chemin]].js) : envoi, avis, retrait,
// décisions de l'administrateur, exports, et ce que voit chacun.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADMIN, ORIGINE, appeler, environnement } from "./outils.mjs";
import { estPrivee, place, tableauAttente, TAILLE } from "../../functions/_lib/confidentialite.js";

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
const photo = numero => ({ photo: { numero, id: "uuid-" + numero }, actuel: { date: "1948" }, certitude: "Je crois, à vérifier" });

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
  const liste = await api("", { email: ADMIN, query: "?photo=P0001&moderation=1" });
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
  assert.equal(JSON.stringify(pourJean.json).includes("Marie Essai"), false, "le nom de l'auteur ne sort que dans l'administration");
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
  // chacun retrouve son avis ; qui a donné le sien ne se lit que dans l'administration
  const vuPar = async email => (await api("", { email })).json.corrections.find(x => x.id === idMarie);
  assert.equal((await vuPar(JEAN)).mon_avis, "doute");
  for (const email of [MARIE, ADMIN]) assert.deepEqual([(await vuPar(email)).mon_avis, (await vuPar(email)).avis.liste], ["", undefined]);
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

// ——— Propositions privées (V2) ———

const certaine = (numero, propose, certitude = "J'en suis sûr(e)") => ({ ...photo(numero), certitude, propose });
const lister = async (email, query = "", options = {}) => (await api("", { email, query, ...options })).json.corrections;

test("certitude : seules les réponses « à vérifier » ouvrent une proposition à la famille", () => {
  for (const c of ["J'en suis sûr(e)", "J’en suis sûr(e)", "J'en suis su\u0302r(e)", "certain", "sûr", "autre chose"]) assert.equal(estPrivee(c), true, c);
  for (const c of ["Je crois, à vérifier", "Je ne sais pas trop", "Probable", "À vérifier", "", null]) assert.equal(estPrivee(c), false, String(c));
});

test("proposition certaine : visible de son auteur et de l'administrateur, inexistante pour les autres", async () => {
  const id = (await proposer(MARIE, certaine("P0100", { date: "12 mai 1951" }))).json.id;
  for (const query of ["", "?photo=P0100", "?photo=uuid-P0100", "?miennes=1", "?acceptees=1"]) {
    for (const email of [JEAN, undefined]) {
      const r = await api("", { email, query });
      assert.equal(r.texte.includes("12 mai 1951"), false, query);
      assert.equal(r.json.corrections.some(c => c.id === id), false, query);
    }
  }
  assert.equal((await lister(MARIE, "?photo=P0100"))[0].privee, true);
  assert.equal((await lister(ADMIN, "?photo=P0100"))[0].id, id, "l'administrateur la voit sur le site");
  assert.equal((await lister(ADMIN, "?photo=P0100", { cookie: "memoires-apercu=1" })).length, 0, "pas dans la vue d'un membre");
  // Voter, retirer : même réponse que pour un numéro inconnu
  for (const action of ["avis", "retirer"]) {
    const privee = await api(id + "/" + action, { methode: "POST", email: JEAN, corps: { avis: "confirme" } });
    const inconnue = await api("99999/" + action, { methode: "POST", email: JEAN, corps: { avis: "confirme" } });
    assert.deepEqual([privee.statut, privee.texte], [inconnue.statut, inconnue.texte], action);
  }
  assert.equal((await api(id + "/avis", { methode: "POST", email: MARIE, corps: { avis: "confirme" } })).statut, 409);
});

test("proposition certaine acceptée : l'information paraît, jamais la proposition ni son auteur", async () => {
  const id = (await proposer(MARIE, { ...certaine("P0101", { lieu: "Oran", remarque: "Souvenir de Marie" }), actuel: { lieu: "", personnes: ["X"] } })).json.id;
  assert.equal((await decider(id, { statut: "confirmée", revision: 0 })).statut, 200);
  const r = await api("", { email: JEAN, query: "?acceptees=1" });
  const c = r.json.corrections.find(x => x.id === id);
  assert.deepEqual([c.valeur.lieu, c.statut, c.photo.numero], ["Oran", "confirmée", "P0101"]);
  for (const secret of ["Marie", "Souvenir", "certitude", "auteur", "propose"]) assert.equal(JSON.stringify(c).includes(secret), false, secret);
  assert.equal((await lister(JEAN, "?photo=P0101")).length, 0);
  // Arbre : le texte validé reste à lire sous la fiche, sans son auteur
  const fiche = (await proposer(MARIE, { personne: { id: "p9", nom: "Essai" }, certitude: "J'en suis sûr(e)",
    propose: { champ: "Naissance", remarque: "née à Oran", source: "sa cousine" } })).json.id;
  assert.equal((await lister(JEAN, "?personne=p9")).length, 0);
  await decider(fiche, { statut: "confirmée", revision: 0 });
  const vue = await lister(JEAN, "?personne=p9");
  assert.deepEqual([vue.length, vue[0].validee, vue[0].valeur.remarque, vue[0].auteur], [1, true, "née à Oran", undefined]);
});

test("« Voir comme un membre » : lecture seule, sans droit d'administration", async () => {
  const cookie = "memoires-apercu=1";
  const etat = (await api("etat", { email: ADMIN, cookie })).json;
  assert.deepEqual([etat.responsable, etat.apercu], [false, true]);
  assert.equal((await api("etat", { email: JEAN, cookie })).json.apercu, undefined);
  assert.equal((await api("", { email: ADMIN, cookie, query: "?moderation=1" })).statut, 403);
  assert.equal((await api("", { methode: "POST", email: ADMIN, cookie, corps: certaine("P0102", { date: "1950" }) })).statut, 403);
});

test("informations déjà proposées : le fil ne les redemande pas, sans désigner de proposition privée", async () => {
  await proposer(MARIE, certaine("P0103", { date: "1952" }));
  const pleine = (tableau, id, champ) => { const n = place(id, champ); return !!(parseInt(tableau.slice((n >> 3) * 2, (n >> 3) * 2 + 2), 16) & (1 << (n & 7))); };
  const { attente } = (await api("", { email: JEAN })).json;
  assert.equal(attente.length, TAILLE / 4);
  assert.equal(pleine(attente, "uuid-P0103", "date"), true);
  assert.equal(pleine(attente, "uuid-P0103", "lieu"), false);
  // Avec le secret du serveur : une part de cases remplies au hasard, stable dans le mois
  const bruit = await tableauAttente([], "secret-".repeat(6), "2026-12");
  const remplies = [...bruit].reduce((n, x) => n + (parseInt(x, 16).toString(2).match(/1/g) || []).length, 0);
  assert.ok(remplies > 40 && remplies < 150, String(remplies));
  assert.equal(bruit, await tableauAttente([], "secret-".repeat(6), "2026-12"));
  // Le navigateur calcule la même case
  const code = readFileSync(new URL("../../assets/js/correction-photo.js", import.meta.url), "utf8");
  const f = new Function(code.match(/function place\(id, champ\) \{[\s\S]*?\n  \}/)[0] + "; return place;")();
  for (const [id, champ] of [["uuid-P0103", "date"], ["été", "lieu"], ["VHS001-S001", "personnes"]]) assert.equal(f(id, champ), place(id, champ));
});

test("date approximative déjà affichée : avis de la famille, sans auteur, puis décision de l'administrateur", async () => {
  const cible = { photo: { numero: "P0200", id: "uuid-P0200" }, date: "Noël 1940 ?" };
  const verifier = (email, corps) => api("verifier", { methode: "POST", email, corps });
  const lire = async (email, query = "") => (await api("", { email, query: query || "?photo=P0200" })).json.corrections;
  assert.equal((await verifier(MARIE, { ...cible, avis: "peut-être" })).json.erreur, "avis");
  assert.equal((await verifier(MARIE, { date: "1940", avis: "doute" })).json.erreur, "photo");
  assert.equal((await verifier(MARIE, { photo: cible.photo, avis: "doute" })).json.erreur, "date");
  assert.equal((await lire(JEAN)).length, 0, "un avis refusé ne laisse rien");
  const { id } = (await verifier(MARIE, { ...cible, avis: "doute" })).json;
  assert.equal((await verifier(JEAN, { ...cible, avis: "confirme" })).json.id, id);
  assert.equal((await verifier(MARIE, { ...cible, avis: "confirme" })).json.id, id);
  const [vue] = await lire(JEAN);
  assert.deepEqual([vue.verification, vue.mon_avis, vue.avis, vue.mien, vue.auteur.nom], ["date", "confirme", { confirme: 2, doute: 0 }, false, ""]);
  const [admin] = await lire(ADMIN, "?photo=P0200&moderation=1");
  assert.deepEqual(admin.avis.liste.map(a => a.nom).sort(), ["Marie Essai", JEAN].sort());
  assert.equal((await decider(id, { statut: "confirmée", revision: 0 })).statut, 200);
  assert.equal((await verifier(JEAN, { ...cible, avis: "doute" })).json.erreur, "decidee");
  const validee = (await api("", { email: JEAN, query: "?acceptees=1" })).json.corrections.find(c => c.id === id);
  assert.deepEqual([validee.verification, validee.valeur.date], ["date", "Noël 1940 ?"]);
  // Appliquée à la photo : même date, sans la mention « approximative » ; si la date a changé, rien ne bouge
  const fenetre = {};
  new Function("window", readFileSync(new URL("../../assets/js/corrections-validees.js", import.meta.url), "utf8"))(fenetre);
  const photos = [{ id: "uuid-P0200", numero: "P0200", date: { libelle: "Noël 1940 ?", annee: 1940, approximative: true } }];
  fenetre.CorrectionsValidees.appliquer(photos, [validee], "photo");
  assert.deepEqual(photos[0].date, { libelle: "Noël 1940 ?", annee: 1940, approximative: false });
  const autre = [{ id: "uuid-P0200", numero: "P0200", date: { libelle: "1941", annee: 1941, approximative: true } }];
  fenetre.CorrectionsValidees.appliquer(autre, [validee], "photo");
  assert.equal(autre[0].date.approximative, true);
});
