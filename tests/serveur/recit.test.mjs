// Le livre raconté en images (assets/js/recit.js) : photos retenues et rythme. Données fictives.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = {};
await import("../../assets/js/recit.js");
const R = globalThis.window.RECIT;
const photo = (n, tri, personnes, plus) => ({ id: n, numero: n, personnes, images: { web: n + ".jpg" }, date: tri ? { annee: +tri.slice(0, 4), tri, precision: "mois" } : null, ...plus });
const chapitre = (duree, photos) => ({ numero: 1, debut: 1959, fin: 1963, photos, sons: [{ duree }] });
const photos = [photo("A", "1959-06-07", ["Marie"]), photo("B", null, ["Colette"]), photo("C", "1963-05-01", ["Colette"]), photo("proche", "1959-06-20", ["Marie"]),
  photo("epoque", "1961-01-01", ["Narratrice"]), photo("inconnu", "1961-01-01", ["Autre"]), photo("sansdate", null, ["Narratrice"]),
  photo("ailleurs", "1970-01-01", ["Narratrice"]), photo("retiree", "1959-06-08", ["Marie"], { retiree: true })];
const ids = l => l.map(p => p.id).sort().join();

test("photos du livre même sans date, les autres seulement si elles sont datées", () => {
  const d = R.photosDuChapitre(chapitre(60, ["A", "B", "C", "retiree"]), photos, "Narratrice");
  assert.equal(ids(d.chapitre), "A,B,C,proche");
  assert.equal(ids(d.epoque), "epoque");
});

test("trop de photos : au moins 9 s chacune, et toutes passent au fil des écoutes", () => {
  const vues = [], toutes = new Set();
  for (let i = 0; i < 2; i++) {
    const r = R.composer(chapitre(20, ["A", "B", "C"]), photos, "Narratrice", vues);
    assert.equal(r.photos.length, 2);
    assert.ok(r.pas >= 9);
    r.photos.forEach(p => toutes.add(p.id));
  }
  assert.equal([...toutes].sort().join(), "A,B,C,proche");
});

test("trop de son : l'époque vient en renfort, 25 s au plus par photo, dans l'ordre des dates", () => {
  const r = R.composer(chapitre(600, ["A", "B", "C"]), photos, "Narratrice", []);
  assert.deepEqual(r.photos.map(p => p.id), ["A", "B", "proche", "epoque", "C"]);
  assert.equal(r.pas, 25);
});

test("une photo que la famille vient de dater entre dans le récit", () => {
  const datee = photos.map(p => p.id === "sansdate" ? { ...p, date: { annee: 1960, tri: "1960-01-01", precision: "annee" } } : p);
  assert.equal(ids(R.photosDuChapitre(chapitre(60, ["A"]), datee, "Narratrice").epoque), "epoque,sansdate");
});

test("chapitres : photos du livre, titre écrit sur la photo, extraits du livre seulement", () => {
  const c = R.chapitres({
    livre: { liminaires: [{ titre: "Prologue" }], parties: [{ chapitres: [{ numero: 3, titre: "L’école", annees: "1929 – 1937", photos: ["A"] }, { numero: 4, titre: "Sans son" }] }] },
    texte: { chapitres: [{ numero: 3, blocs: [["p", "…"], ["photo", ["A", "B"]]] }] },
    photos: [photo("C", null, [], { chapitre: "Chapitre 2. L'école" })],
    voix: { mode: "prive", extraits: [
      { id: "v1", chapitre: { numero: 3 }, type: "livre", audio: "a.mp3", duree: "1:05" },
      { id: "v2", chapitre: { numero: 3 }, type: "version à vérifier", audio: "b.mp3", duree: "0:30" },
      { id: "v3", chapitre: { numero: 3 }, type: "livre", duree: "0:30" }] }
  });
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].photos, c[0].debut, c[0].fin, R.duree(c[0])], [["A", "B", "C"], 1929, 1937, 65]);
});

test("chapitre sans photo : des photos datées de la narratrice, sauf celles d'un autre chapitre", () => {
  const c = { ...chapitre(60, []), debut: null, fin: null, rattachees: ["epoque"] };
  assert.deepEqual(R.composer(c, photos, "Narratrice", []).photos.map(p => p.id), ["ailleurs"]);
  assert.equal(R.photosDuChapitre(chapitre(60, []), photos, "Narratrice").repli.length, 0);
  assert.equal(R.composer(c, [], "Narratrice", []).photos.length, 0);
});
