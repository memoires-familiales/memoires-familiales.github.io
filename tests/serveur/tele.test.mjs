// Lecture des films sur la télévision (AirPlay, Chromecast) : liens signés et datés.
// /api/tele les donne à la famille connectée ; /tele/ les lit sans session Access (la télévision n'en a pas).
// R2 est simulé en mémoire : aucun appel réel à Cloudflare, aucun film de la famille.
import test from "node:test";
import assert from "node:assert/strict";
import { ORIGINE, appeler, environnement } from "./outils.mjs";
import { r2 } from "./films.test.mjs";
import { DUREE_TELE, lienTele, lienTeleValide, secretTele } from "../../functions/_lib/tele.js";

const api = (await import("../../functions/api/tele.js")).onRequest;
const tele = (await import("../../functions/tele/[[chemin]].js")).onRequest;

const MARIE = "marie@essai.fr";
const SECRET = "secret-d-essai-de-plus-de-trente-deux-caracteres";
const FILMS = r2();
FILMS.deposer("VHS001-S001.mp4", "0123456789");
FILMS.deposer("VHS001-S002.mp4", "abcdefghij");
const env = environnement({ FILMS, CLE_TELE: SECRET });

const demander = (requete, options = {}) => appeler(api, { url: ORIGINE + "/api/tele?" + requete, env, email: MARIE, ...options });
const lire = (lien, options = {}) => {
  const chemin = lien.split("?")[0].replace(/^\/tele\//, "");
  return appeler(tele, { url: ORIGINE + lien, params: { chemin: chemin.split("/") }, env, ...options });
};

test("secret : absent ou trop court, aucun lien n'est fabriqué", async () => {
  assert.equal(secretTele({}), "");
  assert.equal(secretTele({ CLE_TELE: "court" }), "");
  assert.equal(await lienTele("VHS001-S001.mp4", {}), null);
  const l = await lienTele("VHS001-S001.mp4", env, Date.UTC(2026, 11, 7, 12));
  assert.match(l.lien, /^\/tele\/VHS001-S001\.mp4\?e=\d+&s=[A-Za-z0-9_-]{43}$/);
  assert.equal(l.expire, Date.UTC(2026, 11, 7, 12) / 1000 + DUREE_TELE);
});

test("/api/tele : réservé à la famille connectée, seulement des films, jamais mis en cache", async () => {
  assert.equal((await demander("f=VHS001-S001.mp4", { email: undefined })).statut, 403);
  assert.equal((await demander("f=VHS001-S001.mp4", { env: environnement({ FILMS }) })).statut, 503);
  assert.equal((await demander("")).statut, 400);
  assert.equal((await demander("f=VHS001-S001.jpg&f=../x.mp4")).statut, 400);
  const r = await demander("f=VHS001-S001.mp4&f=VHS001-S002.mp4&f=VHS001-S001.mp4&f=affiche.jpg");
  assert.equal(r.statut, 200);
  assert.equal(r.entetes.get("Cache-Control"), "no-store");
  assert.deepEqual(Object.keys(r.json.liens).sort(), ["VHS001-S001.mp4", "VHS001-S002.mp4"]);
  assert.ok(r.json.expire > Date.now() / 1000 + DUREE_TELE - 60);
  assert.equal((await demander("f=VHS001-S001.mp4", { methode: "POST" })).statut, 405);
});

test("/tele/ : la télévision lit le film avec le lien, sans session, entier ou par plages", async () => {
  const { liens } = (await demander("f=VHS001-S001.mp4")).json;
  const lien = liens["VHS001-S001.mp4"];
  const r = await lire(lien);
  assert.equal(r.statut, 200);
  assert.equal(r.texte, "0123456789");
  assert.equal(r.entetes.get("Content-Type"), "video/mp4");
  assert.equal(r.entetes.get("Accept-Ranges"), "bytes");
  assert.match(r.entetes.get("Cache-Control"), /^private/);
  const p = await lire(lien, { entetes: { Range: "bytes=2-5" } });
  assert.equal(p.statut, 206);
  assert.equal(p.texte, "2345");
  assert.equal(p.entetes.get("Content-Range"), "bytes 2-5/10");
  const t = await lire(lien, { methode: "HEAD" });
  assert.equal(t.statut, 200);
  assert.equal(t.entetes.get("Content-Length"), "10");
});

test("/tele/ : lien modifié, d'un autre film, expiré, trop lointain ou sans secret : refusé", async () => {
  const maintenant = Date.now();
  const bon = (await lienTele("VHS001-S001.mp4", env, maintenant)).lien;
  const [, e, s] = /e=(\d+)&s=([\w-]+)/.exec(bon);
  // signature modifiée : on change le premier caractère (le dernier porte 2 bits de remplissage ignorés au
  // décodage ; le changer donnait parfois la même signature, d'où un échec de l'essai une fois sur seize environ)
  const autre = (s.startsWith("A") ? "B" : "A") + s.slice(1);
  assert.equal((await lire(`/tele/VHS001-S001.mp4?e=${e}&s=${autre}`)).statut, 403);
  // expiration modifiée (la signature ne correspond plus)
  assert.equal((await lire(`/tele/VHS001-S001.mp4?e=${Number(e) + 60}&s=${s}`)).statut, 403);
  // la signature d'un film n'ouvre pas un autre film
  assert.equal((await lire(`/tele/VHS001-S002.mp4?e=${e}&s=${s}`)).statut, 403);
  // lien expiré
  const vieux = (await lienTele("VHS001-S001.mp4", env, maintenant - (DUREE_TELE + 60) * 1000)).lien;
  const refus = await lire(vieux);
  assert.equal(refus.statut, 403);
  assert.match(refus.texte, /expiré/);
  // expiration trop lointaine (fabriquée avec la clé : ne doit pas durer plus que prévu)
  const lointain = (await lienTele("VHS001-S001.mp4", env, maintenant + 2 * DUREE_TELE * 1000)).lien;
  assert.equal((await lire(lointain)).statut, 403);
  // sans signature, ou sans secret côté serveur
  assert.equal((await lire("/tele/VHS001-S001.mp4")).statut, 403);
  assert.equal((await lire(bon, { env: environnement({ FILMS }) })).statut, 403);
  assert.equal(await lienTeleValide("VHS001-S001.mp4", e, s, env, maintenant), true);
});

test("/tele/ : seulement des films (pas d'affiche ni de chemin), méthodes de lecture seules", async () => {
  const lienImage = (await lienTele("VHS001-S001.jpg", env)).lien;
  assert.equal((await lire(lienImage)).statut, 404);
  assert.equal((await appeler(tele, { url: ORIGINE + "/tele/../VHS001-S001.mp4", params: { chemin: ["..", "VHS001-S001.mp4"] }, env })).statut, 404);
  const lien = (await lienTele("VHS001-S001.mp4", env)).lien;
  assert.equal((await lire(lien, { methode: "POST" })).statut, 405);
  // film absent de R2
  const absent = (await lienTele("VHS009-S001.mp4", env)).lien;
  assert.equal((await lire(absent)).statut, 404);
});
