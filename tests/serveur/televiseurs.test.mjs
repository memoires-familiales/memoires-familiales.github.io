// Application télé : connexion par code (QR), contenus servis en lecture seule, déconnexion par télé et par membre.
// Base, fichiers du site et R2 simulés : aucune donnée de la famille, aucun appel réel à Cloudflare.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, ORIGINE, appeler, environnement } from "./outils.mjs";
import { r2 } from "./films.test.mjs";

const accueil = (await import("../../functions/tele/accueil.js")).onRequest;
const apiTele = (await import("../../functions/tele/api/[[chemin]].js")).onRequest;
const contenus = (await import("../../functions/tele/prive/[[chemin]].js")).onRequest;
const application = (await import("../../functions/tele/app/[[chemin]].js")).onRequest;
const apiMembre = (await import("../../functions/api/televiseurs.js")).onRequest;
const membres = (await import("../../functions/api/membres/[[chemin]].js")).onRequest;
const corrections = (await import("../../functions/api/corrections/[[chemin]].js")).onRequest;

const MARIE = "marie@essai.fr", PAUL = "paul@essai.fr";
const FICHIERS = {
  "/prive/photos.js": "window.PHOTOTHEQUE={}", "/prive/voix.js": "window.VOIX={}", "/prive/voix-transcriptions.js": "SECRET", "/prive/voix-provenance.js": "SECRET",
  "/prive/arbre.js": "SECRET", "/prive/images/web/a-1.jpg": "image", "/prive/audio/Chapitre_1.mp3": "0123456789", "/assets/tele/tv.js": "code", "/assets/js/recit.js": "code"
};
const ASSETS = { async fetch(q) {
  const f = FICHIERS[new URL(q.url).pathname];
  if (f === undefined) return new Response("404", { status: 404 });
  if (q.headers.get("If-None-Match") === '"e"') return new Response(null, { status: 304, headers: { ETag: '"e"' } });
  return new Response(f, { headers: { ETag: '"e"', "Content-Type": "text/plain" } });
} };
const FILMS = r2();
FILMS.deposer("VHS001-S001.mp4", "abcdefghij");
const commun = environnement({ ASSETS, FILMS });
// Une seule base, vidée à chaque essai : les fonctions ne créent leurs tables qu'une fois par démarrage.
function neuf() {
  const b = commun.CORRECTIONS.sqlite;
  b.exec("PRAGMA foreign_keys = OFF");
  for (const { name } of b.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) b.exec("DELETE FROM " + name);
  return commun;
}

const tele = (env, fonction, chemin, options = {}) => {
  const url = ORIGINE + "/tele/" + chemin;
  return appeler(fonction, { url, env, params: { chemin: chemin.split("/").slice(1) }, ...options });
};
const demander = (env, options = {}) => tele(env, apiTele, "api/code", { methode: "POST", corps: { modele: "Essai TV" }, entetes: { Origin: ORIGINE, ...options.entetes }, ...options });
const cookieDe = r => r.entetes.get("Set-Cookie").split(";")[0];
const membre = (env, email, corps, options = {}) => appeler(apiMembre, { url: ORIGINE + "/api/televiseurs", methode: "POST", env, email, corps, entetes: { Origin: ORIGINE }, ...options });
const liste = (env, email, query = "") => appeler(apiMembre, { url: ORIGINE + "/api/televiseurs" + query, env, email });
async function connecter(env, email = MARIE, nom = "Salon") {
  const d = await demander(env), cookie = cookieDe(d);
  assert.equal((await membre(env, email, { action: "approuver", code: d.json.code, nom })).statut, 200);
  return cookie;
}
const photo = (env, cookie) => tele(env, contenus, "prive/images/web/a-1.jpg", { cookie });
// La mémoire d'une minute (une lecture de la base évitée par photo) est vidée par une lecture fraîche.
const etat = (env, cookie) => tele(env, apiTele, "api/etat", { cookie });

test("télé inconnue : la page de connexion, aucune donnée, aucun fichier", async () => {
  const env = neuf();
  const p = await tele(env, accueil, "accueil");
  assert.equal(p.statut, 200);
  assert.match(p.texte, /app\/connexion\.js/);
  assert.doesNotMatch(p.texte, /prive\//);
  assert.match(p.entetes.get("Content-Security-Policy"), /default-src 'none'/);
  assert.equal(p.entetes.get("Clear-Site-Data"), null);
  for (const c of ["photos.js", "images/web/a-1.jpg", "audio/Chapitre_1.mp3", "videos/VHS001-S001.mp4"]) {
    assert.equal((await tele(env, contenus, "prive/" + c)).statut, 401, c);
    assert.equal((await tele(env, contenus, "prive/" + c, { cookie: "__Secure-tele=" + "A".repeat(43) })).statut, 401, c);
  }
  assert.equal((await tele(env, apiTele, "api/etat")).statut, 401);
  assert.equal((await tele(env, apiTele, "api/corrections")).statut, 401);
});

test("connexion : code approuvé par un membre, puis contenus lisibles", async () => {
  const env = neuf(), d = await demander(env);
  assert.equal(d.statut, 201);
  assert.match(d.json.code, /^[B-Z]{4}-[B-Z]{4}$/);
  assert.match(d.entetes.get("Set-Cookie"), /^__Secure-tele=[\w-]{43}; Path=\/tele; Max-Age=\d+; HttpOnly; Secure; SameSite=Lax$/);
  assert.ok(!d.texte.includes(cookieDe(d).split("=")[1]), "la clé ne doit pas être dans la réponse lisible par la page");
  const cookie = cookieDe(d), cle = cookie.split("=")[1];
  assert.equal((await tele(env, apiTele, "api/attente", { cookie })).json.etat, "attente");
  assert.equal((await photo(env, cookie)).statut, 401, "avant l'approbation, rien");

  const vu = await liste(env, MARIE, "?code=" + d.json.code.toLowerCase());
  assert.deepEqual([vu.json.code, vu.json.modele], [d.json.code, "Essai TV"]);
  assert.equal((await membre(env, MARIE, { action: "approuver", code: d.json.code, nom: "Salon de Mamie" })).statut, 200);
  assert.equal((await tele(env, apiTele, "api/attente", { cookie })).json.etat, "connectee");
  const p = await tele(env, accueil, "accueil", { cookie });
  assert.match(p.texte, /prive\/photos\.js/);
  assert.ok(p.entetes.get("Set-Cookie").startsWith(cookie), "la connexion est prolongée à chaque ouverture");
  assert.equal((await photo(env, cookie)).texte, "image");
  assert.equal((await etat(env, cookie)).json.nom, "Salon de Mamie");

  // La base ne contient que l'empreinte de la clé
  assert.ok(!JSON.stringify(env.CORRECTIONS.sqlite.prepare("SELECT * FROM televiseurs").all()).includes(cle));
  const m = env.CORRECTIONS.sqlite.prepare("SELECT statut FROM membres WHERE email = ?").get(MARIE);
  assert.equal(m.statut, "autorisé");
});

test("code : usage unique, périmé, refusé, inconnu", async () => {
  const env = neuf(), d = await demander(env);
  const approuver = code => membre(env, MARIE, { action: "approuver", code });
  assert.equal((await approuver(d.json.code)).statut, 200);
  assert.equal((await approuver(d.json.code)).statut, 404, "déjà utilisé");
  assert.equal((await approuver("BCDF-GHJK")).statut, 404);
  assert.equal((await approuver("' OR 1=1")).statut, 404);

  const vieux = await demander(env);
  env.CORRECTIONS.sqlite.prepare("UPDATE codes_televiseurs SET expire_le = '2020-01-01T00:00:00.000Z'").run();
  assert.equal((await approuver(vieux.json.code)).statut, 404, "périmé");
  assert.equal((await tele(env, apiTele, "api/attente", { cookie: cookieDe(vieux) })).json.etat, "expire");

  const non = await demander(env);
  assert.equal((await membre(env, MARIE, { action: "refuser", code: non.json.code })).statut, 200);
  assert.equal((await approuver(non.json.code)).statut, 404);
  assert.equal((await photo(env, cookieDe(non))).statut, 401);
});

test("demandes de code : limitées, depuis la page seulement", async () => {
  const env = neuf(), ip = n => ({ entetes: { Origin: ORIGINE, "CF-Connecting-IP": "198.51.100." + n } });
  for (let i = 0; i < 10; i++) assert.equal((await demander(env, ip(1))).statut, 201);
  assert.equal((await demander(env, ip(1))).statut, 429);
  assert.equal((await demander(env, ip(2))).statut, 201);
  assert.equal((await demander(env, { entetes: { Origin: "https://ailleurs.example" } })).statut, 403);
  assert.equal((await tele(env, apiTele, "api/code", { methode: "POST", corps: {} })).statut, 403, "sans Origin");
  const base = JSON.stringify(env.CORRECTIONS.sqlite.prepare("SELECT * FROM codes_televiseurs").all());
  assert.ok(!base.includes("198.51.100"), "aucune adresse IP enregistrée");
});

test("approbation : compte connecté, depuis le site, hors « Voir comme un membre »", async () => {
  const env = neuf(), { code } = (await demander(env)).json, corps = { action: "approuver", code };
  assert.equal((await membre(env, undefined, corps)).statut, 401);
  assert.equal((await liste(env, undefined)).statut, 401);
  assert.equal((await membre(env, MARIE, corps, { entetes: { Origin: "https://ailleurs.example" } })).statut, 403);
  assert.equal((await membre(env, MARIE, corps, { entetes: {} })).statut, 403);
  assert.equal((await membre(env, ADMIN, corps, { cookie: "memoires-apercu=1" })).statut, 403);
  assert.equal((await membre(env, MARIE, { action: "autre", code })).statut, 400);
  assert.equal((await membre(env, MARIE, corps)).statut, 200, "le code n'a pas été consommé par les refus");
});

test("déconnexion : par son membre ou l'administrateur, pas par un autre membre", async () => {
  const env = neuf(), a = await connecter(env, MARIE, "Salon"), b = await connecter(env, PAUL, "Cuisine");
  const de = async email => (await liste(env, email)).json.teles;
  assert.deepEqual((await de(MARIE)).map(t => t.nom), ["Salon"]);
  const id = (await de(MARIE))[0].id;
  assert.equal((await membre(env, PAUL, { action: "retirer", id })).statut, 404);
  assert.equal((await liste(env, PAUL, "?toutes=1")).statut, 403);
  assert.equal((await liste(env, ADMIN, "?toutes=1")).json.teles.length, 2);
  assert.equal((await photo(env, a)).statut, 200);
  assert.equal((await membre(env, MARIE, { action: "retirer", id })).statut, 200);
  assert.equal((await photo(env, a)).statut, 401);
  const p = await tele(env, accueil, "accueil", { cookie: a });
  assert.match(p.texte, /connexion\.js/);
  assert.equal(p.entetes.get("Clear-Site-Data"), '"cache", "storage"');
  assert.equal((await photo(env, b)).statut, 200, "l'autre télé reste connectée");
  assert.equal((await membre(env, ADMIN, { action: "retirer", id: (await de(PAUL))[0].id })).statut, 200);
  assert.equal((await photo(env, b)).statut, 401);
});

test("membre suspendu : toutes ses télés sont refusées, et il n'en connecte plus", async () => {
  const env = neuf(), cookie = await connecter(env), autre = await connecter(env, PAUL);
  const agir = action => appeler(membres, { url: ORIGINE + "/api/membres/action", methode: "POST", env, email: ADMIN, params: { chemin: ["action"] }, corps: { action, email: MARIE } });
  assert.equal((await agir("suspendre")).statut, 200);
  assert.equal((await etat(env, cookie)).statut, 401);
  assert.equal((await photo(env, cookie)).statut, 401);
  assert.equal((await photo(env, autre)).statut, 200);
  const { code } = (await demander(env)).json;
  assert.equal((await membre(env, MARIE, { action: "approuver", code })).statut, 403);
  await agir("reactiver");
  assert.equal((await etat(env, cookie)).statut, 200, "réactivé : la télé retrouve son accès");
});

test("contenus : seulement ceux de l'application, jamais les transcriptions ni l'arbre", async () => {
  const env = neuf(), cookie = await connecter(env);
  for (const c of ["voix-transcriptions.js", "voix-provenance.js", "arbre.js", "livre.pdf", "../prive/arbre.js", "images/web/../../arbre.js", "images/web/%2e%2e", "images/autre/a.jpg",
    "audio/x.js", "videos/../arbre.js", "videos/a/b.mp4", "", "photos.js/x"]) {
    const r = await tele(env, contenus, "prive/" + c, { cookie });
    assert.equal(r.statut, 404, c);
    assert.ok(!r.texte.includes("SECRET"), c);
  }
  for (const methode of ["POST", "PUT", "DELETE", "PATCH"]) {
    assert.equal((await tele(env, contenus, "prive/photos.js", { cookie, methode })).statut, 405);
    assert.equal((await tele(env, apiTele, "api/corrections", { cookie, methode })).statut, 405);
    assert.equal((await tele(env, accueil, "accueil", { cookie, methode })).statut, 405);
  }
  assert.equal((await tele(env, apiTele, "api/membres", { cookie })).statut, 404);
});

test("contenus : revalidation des catalogues, enregistrements et films par morceaux", async () => {
  const env = neuf(), cookie = await connecter(env);
  const js = await tele(env, contenus, "prive/photos.js", { cookie });
  assert.equal(js.entetes.get("Cache-Control"), "private, no-cache");
  assert.match(js.entetes.get("Content-Type"), /javascript/);
  assert.equal((await tele(env, contenus, "prive/photos.js", { cookie, entetes: { "If-None-Match": '"e"' } })).statut, 304);
  const son = Range => tele(env, contenus, "prive/audio/Chapitre_1.mp3", { cookie, entetes: Range ? { Range } : {} });
  assert.equal((await son()).texte, "0123456789");
  for (const [plage, texte, etendue] of [["bytes=2-5", "2345", "bytes 2-5/10"], ["bytes=7-", "789", "bytes 7-9/10"], ["bytes=-3", "789", "bytes 7-9/10"], ["bytes=8-99", "89", "bytes 8-9/10"]]) {
    const r = await son(plage);
    assert.deepEqual([r.statut, r.texte, r.entetes.get("Content-Range")], [206, texte, etendue]);
  }
  for (const plage of ["bytes=10-", "bytes=5-2", "bytes=-0"]) assert.equal((await son(plage)).statut, 416, plage);
  const film = await tele(env, contenus, "prive/videos/VHS001-S001.mp4", { cookie, entetes: { Range: "bytes=0-2" } });
  assert.deepEqual([film.statut, film.texte], [206, "abc"]);
  assert.equal((await tele(env, contenus, "prive/images/web/absente.jpg", { cookie })).statut, 404);
});

test("corrections : les validées seulement, sans leur auteur", async () => {
  const env = neuf(), cookie = await connecter(env), url = ORIGINE + "/api/corrections";
  const proposer = lieu => appeler(corrections, { url, methode: "POST", env, email: PAUL, corps: { photo: { id: "p1" }, actuel: { lieu: "" }, propose: { lieu }, certitude: "Certain" } });
  const { id } = (await proposer("Valclair")).json;
  await proposer("Ailleurs");
  const r = await appeler(corrections, { url: `${url}/${id}/statut`, methode: "POST", env, email: ADMIN, params: { chemin: [String(id), "statut"] }, entetes: { Origin: ORIGINE }, corps: { statut: "confirmée", revision: 0 } });
  assert.equal(r.statut, 200);
  const t = await tele(env, apiTele, "api/corrections", { cookie });
  assert.deepEqual(t.json.corrections.map(c => c.valeur.lieu), ["Valclair"]);
  assert.ok(!t.texte.includes(PAUL));
});

test("application : son code seulement ; base en panne : erreur passagère, pas de déconnexion", async () => {
  const env = neuf();
  assert.equal((await tele(env, application, "app/tv.js")).texte, "code");
  assert.equal((await tele(env, application, "app/recit.js")).texte, "code");
  for (const c of ["site.js", "../js/site.js", "constructor", ""]) assert.equal((await tele(env, application, "app/" + c)).statut, 404, c);
  const { CORRECTIONS, ...sansBase } = env;
  assert.equal((await tele(sansBase, apiTele, "api/etat")).statut, 503);
  assert.equal((await tele(sansBase, accueil, "accueil")).statut, 503);
});

// ——— Installation de l'application (son icône est une photo de la famille) ———
const installer = (await import("../../functions/tele/installer/[[chemin]].js")).onRequest;
const APK = "/prive/memoires-tv.apk";
FICHIERS[APK] = "application";
const telecharger = (env, suite = "") => {
  const url = new URL(ORIGINE + "/tele/installer" + suite);
  return appeler(installer, { url: url.href, env, params: { chemin: url.pathname.split("/").slice(3) } });
};

test("installation : sans code valable, la page seule et jamais l'application", async () => {
  const env = neuf(), p = await telecharger(env);
  assert.equal(p.statut, 200);
  assert.match(p.texte, /name="code"/);
  assert.match(p.entetes.get("Content-Security-Policy"), /default-src 'none'/);
  for (const s of ["?code=", "?code=BCDFGH", "?code=%3Cscript%3E", "/BCDFGH/memoires-tv.apk", "/BCDFGH/photos.js", "/memoires-tv.apk"]) {
    const r = await telecharger(env, s);
    assert.equal(r.statut, 404, s);
    assert.doesNotMatch(r.texte, /^application$|<script/, s);
  }
});

test("installation : le code d'un membre ouvre le téléchargement, et rien d'autre", async () => {
  const env = neuf(), d = await membre(env, MARIE, { action: "installation" });
  assert.equal(d.statut, 200);
  assert.match(d.json.code, /^[B-Z]{3}-[B-Z]{3}$/);
  const r = await telecharger(env, "?code=" + d.json.code.toLowerCase()), code = d.json.code.replace("-", "");
  assert.deepEqual([r.statut, r.entetes.get("Location")], [302, `/tele/installer/${code}/memoires-tv.apk`]);
  for (let i = 0; i < 2; i++) {   // Downloader demande l'adresse plusieurs fois
    const f = await telecharger(env, `/${code}/memoires-tv.apk`);
    assert.deepEqual([f.statut, f.texte, f.entetes.get("Content-Type")], [200, "application", "application/vnd.android.package-archive"]);
    assert.match(f.entetes.get("Content-Disposition"), /attachment; filename="memoires-tv\.apk"/);
    assert.match(f.entetes.get("Cache-Control"), /no-store/);
  }
  assert.equal((await telecharger(env, `/${code}/photos.js`)).statut, 404);
  assert.equal((await tele(env, contenus, "prive/memoires-tv.apk", { cookie: await connecter(env) })).statut, 404);
  assert.equal((await liste(env, MARIE, "?code=" + code)).statut, 404, "ce code ne connecte pas une télé");
});

test("installation : code périmé, remplacé, compte suspendu ou absent", async () => {
  const env = neuf(), b = env.CORRECTIONS.sqlite;
  const nouveau = async email => (await membre(env, email, { action: "installation" })).json.code;
  const statut = async code => (await telecharger(env, "?code=" + code)).statut;
  const premier = await nouveau(MARIE), second = await nouveau(MARIE), paul = await nouveau(PAUL);
  assert.deepEqual([await statut(premier), await statut(second), await statut(paul)], [404, 302, 302]);
  b.prepare("UPDATE codes_installation SET expire_le = '2000-01-01' WHERE email = ?").run(MARIE);
  assert.equal(await statut(second), 404);
  b.prepare("UPDATE membres SET statut = 'suspendu' WHERE email = ?").run(PAUL);
  assert.equal(await statut(paul), 404);
  assert.equal((await membre(env, PAUL, { action: "installation" })).statut, 403);
  assert.equal((await membre(env, "", { action: "installation" })).statut, 401);
  assert.equal((await membre(env, MARIE, { action: "installation" }, { entetes: { Origin: "https://ailleurs.fr" } })).statut, 403);
});
