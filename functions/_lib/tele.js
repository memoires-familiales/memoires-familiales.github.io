// Liens « télé » (7/12/2026) : regarder un film de l'espace famille sur la télévision, par AirPlay
// (Apple TV, télévision compatible) ou Chromecast. C'est la télévision qui lit alors le film, elle-même,
// sans le cookie de Cloudflare Access : le lien protégé /prive/videos/ lui est refusé.
// La page demande donc, pour la famille connectée (/api/tele), un lien daté et signé :
//   /tele/<clé>?e=<expiration en secondes>&s=<signature>
// La signature (HMAC-SHA256) couvre la clé du film et l'expiration ; le secret CLE_TELE (au moins
// 32 caractères) est une variable chiffrée du projet Pages, que le code ne contient jamais.
// Sans ce secret, aucun lien n'est fabriqué et le bouton « Regarder sur la télé » n'apparaît pas.
// Cloudflare Access doit laisser passer /tele/* (application « Bypass » sur ce seul chemin) : la
// signature est alors la seule clé, valable DUREE_TELE pour un seul film.

export const DUREE_TELE = 12 * 3600;     // une soirée, et la télévision relit le film par morceaux
const MARGE_HORLOGE = 300;
const encodeur = new TextEncoder();

function base64url(octets) {
  let binaire = "";
  for (const o of octets) binaire += String.fromCharCode(o);
  return btoa(binaire).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function depuisBase64url(texte) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(texte)) return null;   // 32 octets de HMAC-SHA256
  const base64 = texte.replace(/-/g, "+").replace(/_/g, "/") + "=";
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
}

export function secretTele(env) {
  const secret = String((env && env.CLE_TELE) || "");
  return secret.length >= 32 ? secret : "";
}

function cleHMAC(secret) {
  return crypto.subtle.importKey("raw", encodeur.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
const message = (cleFilm, expire) => encodeur.encode("tele|" + cleFilm + "|" + expire);

// Lien pour un film, ou null si le secret manque. maintenant : millisecondes (Date.now()).
export async function lienTele(cleFilm, env, maintenant = Date.now()) {
  const secret = secretTele(env);
  if (!secret) return null;
  const expire = Math.floor(maintenant / 1000) + DUREE_TELE;
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await cleHMAC(secret), message(cleFilm, expire)));
  return { lien: "/tele/" + cleFilm + "?e=" + expire + "&s=" + base64url(signature), expire };
}

// Clé de lecture d'une télé connectée (Samsung : son lecteur demande sons et films sans le cookie de la télé).
// « <numéro de la télé>.<expiration>.<signature> », valable DUREE_TELE. La télé est en plus vérifiée à chaque
// demande (functions/_lib/televiseurs.js) : retirée, sa clé ne sert plus à rien.
const messageLecture = (id, expire) => encodeur.encode("lecture|" + id + "|" + expire);
export async function cleLecture(id, env, maintenant = Date.now()) {
  const secret = secretTele(env);
  if (!secret) return "";
  const expire = Math.floor(maintenant / 1000) + DUREE_TELE;
  return id + "." + expire + "." + base64url(new Uint8Array(await crypto.subtle.sign("HMAC", await cleHMAC(secret), messageLecture(id, expire))));
}
// Numéro de la télé, ou 0.
export async function teleDeLaCle(cle, env, maintenant = Date.now()) {
  const m = /^(\d{1,9})\.(\d{9,11})\.([A-Za-z0-9_-]{43})$/.exec(String(cle || "")), secret = secretTele(env), secondes = Math.floor(maintenant / 1000);
  if (!m || !secret || Number(m[2]) < secondes || Number(m[2]) > secondes + DUREE_TELE + MARGE_HORLOGE) return 0;
  return await crypto.subtle.verify("HMAC", await cleHMAC(secret), depuisBase64url(m[3]), messageLecture(m[1], m[2])) ? Number(m[1]) : 0;
}

// Vrai si la signature correspond au film et n'a pas expiré (comparaison à temps constant par WebCrypto).
export async function lienTeleValide(cleFilm, e, s, env, maintenant = Date.now()) {
  const secret = secretTele(env);
  const signature = depuisBase64url(String(s || ""));
  if (!secret || !signature || !/^\d{9,11}$/.test(String(e || ""))) return false;
  const expire = Number(e);
  const secondes = Math.floor(maintenant / 1000);
  if (expire < secondes || expire > secondes + DUREE_TELE + MARGE_HORLOGE) return false;
  return crypto.subtle.verify("HMAC", await cleHMAC(secret), signature, message(cleFilm, expire));
}
