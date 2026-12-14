/* Annuaire : déchiffrement dans le navigateur avec le mot de passe de la promo (AES-256-GCM, clé PBKDF2).
   La clé est gardée le temps de la session de navigation, pour ne pas ressaisir le mot de passe à chaque page. */
(function () {
  var A = window.ANNUAIRE, form = document.getElementById("verrou"), msg = document.getElementById("verrou-msg");
  var zone = document.getElementById("annuaire"), liste = document.getElementById("projets");
  var MEMO = "pm-annuaire-cle";
  var enveloppe = null, cle = null;
  if (!window.crypto || !crypto.subtle) { msg.textContent = "Votre navigateur ne permet pas de déchiffrer l'annuaire. Essayez un navigateur récent."; msg.className = "verrou-msg erreur"; return; }

  var bin = function (b64) { var s = atob(b64), o = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; };
  var b64 = function (buf) { var o = new Uint8Array(buf), s = ""; for (var i = 0; i < o.length; i++) s += String.fromCharCode(o[i]); return btoa(s); };
  var memo = { lire: function () { try { return sessionStorage.getItem(MEMO); } catch (e) { return null; } },
    ecrire: function (v) { try { v ? sessionStorage.setItem(MEMO, v) : sessionStorage.removeItem(MEMO); } catch (e) {} } };

  function charger() {
    if (enveloppe) return Promise.resolve(enveloppe);
    return fetch(A.donnees, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error("reseau"); return r.json(); })
      .then(function (j) { enveloppe = j; return j; });
  }
  function deriver(mdp, env) {
    return crypto.subtle.importKey("raw", new TextEncoder().encode(mdp), "PBKDF2", false, ["deriveKey"]).then(function (base) {
      return crypto.subtle.deriveKey({ name: "PBKDF2", salt: bin(env.sel), iterations: env.iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
    });
  }
  function dechiffrer(k, bloc) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: bin(bloc.iv) }, k, bin(bloc.data)); }

  function ouvrir(k, env) {
    return dechiffrer(k, env).then(function (clair) {
      cle = k;
      var d = JSON.parse(new TextDecoder().decode(clair));
      afficher(d.projets || []);
      crypto.subtle.exportKey("raw", k).then(function (raw) { memo.ecrire(b64(raw)); });
      form.hidden = true; zone.hidden = false;
    });
  }

  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function lien(href, txt, ext) { var a = el("a", null, txt); a.href = href; if (ext) { a.target = "_blank"; a.rel = "noopener"; } return a; }
  function initiales(nom) { return (nom || "?").replace(/[^A-Za-zÀ-ÿ0-9 ]/g, " ").trim().split(/\s+/).slice(0, 2).map(function (m) { return m[0]; }).join("").toUpperCase(); }

  function afficher(projets) {
    liste.textContent = "";
    document.getElementById("annuaire-compte").textContent = projets.length + " projets dans la promo";
    projets.forEach(function (p) {
      var li = el("li", "projet");
      li.dataset.cherche = [p.nom, p.porteurs, p.pitch].concat((p.contacts || []).map(function (c) { return c.nom; })).join(" ").toLowerCase();
      var tete = el("div", "projet-tete");
      if (p.images && p.images[0]) { var img = el("img", "projet-logo"); img.src = p.images[0]; img.alt = "Logo " + p.nom; tete.appendChild(img); }
      else tete.appendChild(el("span", "projet-logo vide", initiales(p.nom)));
      var t = el("div"); t.appendChild(el("h2", null, p.nom)); t.appendChild(el("p", "projet-porteurs", p.porteurs)); tete.appendChild(t);
      li.appendChild(tete);

      if (p.pitch) {
        var pitch = el("div", "projet-pitch");
        p.pitch.split(/\n\s*\n/).forEach(function (para) { pitch.appendChild(el("p", null, para)); });
        li.appendChild(pitch);
        if (p.pitch.length > 330) {
          var plus = el("button", "projet-plus", "Lire la suite"); plus.type = "button";
          plus.onclick = function () { var o = pitch.classList.toggle("ouvert"); plus.textContent = o ? "Réduire" : "Lire la suite"; };
          li.appendChild(plus);
        }
      }
      if (p.images && p.images.length > 1) {
        var media = el("div", "projet-media");
        p.images.slice(1).forEach(function (src) { var i = el("img"); i.src = src; i.alt = ""; i.loading = "lazy"; media.appendChild(i); });
        li.appendChild(media);
      }
      if (p.documents && p.documents.length) {
        var docs = el("div", "projet-docs");
        p.documents.forEach(function (d) {
          var b = el("button", null, "↓ " + d.titre); b.type = "button";
          b.onclick = function () { telecharger(d, b); };
          docs.appendChild(b);
        });
        li.appendChild(docs);
      }
      var co = el("ul", "projet-co");
      (p.contacts || []).forEach(function (c) {
        var l = el("li");
        if (c.nom) l.appendChild(el("b", null, c.nom));
        var ls = el("span", "liens");
        if (c.tel) ls.appendChild(lien("tel:" + c.tel.replace(/[^\d+]/g, ""), c.tel));
        if (c.email) ls.appendChild(lien("mailto:" + c.email, c.email));
        if (c.linkedin) ls.appendChild(lien(c.linkedin, "LinkedIn", true));
        l.appendChild(ls); co.appendChild(l);
      });
      if (p.site) { var l2 = el("li"); l2.appendChild(lien(p.site, "Page de l'entreprise", true)); co.appendChild(l2); }
      if (co.children.length) li.appendChild(co);
      liste.appendChild(li);
    });
  }

  function telecharger(d, bouton) {
    var t = bouton.textContent; bouton.textContent = "Déchiffrement…"; bouton.disabled = true;
    fetch(A.fichiers + d.id + ".json").then(function (r) { return r.json(); })
      .then(function (bloc) { return dechiffrer(cle, bloc); })
      .then(function (clair) {
        var url = URL.createObjectURL(new Blob([clair], { type: "application/pdf" }));
        var a = document.createElement("a"); a.href = url; a.download = d.nom; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      })
      .catch(function () { alerteDoc(bouton); })
      .then(function () { bouton.textContent = t; bouton.disabled = false; });
  }
  function alerteDoc(b) { b.insertAdjacentText("afterend", " Document indisponible."); }

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var mdp = form.mdp.value;
    msg.className = "verrou-msg"; msg.textContent = "Déchiffrement en cours…";
    charger().then(function (env) {
      if (env.absent) { msg.textContent = "L'annuaire de cette promo n'est pas encore disponible."; return; }
      return deriver(mdp, env).then(function (k) { return ouvrir(k, env); }).then(function () { msg.textContent = ""; form.mdp.value = ""; });
    }).catch(function (e) {
      msg.className = "verrou-msg erreur";
      msg.textContent = e && e.message === "reseau" ? "Annuaire injoignable, vérifiez votre connexion." : "Mot de passe incorrect.";
    });
  });

  document.getElementById("annuaire-filtre").addEventListener("input", function (e) {
    var q = e.target.value.trim().toLowerCase();
    [].forEach.call(liste.children, function (li) { li.hidden = q && li.dataset.cherche.indexOf(q) < 0; });
  });
  document.getElementById("verrouiller").addEventListener("click", function () { memo.ecrire(null); location.reload(); });

  // Pas encore d'annuaire pour cette promo : on le dit sans afficher le formulaire
  charger().then(function (env) {
    if (env.absent) { form.hidden = true; document.getElementById("annuaire-absent").hidden = false; }
  }).catch(function () {});

  // Déjà déverrouillé pendant cette session ?
  var garde = memo.lire();
  if (garde) {
    charger().then(function (env) {
      if (env.absent) return;
      return crypto.subtle.importKey("raw", bin(garde), "AES-GCM", true, ["decrypt"]).then(function (k) { return ouvrir(k, env); });
    }).catch(function () { memo.ecrire(null); });
  }
})();
