// Règles de confidentialité communes aux propositions de la famille (V2, 23/12/2026).
// - Une proposition dont l'auteur se dit certain est privée : son auteur et l'administrateur seulement.
// - Probable ou à vérifier : ouverte aux avis de la famille.
// - « Voir comme un membre » : l'administrateur voit exactement ce que voit un membre, sans rien pouvoir envoyer.

// Seules ces réponses ouvrent une proposition à la famille ; toute autre valeur la garde privée.
const OUVERTES = ["", "je crois, a verifier", "je ne sais pas trop", "probable", "a verifier"];

export function estPrivee(certitude) {
  const c = String(certitude || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’ʼ]/g, "'")
    .replace(/\s+/g, " ").trim().toLowerCase();
  return !OUVERTES.includes(c);
}

// Cookie de session posé par « Voir comme un membre » : il ne fait que retirer des droits.
export function enApercu(requete) {
  return /(?:^|;\s*)memoires-apercu=1(?:;|$)/.test(requete.headers.get("Cookie") || "");
}

// ——— Informations à ne pas redemander dans « Au fil des souvenirs » ———
// Une information qui a déjà une proposition en attente n'est plus sollicitée. Dire laquelle révélerait
// l'existence d'une proposition privée : le serveur envoie donc un tableau de TAILLE cases où chaque
// information tombe sur une case partagée avec d'autres, et où une case sur douze est remplie au hasard
// (tirage secret, renouvelé chaque mois). Une case pleine ne prouve rien.
// La même fonction « place » est dans assets/js/correction-photo.js (contrôlé par tests/serveur).
export const TAILLE = 1024;

export function place(id, champ) {
  let h = 2166136261;
  for (const c of id + "|" + champ) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % TAILLE;
}

export function champsProposes(propose) {
  const p = propose || {}, plein = v => Array.isArray(v) && v.length > 0;
  return [p.date && "date", p.lieu && "lieu", (plein(p.ajouter) || plein(p.remplacer)) && "personnes"].filter(Boolean);
}

export async function tableauAttente(cles, secret, mois = new Date().toISOString().slice(0, 7)) {
  const cases = new Uint8Array(TAILLE / 8);
  if (secret) {
    const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
    for (let bloc = 0; bloc * 64 < TAILLE; bloc++) {
      const h = new Uint8Array(await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(`attente|${mois}|${bloc}`)));
      h.forEach((o, i) => { const n = bloc * 64 + i; if (o < 22) cases[n >> 3] |= 1 << (n & 7); });
    }
  }
  for (const [id, champ] of cles) { const n = place(id, champ); cases[n >> 3] |= 1 << (n & 7); }
  return [...cases].map(o => o.toString(16).padStart(2, "0")).join("");
}
