// Films rangés dans Cloudflare R2 (liaison FILMS du projet Pages espace-famille).
// Une clé est un nom de fichier simple, sans dossier : VHS001-S001.mp4, VHS001-S001.jpg…

export const CLE_FILM = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.(mp4|m4v|jpg|jpeg|vtt)$/;

export const TYPES_FILM = {
  mp4: "video/mp4", m4v: "video/mp4", jpg: "image/jpeg", jpeg: "image/jpeg", vtt: "text/vtt; charset=utf-8"
};

export function typeFilm(cle) {
  return TYPES_FILM[String(cle).split(".").pop().toLowerCase()] || "application/octet-stream";
}

// Nom donné par le kit de la vidéothèque (VHS001-M001-S001_00-00-00_00-03-49.mp4) → clé R2 (VHS001-S001.mp4).
export function cleDepuisNom(nom) {
  const m = /^((?:VHS|VHSC|DVD|CD|DV|NUM|8MM)\d{3}|(?:HI8|V8|D8|S8|8MM)-\d{3})-M\d{3}-(S\d{3})_[\d-]+_[\d-]+\.(mp4|jpg)$/i.exec(nom);
  return m ? `${m[1].toUpperCase()}-${m[2].toUpperCase()}.${m[3].toLowerCase()}` : nom;
}
