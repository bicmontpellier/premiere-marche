/*
  Chiffre l'annuaire de la promo en cours, après la construction du site.

  Source (jamais publiée) : <dossier contacts>/<promo_en_cours>/projets.yml + fichiers/
    dossier contacts = $CONTACTS_DIR, sinon ./contacts (déploiement), sinon ../premiere-marche-contacts (poste local)
  Mot de passe : $ANNUAIRE_MOT_DE_PASSE (secret GitHub du dépôt public).

  Sortie dans _site/annuaire-chiffre/ (la page _site/annuaire/ reste celle d'Eleventy) :
    donnees.json  annuaire chiffré (projets, contacts, images intégrées)
    <hasard>.json un fichier chiffré par PDF, au nom aléatoire
  Chiffrement : AES-256-GCM, clé dérivée du mot de passe par PBKDF2-SHA256 (310 000 itérations).
*/
import fs from "node:fs";
import path from "node:path";
import { webcrypto as crypto } from "node:crypto";
import yaml from "js-yaml";

const ITER = 310000;
const SORTIE = "_site/annuaire-chiffre";
const site = JSON.parse(fs.readFileSync("src/_data/site.json", "utf8"));
const promo = site.promo_en_cours;

const candidats = [process.env.CONTACTS_DIR, "contacts", "../premiere-marche-contacts"].filter(Boolean);
const racine = candidats.find((d) => fs.existsSync(path.join(d, promo, "projets.yml")));

fs.rmSync(SORTIE, { recursive: true, force: true });
fs.mkdirSync(SORTIE, { recursive: true });

if (!racine) {
  fs.writeFileSync(path.join(SORTIE, "donnees.json"), JSON.stringify({ absent: true }));
  console.log(`[annuaire] Aucun annuaire pour la promo « ${promo} » : page affichée comme « bientôt disponible ».`);
  process.exit(0);
}

let mdp = process.env.ANNUAIRE_MOT_DE_PASSE;
if (!mdp) {
  if (process.env.CI) {
    console.error("[annuaire] Secret ANNUAIRE_MOT_DE_PASSE absent : publication arrêtée pour ne pas exposer un annuaire avec un mot de passe par défaut.");
    process.exit(1);
  }
  mdp = "demo";
  console.warn("[annuaire] Pas de mot de passe fourni : mot de passe de test « demo » (poste local uniquement).");
}

const b64 = (buf) => Buffer.from(buf).toString("base64");
const sel = crypto.getRandomValues(new Uint8Array(16));
const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(mdp), "PBKDF2", false, ["deriveKey"]);
const cle = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: sel, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
const chiffrer = async (octets) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cle, octets);
  return { iv: b64(iv), data: b64(data) };
};

const dossier = path.join(racine, promo);
const fichiers = path.join(dossier, "fichiers");
const types = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".gif": "image/gif" };
const lire = (nom) => {
  const f = path.join(fichiers, path.basename(String(nom)));
  if (!fs.existsSync(f)) { console.warn(`[annuaire] Fichier manquant ignoré : ${nom}`); return null; }
  return fs.readFileSync(f);
};

const src = yaml.load(fs.readFileSync(path.join(dossier, "projets.yml"), "utf8"), { schema: yaml.FAILSAFE_SCHEMA }) || {}; // tout en texte : 0612... garde son 0
const projets = [];
let nbDocs = 0;
for (const p of src.projets || []) {
  const images = [];
  for (const nom of p.images || []) {
    const o = lire(nom);
    const t = types[path.extname(nom).toLowerCase()];
    if (o && t) images.push(`data:${t};base64,${b64(o)}`);
  }
  const documents = [];
  for (const d of p.documents || []) {
    const o = lire(d.fichier);
    if (!o) continue;
    const id = b64(crypto.getRandomValues(new Uint8Array(12))).replace(/[+/=]/g, "").slice(0, 16);
    const c = await chiffrer(o);
    fs.writeFileSync(path.join(SORTIE, id + ".json"), JSON.stringify(c));
    documents.push({ titre: d.titre || d.fichier, nom: path.basename(d.fichier), id });
    nbDocs++;
  }
  projets.push({
    nom: p.nom, porteurs: p.porteurs || "", pitch: String(p.pitch || "").trim(), site: p.site || "",
    contacts: (p.contacts || []).map((c) => ({ nom: c.nom || "", tel: c.tel ? String(c.tel) : "", email: c.email || "", linkedin: c.linkedin || "" })),
    images, documents,
  });
}

const charge = await chiffrer(new TextEncoder().encode(JSON.stringify({ promo, projets })));
fs.writeFileSync(path.join(SORTIE, "donnees.json"), JSON.stringify({ v: 1, iter: ITER, sel: b64(sel), ...charge }));
console.log(`[annuaire] ${projets.length} projets et ${nbDocs} documents chiffrés pour la promo « ${promo} ».`);
