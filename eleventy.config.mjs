import fs from "node:fs";
import yaml from "js-yaml";
import markdownIt from "markdown-it";
import { EleventyHtmlBasePlugin } from "@11ty/eleventy";

/*
  Une promo = un fichier src/promos/<id>.yml (+ sa bannière dans src/promos/img/).
  Seule la promo choisie dans src/_data/site.json (« promo_en_cours ») est lue et publiée :
  les autres restent dans le dépôt et n'apparaissent jamais dans le site construit.
*/
const site = JSON.parse(fs.readFileSync("src/_data/site.json", "utf8"));
const fichierPromo = `src/promos/${site.promo_en_cours}.yml`;
if (!fs.existsSync(fichierPromo)) throw new Error(`Promo en cours introuvable : ${fichierPromo}`);
// Schéma « failsafe » : tout est lu comme du texte (dates et numéros de téléphone gardés tels quels).
const brute = yaml.load(fs.readFileSync(fichierPromo, "utf8"), { schema: yaml.FAILSAFE_SCHEMA }) || {};

const md = markdownIt({ html: true, linkify: true, typographer: false });
// Liens externes : nouvel onglet
const defLien = md.renderer.rules.link_open || ((t, i, o, e, s) => s.renderToken(t, i, o));
md.renderer.rules.link_open = (t, i, o, e, s) => {
  if (/^https?:/.test(t[i].attrGet("href") || "")) { t[i].attrSet("target", "_blank"); t[i].attrSet("rel", "noopener"); }
  return defLien(t, i, o, e, s);
};
/* Encadré : une citation qui commence par **Important** */
md.core.ruler.push("encadres", (state) => {
  const tk = state.tokens;
  for (let i = 0; i < tk.length; i++) {
    if (tk[i].type !== "blockquote_open") continue;
    if (!(tk[i + 2]?.type === "inline" && /^\*\*Important/.test(tk[i + 2].content))) continue;
    tk[i].tag = "aside"; tk[i].attrSet("class", "encadre");
    for (let j = i + 1, d = 1; j < tk.length; j++) {
      if (tk[j].type === "blockquote_open") d++;
      if (tk[j].type === "blockquote_close" && --d === 0) { tk[j].tag = "aside"; break; }
    }
  }
});

const slug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");

// Dates saisies en heure de Montpellier (« 2026-10-08T09:30 ») : formatées telles quelles, sans décalage de fuseau.
const enDate = (s) => (s ? new Date((s.length === 10 ? s + "T00:00" : s) + ":00Z") : null);
const fmt = (s, opts) => (s ? new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", ...opts }).format(enDate(s)) : "");
const heure = (s) => (s && s.length > 10 ? s.slice(11, 16).replace(":", "h") : "");

const jourDe = (d) => String(d || "").slice(0, 10);
// Promo en cours, préparée pour les gabarits
const seances = (brute.seances || [])
  .map((s) => ({ ...s, intervenants: s.intervenants || [], type: s.type || "marche" }))
  .sort((a, b) => String(a.debut).localeCompare(String(b.debut)));
const marches = seances.filter((s) => s.type === "marche");
const vus = new Set();
seances.forEach((s) => {
  let id = slug(s.titre_court || s.titre) || "seance";
  while (vus.has(id)) id += "-bis";
  vus.add(id);
  s.id = id;
  s.rang = marches.indexOf(s) + 1; // 0 si ce n'est pas une marche
});
// Escalier : les marches, et entre elles les paliers (événements hors programme), dans l'ordre des dates.
// Un palier se tient à la hauteur de la marche qui le précède. Un événement après la finale rejoint « Et après ».
const finale = marches.length ? jourDe(marches[marches.length - 1].debut) : "";
const etages = [];
const apres = seances.filter((s) => s.type === "apres");
let niveau = 0;
seances.forEach((s) => {
  s.facultatif = String(s.facultatif) === "true";
  if (s.type === "marche") { niveau = s.rang - 1; etages.push({ s, palier: false, niveau }); }
  else if (s.type === "evenement") {
    if (finale && jourDe(s.debut) > finale) apres.push(s);
    else etages.push({ s, palier: true, niveau });
  }
});
const promo = {
  id: site.promo_en_cours,
  ...brute,
  seances,
  marches,
  etages,
  continues: seances.filter((s) => s.type === "continu"),
  apres: apres.sort((a, b) => String(a.debut).localeCompare(String(b.debut))),
  // Équipe affichée sur l'accueil : celle choisie dans la promo, sinon toute l'équipe
  equipe: brute.equipe && brute.equipe.length ? site.equipe.filter((e) => brute.equipe.includes(e.nom)) : site.equipe,
  banniere: brute.banniere ? `/assets/promo/${brute.banniere.split("/").pop()}` : "",
};

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(EleventyHtmlBasePlugin); // préfixe GitHub Pages ajouté à tous les liens
  eleventyConfig.setLibrary("md", md);
  eleventyConfig.addGlobalData("promo", promo);
  eleventyConfig.addPassthroughCopy("src/assets");
  eleventyConfig.addPassthroughCopy("src/admin");
  if (brute.banniere) {
    const nom = brute.banniere.split("/").pop();
    eleventyConfig.addPassthroughCopy({ [`src/promos/img/${nom}`]: `assets/promo/${nom}` });
  }
  eleventyConfig.ignores.add("src/promos/**");

  eleventyConfig.addFilter("md", (s) => (s ? md.render(String(s)) : ""));
  // Texte brut d'un champ Markdown (pour les résumés sur l'accueil)
  eleventyConfig.addFilter("texte", (s) => (s ? md.render(String(s)).replace(/<\/li>/g, " · ").replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").replace(/\s*·\s*$/, "").replace(/\s+([,.])/g, "$1").trim() : ""));
  eleventyConfig.addFilter("jour", (s) => fmt(s, { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
  eleventyConfig.addFilter("jourLong", (s) => fmt(s, { day: "numeric", month: "long", year: "numeric" }));
  eleventyConfig.addFilter("jourMois", (s) => fmt(s, { day: "numeric", month: "long" }));
  eleventyConfig.addFilter("jourMarche", (s) => fmt(s, { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, ""));
  eleventyConfig.addFilter("jourCourt", (s) => fmt(s, { day: "numeric", month: "short" }).replace(".", ""));
  eleventyConfig.addFilter("jourNum", (s) => fmt(s, { day: "2-digit" }));
  eleventyConfig.addFilter("mois", (s) => fmt(s, { month: "short" }).replace(".", ""));
  eleventyConfig.addFilter("heure", heure);
  eleventyConfig.addFilter("deux", (n) => String(n).padStart(2, "0"));
  eleventyConfig.addFilter("intervenant", (code) => {
    const a = (brute.animateurs || []).find((e) => e.code === code);
    if (a) return a.nom;
    const p = [...site.equipe, ...(site.intervenants_bic || [])].find((e) => e.initiales && e.initiales === code);
    return p ? p.nom : code;
  });
  eleventyConfig.addFilter("tel", (s) => "tel:" + String(s).replace(/[^\d+]/g, ""));

  eleventyConfig.addCollection("pages", (api) =>
    api.getFilteredByGlob("src/pages/*.md").sort((a, b) => (a.data.ordre ?? 99) - (b.data.ordre ?? 99)));

  return {
    dir: { input: "src", includes: "_includes", data: "_data", output: "_site" },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    // Adresse GitHub Pages : https://bicmontpellier.github.io/premiere-marche/
    pathPrefix: process.env.PATH_PREFIX || "/premiere-marche/",
  };
}
