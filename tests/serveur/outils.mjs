// Outils communs aux contrôles des fonctions Cloudflare Pages (dossier functions/).
// - une base D1 simulée sur SQLite (module node:sqlite de Node 22) ;
// - de vrais jetons Cloudflare Access, signés avec une clé RSA fabriquée pour l'essai ;
// - un faux réseau : les clés publiques d'Access et, si un essai le demande, l'API Cloudflare.
// Aucune donnée de la famille, aucun appel réel à Cloudflare.
import { DatabaseSync } from "node:sqlite";

export const DOMAINE = "https://famille-essai.cloudflareaccess.com";
export const AUDIENCE = "audience-essai";
export const ADMIN = "admin@essai.fr";
export const ORIGINE = "https://espace-famille.pages.dev";

// ——— Base D1 simulée ———
function valeursSQL(valeurs) {
  return valeurs.map(v => v === undefined ? null : typeof v === "boolean" ? Number(v) : v);
}
function simple(ligne) { return ligne == null ? null : { ...ligne }; }

export function baseD1() {
  const sqlite = new DatabaseSync(":memory:");
  function instruction(sql, valeurs) {
    return {
      bind: (...v) => instruction(sql, v),
      async first(colonne) {
        const ligne = simple(sqlite.prepare(sql).get(...valeursSQL(valeurs)));
        return ligne && colonne ? ligne[colonne] : ligne;
      },
      async all() {
        return { success: true, meta: {}, results: sqlite.prepare(sql).all(...valeursSQL(valeurs)).map(simple) };
      },
      async run() {
        const info = sqlite.prepare(sql).run(...valeursSQL(valeurs));
        return { success: true, meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
      }
    };
  }
  return {
    prepare: sql => instruction(sql, []),
    // Comme D1 : tout ou rien
    async batch(instructions) {
      sqlite.exec("BEGIN");
      try {
        const resultats = [];
        for (const i of instructions) resultats.push(await i.run());
        sqlite.exec("COMMIT");
        return resultats;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
    async exec(sql) { sqlite.exec(sql); return { count: 1 }; },
    sqlite
  };
}

// ——— Jetons Cloudflare Access ———
const base64url = octets => Buffer.from(octets).toString("base64url");
const texteBase64 = objet => base64url(new TextEncoder().encode(JSON.stringify(objet)));

async function paireRSA() {
  return crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
}

const CLES = await paireRSA();
const AUTRES_CLES = await paireRSA();   // pour fabriquer des signatures invalides
export const JWK = { ...(await crypto.subtle.exportKey("jwk", CLES.publicKey)), kid: "cle-essai", alg: "RS256", use: "sig" };

export async function jeton(email, options = {}) {
  const maintenant = Math.floor(Date.now() / 1000);
  const entete = { alg: "RS256", kid: "cle-essai", typ: "JWT", ...(options.entete || {}) };
  const charge = {
    iss: DOMAINE, aud: [AUDIENCE], sub: "sujet-" + email, email,
    iat: maintenant - 60, exp: maintenant + 3600, ...(options.charge || {})
  };
  const message = texteBase64(entete) + "." + texteBase64(charge);
  const cle = options.autreCle ? AUTRES_CLES.privateKey : CLES.privateKey;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cle, new TextEncoder().encode(message));
  return message + "." + base64url(new Uint8Array(signature));
}

// ——— Faux réseau ———
// cloudflare : fonction (url, options) → { statut, json } pour simuler l'API Cloudflare dans un essai.
export const reseau = { appels: [], cloudflare: null, certsEnPanne: new Set() };
globalThis.fetch = async (adresse, options = {}) => {
  const url = String(adresse);
  reseau.appels.push({ url, methode: options.method || "GET", corps: options.body ? String(options.body) : "" });
  if (url.endsWith("/cdn-cgi/access/certs")) {
    if (reseau.certsEnPanne.has(new URL(url).origin)) throw new Error("réseau coupé (essai)");
    return Response.json({ keys: [JWK], public_cert: {}, public_certs: [] });
  }
  if (url.startsWith("https://api.cloudflare.com/") && reseau.cloudflare) {
    const { statut = 200, json } = await reseau.cloudflare(url, options);
    return Response.json(json, { status: statut });
  }
  throw new Error("Appel réseau inattendu pendant les essais : " + url);
};

// ——— Environnement et appels ———
export function environnement(supplement = {}) {
  return { ACCESS_TEAM_DOMAIN: DOMAINE, ACCESS_AUDIENCE: AUDIENCE, RESPONSABLES: ADMIN, CORRECTIONS: baseD1(), ...supplement };
}

// Appelle une fonction Pages comme Cloudflare le ferait. email : personne connectée (jeton Access valide).
export async function appeler(fonction, { url, methode = "GET", email, jetonBrut, cookie, corps, entetes = {}, params = {}, env }) {
  const h = new Headers(entetes);
  if (email) h.set("Cf-Access-Jwt-Assertion", await jeton(email));
  if (jetonBrut) h.set("Cf-Access-Jwt-Assertion", jetonBrut);
  if (cookie) h.set("Cookie", cookie);
  let body;
  if (corps !== undefined) {
    body = typeof corps === "string" ? corps : JSON.stringify(corps);
    if (!h.has("Content-Type")) h.set("Content-Type", "application/json");
  }
  const request = new Request(url, { method: methode, headers: h, body });
  let suivant = false;
  const next = async () => {
    suivant = true;
    return new Response("contenu statique", { headers: { "Cache-Control": "public, max-age=3600" } });
  };
  const reponse = await fonction({ request, env, params, next });
  const texte = await reponse.text();
  let json = null;
  try { json = JSON.parse(texte); } catch { /* pas du JSON */ }
  return { statut: reponse.status, entetes: reponse.headers, texte, json, suivant };
}
