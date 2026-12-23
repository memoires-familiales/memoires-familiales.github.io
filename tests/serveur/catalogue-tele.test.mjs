// Application télé : des catalogues du site aux rangées de la télé (assets/tele/catalogue.js), et QR code (assets/tele/qr.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import "../../assets/tele/qr.js";

const w = {}, contexte = vm.createContext({ window: w });
for (const f of ["../../assets/js/recit.js", "../../assets/tele/catalogue.js", "./donnees-tele.js"]) vm.runInContext(fs.readFileSync(new URL(f, import.meta.url), "utf8"), contexte);
const K = w.CATALOGUE, img = { web: "a.jpg" };

test("durées écrites en clair", () => assert.deepEqual(["1 min 32", "29 s", "5 min", "1 h 02", "19 min 37", "", null].map(K.secondes), [92, 29, 300, 3720, 1177, 0, 0]));
test("noms : prénom, nom de famille, surnom", () => {
  assert.deepEqual({ ...K.nom("Marie Anne DUPONT DURAND (Mia ; Tante Mia)") }, { titre: "Marie Anne", famille: "DUPONT DURAND", surnom: "Mia, Tante Mia" });
  assert.deepEqual({ ...K.nom("DUPONT") }, { titre: "DUPONT", famille: "", surnom: "" });
  assert.equal(K.nom("Bébé").titre, "Bébé");
});
test("catalogues vides ou absents : aucune erreur", () => { const x = K.creer({}); assert.equal(x.photos.length + x.chapitres.length + x.films.length, 0); });
test("photos incomplètes : ni personnes, ni date, ni lieu", () => {
  const x = K.creer({ photos: { photos: [{ id: 1, images: img }, { id: 2, images: img, personnes: ["Zoé ESSAI"], date: { annee: 1950, tri: "1950", libelle: "1950" } }, { id: 3, retiree: true, images: img }, { id: 4 }] } });
  assert.equal(x.photos.length, 2); assert.equal(K.legende(x.photos[0]), ""); assert.equal(K.legende(x.photos[1]), "Zoé ESSAI\n1950");
  assert.deepEqual(K.parDecennie(x.photos).map(g => g.cle).join(), "1950 – 1959,Sans date");
});
test("chronologique : les photos sans date à la fin", () => {
  const l = K.chronologique([{ id: 1 }, { id: 2, date: { annee: 1960, tri: "1960-05" } }, { id: 3, date: { annee: 1950, tri: "1950" } }]); assert.equal(l.map(p => p.id).join(), "3,2,1");
});
const d = { photos: w.PHOTOTHEQUE, voix: w.VOIX, films: w.FILMS, livre: w.LIVRE };
test("extraits à vérifier exclus, hors livre à part", () => {
  const x = K.creer(d); assert.equal(x.horsLivre.length, 1); assert.equal(x.chapitres.some(k => k.numero === 2), false); assert.equal(x.prologue.numero, 0);
});
test("couverture d'un chapitre : une de ses photos, stable ; sinon aucune", () => {
  const x = K.creer(d); let sans = 0;
  for (const k of x.chapitres) { const p = x.photoDuChapitre(k); assert.equal(x.photoDuChapitre(k), p); if (k.photos.length) assert.ok(k.photos.includes(p.numero)); else if (!p) sans++; }
  assert.ok(sans > 0);
});
test("récit : jamais une photo d'époque réservée à un autre chapitre", () => {
  const x = K.creer(d), autres = new Set(x.chapitres.flatMap(k => k.photos));
  for (const k of x.chapitres.filter(k => !k.photos.length)) for (let i = 0; i < 5; i++) for (const p of x.composer(k, []).photos) assert.ok(!autres.has(p.numero), k.numero + " " + p.numero);
});
test("courtes et longues", () => { const x = K.creer(d); assert.equal(x.courtes.length, 40); assert.equal(x.longues.length, 6); });
test("chapitre sans aucune photo : des photos datées de la narratrice ; témoignage hors livre : aucune", () => {
  const x = K.creer(d), autres = new Set(x.chapitres.flatMap(k => k.photos)), p = x.composer(x.prologue, []).photos;
  assert.ok(p.length > 0); for (const q of p) assert.ok(q.date.annee && !autres.has(q.numero) && q.personnes.includes("Rose ESSAI (Mamili)"));
  assert.equal(x.composer(x.horsLivre[0], []).photos.length, 0);
});

test("couverture : photo choisie pour l'enregistrement, faute de photo dans le livre", () => {
  const sans = K.creer(d).chapitres.find(k => !k.photos.length), x = K.creer({ ...d, illustrations: { [sans.sons[0].id]: "E5" } });
  assert.equal(x.photoDuChapitre(x.chapitres.find(k => k.numero === sans.numero)).numero, "E5");
});
test("QR code : taille, repères et empreinte d'un code relu par deux lecteurs indépendants", async () => {
  const m = globalThis.QR.matrice("https://espace-famille.pages.dev/connecter/?code=BCDFGHJK");
  assert.equal(m.length, 33);
  assert.equal(m[0].slice(0, 8).join(""), "11111110");
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m.map(l => l.join("")).join("\n")));
  assert.equal(Buffer.from(h).toString("hex").slice(0, 16), "d29bda3ac7d8ab82");
  assert.throws(() => globalThis.QR.matrice("x".repeat(107)));
});
