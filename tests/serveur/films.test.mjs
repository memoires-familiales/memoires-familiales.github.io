// Films rangés dans Cloudflare R2 : lecture réservée à la famille (functions/prive/videos/),
// envoi réservé à l'administrateur (functions/api/films/) et page /administration/films.
// R2 est simulé en mémoire : aucun appel réel à Cloudflare, aucun film de la famille.
import test from "node:test";
import assert from "node:assert/strict";
import { ADMIN, ORIGINE, appeler, environnement } from "./outils.mjs";
import { CLE_FILM, cleDepuisNom, typeFilm } from "../../functions/_lib/films.js";

const lecture = (await import("../../functions/prive/videos/[[chemin]].js")).onRequest;
const envoi = (await import("../../functions/api/films/[[chemin]].js")).onRequest;
const pageFilms = (await import("../../functions/administration/films.js")).onRequest;
const pageCorrections = (await import("../../functions/administration/index.js")).onRequest;
const pageMembres = (await import("../../functions/administration/membres.js")).onRequest;

const MARIE = "marie@essai.fr";

// ——— R2 simulé (les seules méthodes utilisées par les fonctions) ———
async function octetsDe(corps) {
  if (corps instanceof Uint8Array) return corps;
  if (typeof corps === "string") return new TextEncoder().encode(corps);
  return new Uint8Array(await new Response(corps).arrayBuffer());
}

// Comme R2 : plage explicite { offset, length } / { offset } / { suffix }, erreur au-delà de la fin.
function plage(r, taille) {
  if (!r) return null;
  if (typeof r.get === "function") throw new Error("plage attendue sous forme d'objet (essai)");
  if (r.suffix !== undefined) return { suffix: r.suffix };
  if (r.offset >= taille) throw new Error("range not satisfiable (essai)");
  return r.length === undefined ? { offset: r.offset } : { offset: r.offset, length: Math.min(r.length, taille - r.offset) };
}

export function r2() {
  const objets = new Map();
  const envois = new Map();
  let compteur = 0;
  const description = (cle, o) => ({
    key: cle, size: o.octets.length, etag: o.etag, httpEtag: `"${o.etag}"`, uploaded: o.date,
    httpMetadata: o.httpMetadata, customMetadata: o.customMetadata
  });
  return {
    objets, envois,
    async head(cle) { const o = objets.get(cle); return o ? description(cle, o) : null; },
    async get(cle, options = {}) {
      const o = objets.get(cle);
      if (!o) return null;
      const d = description(cle, o);
      if (options.onlyIf?.get?.("If-None-Match") === d.httpEtag) return d;
      const p = plage(options.range, o.octets.length);
      let morceau = o.octets;
      if (p) {
        const debut = "suffix" in p ? Math.max(0, o.octets.length - p.suffix) : p.offset;
        const fin = "suffix" in p ? o.octets.length : (p.length === undefined ? o.octets.length : debut + p.length);
        morceau = o.octets.slice(debut, fin);
      }
      // Forme observée en production : tous les champs présents, les inutiles à undefined.
      const range = p ? { offset: p.offset, length: p.length, suffix: p.suffix } : undefined;
      return { ...d, range, body: new Response(morceau).body };
    },
    async list({ cursor, limit = 1000 } = {}) {
      const cles = [...objets.keys()].sort();
      const depart = cursor ? Number(cursor) : 0;
      const tranche = cles.slice(depart, depart + limit);
      const suite = depart + limit < cles.length;
      return { objects: tranche.map(c => description(c, objets.get(c))), truncated: suite, cursor: suite ? String(depart + limit) : undefined };
    },
    async createMultipartUpload(cle, options = {}) {
      const id = "envoi-" + (++compteur);
      envois.set(id, { cle, options, parties: new Map() });
      return { key: cle, uploadId: id };
    },
    resumeMultipartUpload(cle, id) {
      const e = envois.get(id);
      return {
        async uploadPart(n, corps) {
          if (!e || e.cle !== cle) throw new Error("envoi inconnu (essai)");
          e.parties.set(n, await octetsDe(corps));
          return { partNumber: n, etag: "etag-" + id + "-" + n };
        },
        async complete(parties) {
          if (!e || e.cle !== cle) throw new Error("envoi inconnu (essai)");
          const morceaux = parties.map(p => {
            if (p.etag !== "etag-" + id + "-" + p.partNumber || !e.parties.has(p.partNumber)) throw new Error("partie inconnue (essai)");
            return e.parties.get(p.partNumber);
          });
          const total = new Uint8Array(morceaux.reduce((s, m) => s + m.length, 0));
          let pos = 0;
          for (const m of morceaux) { total.set(m, pos); pos += m.length; }
          objets.set(cle, { octets: total, etag: "objet-" + id, date: new Date(), httpMetadata: e.options.httpMetadata, customMetadata: e.options.customMetadata });
          envois.delete(id);
          return description(cle, objets.get(cle));
        },
        async abort() { envois.delete(id); }
      };
    },
    // Pour préparer un essai
    deposer(cle, contenu) {
      objets.set(cle, { octets: new TextEncoder().encode(contenu), etag: "depot-" + cle, date: new Date("2026-12-03T08:00:00Z"),
        httpMetadata: { contentType: typeFilm(cle) }, customMetadata: {} });
    }
  };
}

const FILMS = r2();
const env = environnement({ FILMS });
FILMS.deposer("VHS001-S001.mp4", "0123456789");

const lire = (cle, options = {}) => appeler(lecture, {
  url: ORIGINE + "/prive/videos/" + cle, params: { chemin: cle.split("/") }, env, email: MARIE, ...options
});
const api = (chemin, options = {}) => appeler(envoi, {
  url: ORIGINE + "/api/films/" + chemin, params: { chemin: chemin.split("?")[0].split("/") },
  env, email: ADMIN, ...options, entetes: { Origin: ORIGINE, ...(options.entetes || {}) }
});

// ——— Noms ———

test("films : noms de fichier admis et nom court tiré du nom du kit", () => {
  for (const bon of ["VHS001-S001.mp4", "VHS001-S001.jpg", "1997-08-23-toulouse.mp4", "HI8-002-S010.m4v"]) assert.ok(CLE_FILM.test(bon), bon);
  for (const mauvais of ["../VHS001-S001.mp4", "prive/a.mp4", ".mp4", "a b.mp4", "film.exe", "film.mp4.html", "-a.mp4"]) assert.ok(!CLE_FILM.test(mauvais), mauvais);
  assert.equal(cleDepuisNom("VHS001-M001-S003_00-07-00_00-15-43.mp4"), "VHS001-S003.mp4");
  assert.equal(cleDepuisNom("HI8-002-M001-S010_01-00-00_01-02-00.mp4"), "HI8-002-S010.mp4");
  assert.equal(cleDepuisNom("VHS001-S001.jpg"), "VHS001-S001.jpg");
  assert.equal(typeFilm("VHS001-S001.MP4"), "video/mp4");
  assert.equal(typeFilm("VHS001-S001.jpg"), "image/jpeg");
});

// ——— Lecture ———

test("lecture : réservée à la famille connectée, film entier avec ses en-têtes", async () => {
  assert.equal((await lire("VHS001-S001.mp4", { email: undefined })).statut, 403);
  const r = await lire("VHS001-S001.mp4");
  assert.equal(r.statut, 200);
  assert.equal(r.texte, "0123456789");
  assert.equal(r.entetes.get("Content-Type"), "video/mp4");
  assert.equal(r.entetes.get("Accept-Ranges"), "bytes");
  assert.equal(r.entetes.get("Content-Length"), "10");
  assert.match(r.entetes.get("Cache-Control"), /^private/);
});

test("lecture : plages (Range) pour l'avance rapide et la lecture sur iPhone", async () => {
  const milieu = await lire("VHS001-S001.mp4", { entetes: { Range: "bytes=2-5" } });
  assert.equal(milieu.statut, 206);
  assert.equal(milieu.texte, "2345");
  assert.equal(milieu.entetes.get("Content-Range"), "bytes 2-5/10");
  assert.equal(milieu.entetes.get("Content-Length"), "4");
  const debut = await lire("VHS001-S001.mp4", { entetes: { Range: "bytes=0-1" } });
  assert.equal(debut.entetes.get("Content-Range"), "bytes 0-1/10");
  const suite = await lire("VHS001-S001.mp4", { entetes: { Range: "bytes=7-" } });
  assert.equal(suite.texte, "789");
  assert.equal(suite.entetes.get("Content-Range"), "bytes 7-9/10");
  const fin = await lire("VHS001-S001.mp4", { entetes: { Range: "bytes=-3" } });
  assert.equal(fin.texte, "789");
  assert.equal(fin.entetes.get("Content-Range"), "bytes 7-9/10");
  const multiple = await lire("VHS001-S001.mp4", { entetes: { Range: "bytes=0-1,4-5" } });
  assert.equal(multiple.statut, 200);
  assert.equal(multiple.texte, "0123456789");
  const longue = await lire("VHS001-S001.mp4", { entetes: { Range: "bytes=8-100" } });
  assert.equal(longue.texte, "89");
  assert.equal(longue.entetes.get("Content-Range"), "bytes 8-9/10");
  assert.equal((await lire("VHS001-S001.mp4", { entetes: { Range: "bytes=5-2" } })).statut, 416);
  const dehors = await lire("VHS001-S001.mp4", { entetes: { Range: "bytes=50-" } });
  assert.equal(dehors.statut, 416);
  assert.equal(dehors.entetes.get("Content-Range"), "bytes */10");
});

test("lecture : cache du navigateur, HEAD, noms refusés, film absent, R2 non relié", async () => {
  const etag = (await lire("VHS001-S001.mp4")).entetes.get("ETag");
  assert.equal((await lire("VHS001-S001.mp4", { entetes: { "If-None-Match": etag } })).statut, 304);
  const tete = await lire("VHS001-S001.mp4", { methode: "HEAD" });
  assert.equal(tete.statut, 200);
  assert.equal(tete.texte, "");
  assert.equal(tete.entetes.get("Content-Length"), "10");
  for (const cle of ["../secret.mp4", "a/b.mp4", "VHS001-S001.exe"]) assert.equal((await lire(cle)).statut, 404, cle);
  assert.equal((await lire("VHS009-S001.mp4")).statut, 404);
  assert.equal((await lire("VHS001-S001.mp4", { methode: "POST", corps: "x" })).statut, 405);
  const sansR2 = await lire("VHS001-S001.mp4", { env: environnement() });
  assert.equal(sansR2.statut, 503);
});

// ——— Envoi ———

test("envoi : réservé à l'administrateur, R2 relié, et seulement depuis le site lui-même", async () => {
  assert.equal((await api("liste", { email: MARIE })).statut, 403);
  assert.equal((await api("liste", { email: undefined })).statut, 403);
  assert.equal((await api("liste", { env: environnement() })).json.erreur, "non-relie");
  const liste = await api("liste");
  assert.equal(liste.statut, 200);
  assert.deepEqual(liste.json.films.map(f => [f.cle, f.taille]), [["VHS001-S001.mp4", 10]]);
  const ailleurs = await appeler(envoi, { url: ORIGINE + "/api/films/debut", params: { chemin: ["debut"] }, methode: "POST",
    env, email: ADMIN, corps: { cle: "VHS001-S002.mp4" }, entetes: { Origin: "https://exemple.com" } });
  assert.equal(ailleurs.json.erreur, "origine");
  assert.equal((await api("debut", { methode: "POST", corps: { cle: "../x.mp4" } })).json.erreur, "cle");
  assert.equal((await api("inconnu", { methode: "POST", corps: {} })).statut, 404);
});

test("envoi : un film en deux morceaux arrive entier, avec son type et son expéditeur", async () => {
  const d = await api("debut", { methode: "POST", corps: { cle: "VHS001-S002.mp4" } });
  assert.equal(d.statut, 200);
  const upload = d.json.upload;
  const parties = [];
  for (const [n, morceau] of [[1, "abcde"], [2, "fgh"]]) {
    const p = await api(`partie?cle=VHS001-S002.mp4&upload=${upload}&n=${n}`, { methode: "PUT", corps: morceau,
      entetes: { "Content-Type": "application/octet-stream", "Content-Length": String(morceau.length) } });
    assert.equal(p.statut, 200, p.texte);
    parties.push({ partNumber: p.json.n, etag: p.json.etag });
  }
  const f = await api("fin", { methode: "POST", corps: { cle: "VHS001-S002.mp4", upload, parties } });
  assert.equal(f.statut, 200, f.texte);
  assert.equal(f.json.taille, 8);
  const o = FILMS.objets.get("VHS001-S002.mp4");
  assert.equal(new TextDecoder().decode(o.octets), "abcdefgh");
  assert.equal(o.httpMetadata.contentType, "video/mp4");
  assert.equal(o.customMetadata.envoyePar, ADMIN);
  assert.equal((await lire("VHS001-S002.mp4")).texte, "abcdefgh");
});

test("envoi : rien n'est jamais remplacé, morceaux contrôlés, envoi abandonné", async () => {
  assert.equal((await api("debut", { methode: "POST", corps: { cle: "VHS001-S001.mp4" } })).statut, 409);
  // Deux envois du même film en parallèle : le second ne remplace pas le premier.
  const a = (await api("debut", { methode: "POST", corps: { cle: "VHS001-S003.mp4" } })).json.upload;
  const b = (await api("debut", { methode: "POST", corps: { cle: "VHS001-S003.mp4" } })).json.upload;
  const morceau = async (upload, contenu) => (await api(`partie?cle=VHS001-S003.mp4&upload=${upload}&n=1`, { methode: "PUT", corps: contenu,
    entetes: { "Content-Length": String(contenu.length) } })).json;
  const pa = await morceau(a, "premier");
  const pb = await morceau(b, "second");
  assert.equal((await api("fin", { methode: "POST", corps: { cle: "VHS001-S003.mp4", upload: a, parties: [{ partNumber: 1, etag: pa.etag }] } })).statut, 200);
  assert.equal((await api("fin", { methode: "POST", corps: { cle: "VHS001-S003.mp4", upload: b, parties: [{ partNumber: 1, etag: pb.etag }] } })).statut, 409);
  assert.equal(new TextDecoder().decode(FILMS.objets.get("VHS001-S003.mp4").octets), "premier");
  assert.equal((await api("abandon", { methode: "POST", corps: { cle: "VHS001-S003.mp4", upload: b } })).statut, 200);
  assert.ok(!FILMS.envois.has(b));
  // Morceaux mal désignés ou de taille impossible
  const c = (await api("debut", { methode: "POST", corps: { cle: "VHS001-S004.mp4" } })).json.upload;
  assert.equal((await api(`partie?cle=VHS001-S004.mp4&upload=${c}&n=0`, { methode: "PUT", corps: "x", entetes: { "Content-Length": "1" } })).statut, 400);
  assert.equal((await api(`partie?cle=VHS001-S004.mp4&upload=${c}&n=1`, { methode: "PUT", corps: "x", entetes: { "Content-Length": String(200 * 1024 * 1024) } })).statut, 413);
  assert.equal((await api("fin", { methode: "POST", corps: { cle: "VHS001-S004.mp4", upload: c, parties: [] } })).statut, 400);
  // Aucune suppression possible par l'API
  assert.equal((await api("VHS001-S001.mp4", { methode: "DELETE" })).statut, 404);
  assert.ok(FILMS.objets.has("VHS001-S001.mp4"));
});

// ——— Page d'administration ———

test("page des films : réservée à l'administrateur, lecture seule, reliée aux autres onglets", async () => {
  const admin = await appeler(pageFilms, { url: ORIGINE + "/administration/films", env, email: ADMIN });
  assert.equal(admin.statut, 200);
  assert.match(admin.texte, /Films en ligne/);
  assert.match(admin.texte, /administration-films\.js/);
  assert.match(admin.entetes.get("Content-Security-Policy"), /default-src 'self'/);
  assert.equal((await appeler(pageFilms, { url: ORIGINE + "/administration/films", env, email: MARIE })).statut, 403);
  assert.equal((await appeler(pageFilms, { url: ORIGINE + "/administration/films", env, email: ADMIN, methode: "POST", corps: {} })).statut, 405);
  for (const page of [pageCorrections, pageMembres]) {
    const r = await appeler(page, { url: ORIGINE + "/administration/", env, email: ADMIN });
    assert.match(r.texte, /href="\/administration\/films"/);
  }
});
