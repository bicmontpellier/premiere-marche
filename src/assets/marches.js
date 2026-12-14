/* Escalier : marque les marches gravies, la marche du jour ou la prochaine, et place le grimpeur.
   Pour prévisualiser à une autre date : ajouter ?date=2026-10-21 (ou #date-2026-10-21) à l'adresse. */
(function () {
  var h = location.hash.match(/^#date-(\d{4}-\d{2}-\d{2})$/);
  var p = h ? h[1] : new URLSearchParams(location.search).get("date");
  var auj = /^\d{4}-\d{2}-\d{2}$/.test(p || "") ? p : (function () {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  })();
  var jour = function (s) { return (s || "").slice(0, 10); };
  var etat = function (debut) { var j = jour(debut); return j < auj ? "gravie" : j === auj ? "aujourdhui" : "avenir"; };
  var libelles = { gravie: "Gravie", aujourdhui: "Aujourd'hui", prochaine: "Prochaine" };
  var grimpeur = '<svg class="grimpeur" viewBox="0 0 30 44" aria-hidden="true"><circle cx="16" cy="6" r="5" fill="currentColor"/>' +
    '<path d="M15 12l-3 13 6 6-2 12M12 25l-8 6 0 8M14 15l9 4 4-6M14 15l-7 3-2 6" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // Escalier de l'accueil
  var marches = [].slice.call(document.querySelectorAll(".escalier .marche"));
  if (marches.length) {
    var prochaine = null;
    marches.forEach(function (li) {
      var e = etat(li.dataset.debut);
      if (e !== "gravie" && !prochaine) { prochaine = li; if (e === "avenir") e = "prochaine"; }
      li.classList.add(e);
      var badge = li.querySelector(".marche-etat");
      if (badge && libelles[e]) badge.textContent = libelles[e];
    });
    var sommet = marches[marches.length - 1];
    // Le grimpeur se tient sur la dernière marche gravie, au pied de la prochaine (rien avant le départ)
    var hote = prochaine ? prochaine.previousElementSibling : sommet;
    if (hote) hote.insertAdjacentHTML("beforeend", grimpeur);
    if (!prochaine) sommet.querySelector(".marche-etat").textContent = "Sommet !";
    // Petit écran : l'escalier défile de côté, on l'ouvre sur la marche en cours
    var ol = marches[0].parentNode, vue = prochaine || sommet;
    if (ol.scrollWidth > ol.clientWidth) ol.scrollLeft = Math.max(0, vue.offsetLeft - ol.offsetLeft - ol.clientWidth / 2 + vue.offsetWidth / 2);

    // Paliers (événements hors programme) : même logique de date, sans grimpeur
    var paliers = [].slice.call(document.querySelectorAll(".escalier .palier"));
    var palierSuivant = null;
    paliers.forEach(function (li) {
      var e = etat(li.dataset.debut);
      li.classList.add(e);
      if (e !== "gravie" && !palierSuivant) palierSuivant = li;
    });

    var bloc = document.getElementById("prochaine");
    if (bloc && prochaine) {
      var auJour = prochaine.classList.contains("aujourdhui");
      bloc.querySelector(".prochaine-label").textContent = auJour ? "Aujourd'hui" : (prochaine === marches[0] ? "Premier rendez-vous" : "Prochaine marche");
      bloc.querySelector(".prochaine-date").textContent = prochaine.dataset.quand;
      bloc.querySelector(".prochaine-titre").textContent = prochaine.dataset.titre;
      bloc.querySelector(".prochaine-anime").textContent = prochaine.dataset.anime ? "Animé par " + prochaine.dataset.anime : "";
      var prepa = prochaine.dataset.prepa, outils = prochaine.dataset.outils;
      bloc.querySelector(".prochaine-prepa").textContent = prepa ? "À préparer : " + prepa + (outils ? " (ressources et liens sur la page de la séance)" : "")
        : outils ? "Ressources et liens à consulter sur la page de la séance" : "";
      bloc.querySelector(".prochaine-carte").href = prochaine.dataset.url;
      // Un événement hors programme tombe avant la prochaine marche : on le signale en second
      if (palierSuivant && jour(palierSuivant.dataset.debut) < jour(prochaine.dataset.debut))
        bloc.querySelector(".prochaine-aussi").textContent = "À noter aussi : " + palierSuivant.dataset.titre + ", " + palierSuivant.dataset.quand;
      bloc.hidden = false;
    }
  }

  // Page d'une séance
  var seance = document.querySelector(".seance[data-debut]");
  if (seance) {
    var fin = jour(seance.dataset.fin), e = etat(seance.dataset.debut), txt;
    if (fin && e === "gravie" && auj <= fin) { e = "aujourdhui"; txt = "En cours"; }
    seance.classList.add(e);
    var b = seance.querySelector(".marche-etat");
    if (b) b.textContent = txt || (e === "gravie" ? "Passée" : e === "aujourdhui" ? "Aujourd'hui" : "À venir");
  }
})();
