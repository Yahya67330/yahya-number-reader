/* fixes.js — add-on for index.html (loaded last, after decoder.js)
   1) Football: loads the day's matches automatically (all leagues) and runs the reading.
   2) Horses: loads today's races automatically, selects the Quinté+ when flagged, builds the order.
   3) Real error messages instead of the generic "Could not load ..." text.
   It only uses functions that already exist in index.html and changes nothing else. */
(function () {
  "use strict";
  var el = function (id) { return document.getElementById(id); };
  var must = ["keys", "loadLocalFixtureSources", "runFootball", "runHorses", "fillC3"];
  for (var i = 0; i < must.length; i++) {
    try { if (typeof eval(must[i]) === "undefined") return; } catch (e) { return; }
  }
  var safe = function (s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  };
  var FR = function () { return document.documentElement.lang === "fr"; };
  var L = function (en, fr) { return FR() ? fr : en; };
  var why = function (e) { return (e && e.message) ? e.message : String(e); };
  var leagueName = function (code) {
    try { var f = LGS.filter(function (l) { return l[0] === code; })[0]; if (f) return f[1]; } catch (e) {}
    return code;
  };

  async function autoFootball(run) {
    var st = el("ldfs");
    st.textContent = L("Loading matches…", "Chargement des matchs…");
    try {
      var src = await loadLocalFixtureSources();
      var d = keys().d, lg = el("lg").value || "all", all = src.matches || [];
      var day = all.filter(function (x) { return x.date === d && x.st !== "off" && US.indexOf(x.lg) < 0; });
      var m = day.filter(function (x) { return lg === "all" || x.lg === lg; })
                 .sort(function (a, b) { return String(a.t || "").localeCompare(String(b.t || "")); });
      if (!m.length) {
        var by = {};
        day.forEach(function (x) { by[x.lg] = (by[x.lg] || 0) + 1; });
        var names = Object.keys(by).map(function (k) { return leagueName(k) + " (" + by[k] + ")"; });
        if (lg !== "all" && names.length) {
          st.textContent = L("No match in this league on " + d + ". Leagues with matches that day: " + names.join(", ") + ". Choose “All leagues” to load them all.", "Aucun match dans cette ligue le " + d + ". Ligues avec des matchs ce jour-là : " + names.join(", ") + ". Choisissez « Toutes les ligues » pour tout charger.");
        } else {
          var later = all.filter(function (x) { return x.date > d && x.st !== "off" && US.indexOf(x.lg) < 0; })
                         .map(function (x) { return x.date; }).sort()[0];
          st.textContent = L("No football match on " + d + " in the local files (" + all.length + " matches)." + (later ? " Next date with matches: " + later + "." : ""), "Aucun match de football le " + d + " dans les fichiers locaux (" + all.length + " matchs)." + (later ? " Prochaine date avec des matchs : " + later + "." : ""));
        }
        return;
      }
      el("fin").value = m.map(function (x) { return x.h + " v " + x.a; }).join("\n");
      st.innerHTML = safe(L(m.length + " matches loaded for " + d + " (Paris time).", m.length + " matchs chargés pour le " + d + " (heure de Paris).")) + "<br>" +
        m.map(function (x) {
          return safe((x.t || "") + " " + x.h + " v " + x.a + (x.st === "post" ? " · " + x.hs + "–" + x.as : x.st === "in" ? L(" · live", " · en cours") : ""));
        }).join("<br>") +
        (src.openLigaError ? "<br>OpenLigaDB: " + safe(src.openLigaError) : "");
      if (run) runFootball();
    } catch (e) {
      st.textContent = L("Could not load the local match files: ", "Impossible de charger les fichiers de matchs locaux : ") + why(e);
    }
  }

  async function autoRaces(run) {
    var st = el("ldhs");
    st.textContent = L("Loading races…", "Chargement des courses…");
    try {
      var r = await fetch("races.json?" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error("races.json: HTTP " + r.status);
      var j = await r.json(), days = j.days || {}, d = keys().d, day = days[d];
      if (!day || !(day.reunions || []).length) {
        st.textContent = L("No races for " + d + " in races.json. Dates available: " + (Object.keys(days).sort().join(", ") || "none") + ".", "Aucune course le " + d + " dans races.json. Dates disponibles : " + (Object.keys(days).sort().join(", ") || "aucune") + ".");
        return;
      }
      RU = day.reunions;
      el("rnsel").innerHTML = RU.map(function (u, i) {
        return '<option value="' + i + '">' + safe("R" + u.num + " · " + u.hip + " (" + (u.pays || "") + ") · " + u.courses.length + L(" races", " courses") +
          (u.courses.some(function (c) { return c.quinte; }) ? " · ★ Quinté+" : "")) + "</option>";
      }).join("");
      var qi = RU.findIndex(function (u) { return u.courses.some(function (c) { return c.quinte; }); });
      if (qi >= 0) el("rnsel").value = String(qi);
      el("rcbox").classList.remove("hide");
      fillC3();
      if (run) runHorses();
    } catch (e) {
      st.textContent = L("Could not load races.json: ", "Impossible de charger races.json : ") + why(e);
    }
  }

  el("ldf").onclick = function () { autoFootball(true); };
  el("ldh").onclick = function () { autoRaces(true); };
  el("lg").addEventListener("change", function () { autoFootball(true); });
  el("date").addEventListener("change", function () { autoFootball(true); autoRaces(true); });
  el("lg").value = "all";
  autoFootball(true);
  autoRaces(true);
})();
