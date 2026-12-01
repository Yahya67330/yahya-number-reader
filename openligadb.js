(function (root) {
  "use strict";

  const FEEDS = Object.freeze([
    { league: "dfb_pokal", shortcut: "dfb" },
    { league: "ucl", shortcut: "ucl" },
    { league: "uel", shortcut: "uel" },
    { league: "uecl", shortcut: "uecl" }
  ]);
  const dateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const timeFormatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  });

  function seasonForDate(date) {
    const value = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(value.getTime())) throw new TypeError("Enter a valid season date.");
    return String(value.getUTCFullYear() - (value.getUTCMonth() < 6 ? 1 : 0));
  }

  function feedsForSeason(season) {
    return FEEDS.map(feed => ({
      league: feed.league,
      shortcut: feed.league === "uel" || feed.league === "uecl" ? feed.shortcut + season : feed.shortcut,
      season
    }));
  }

  function normalizeTeamName(value) {
    return String(value || "")
      .replace(/ø/g, "o")
      .replace(/æ/g, "ae")
      .replace(/ß/g, "ss")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\brb\b/g, "red bull")
      .replace(/\b(?:1|fc|sc|sv|vfb|vfl|ac|as|cf|tsg|rsc|bsc|ssc|afc|fk)\b/g, " ")
      .replace(/\b(?:koeln|koln)\b/g, "cologne")
      .replace(/\b(?:muenchen|munchen)\b/g, "munich")
      .replace(/\b(?:kopenhagen|kobenhavn)\b/g, "copenhagen")
      .replace(/\bprag\b/g, "prague")
      .replace(/\bathen\b/g, "athens")
      .replace(/\brom\b/g, "roma")
      .replace(/\bnikosia\b/g, "nicosia")
      .replace(/\bpilsen\b/g, "plzen")
      .replace(/\bmailand\b/g, "milan")
      .replace(/\blissabon\b/g, "lisbon")
      .replace(/\brennais\b/g, "rennes")
      .replace(/\bbelgrad\b/g, "belgrade")
      .replace(/\bzska\b/g, "cska")
      .replace(/\b(?:almaty|tiflis|berlin|turin)\b/g, " ")
      .replace(/\bolympiakos\b/g, "olympiacos")
      .replace(/\bpsg\b/g, "paris saint germain")
      .replace(/\bbe[’']?er\b/g, "beer")
      .replace(/\broter stern\b/g, "red star")
      .replace(/\b(?:olympique|sporting|uniao|club|glasgow|istanbul|budapest|afc)\b/g, " ")
      .replace(/\b\d+\b/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  }

  function similarTeamName(first, second) {
    const a = normalizeTeamName(first).split(" ").filter(Boolean);
    const b = normalizeTeamName(second).split(" ").filter(Boolean);
    if (a.length < 2 || b.length < 2) return false;
    const aSet = new Set(a), bSet = new Set(b);
    const overlap = [...aSet].filter(token => bSet.has(token)).length;
    const union = new Set([...aSet, ...bSet]).size;
    return overlap > 0 && overlap / union >= 0.5;
  }

  function sameTeam(first, second) {
    const a = normalizeTeamName(first);
    const b = normalizeTeamName(second);
    return !!a && !!b && a === b;
  }

  function sameMatch(first, second) {
    if ((first.league || first.lg) !== (second.league || second.lg) || first.date !== second.date) return false;
    const firstHome = first.home || first.h, secondHome = second.home || second.h;
    const firstAway = first.away || first.a, secondAway = second.away || second.a;
    const sameKickoff = !!first.t && first.t === second.t;
    const homeMatches = sameTeam(firstHome, secondHome) || sameKickoff && similarTeamName(firstHome, secondHome);
    const awayMatches = sameTeam(firstAway, secondAway) || sameKickoff && similarTeamName(firstAway, secondAway);
    return homeMatches && awayMatches;
  }

  function mergeMatches(primary, secondary) {
    const merged = [];
    for (const match of [...(primary || []), ...(secondary || [])]) {
      const index = merged.findIndex(existing => sameMatch(existing, match));
      if (index < 0) {
        merged.push(match);
        continue;
      }
      const preferred = merged[index];
      const duplicate = match;
      const preferredHasScore = Number.isFinite(preferred.hs) && Number.isFinite(preferred.as);
      const duplicateHasScore = Number.isFinite(duplicate.hs) && Number.isFinite(duplicate.as);
      merged[index] = {
        ...preferred,
        st: preferred.st === "post" || duplicate.st === "post" ? "post" : preferred.st,
        hs: preferredHasScore ? preferred.hs : duplicate.hs,
        as: preferredHasScore ? preferred.as : duplicate.as,
        res: preferred.res || duplicate.res
      };
    }
    return merged;
  }

  function parseMatch(match, league, now) {
    if (!match || !Number.isFinite(Number(match.matchID)) ||
        typeof match.matchDateTimeUTC !== "string" ||
        !match.team1 || typeof match.team1.teamName !== "string" ||
        !match.team2 || typeof match.team2.teamName !== "string") return null;
    const kickoff = new Date(match.matchDateTimeUTC);
    if (Number.isNaN(kickoff.getTime())) return null;

    const finalResult = (Array.isArray(match.matchResults) ? match.matchResults : [])
      .find(result => result && (result.resultTypeID === 2 || result.resultName === "Endergebnis"));
    const homeScore = match.matchIsFinished && finalResult && Number.isFinite(finalResult.pointsTeam1)
      ? finalResult.pointsTeam1 : null;
    const awayScore = match.matchIsFinished && finalResult && Number.isFinite(finalResult.pointsTeam2)
      ? finalResult.pointsTeam2 : null;
    return {
      id: "opendb-" + league + "-" + match.matchID,
      lg: league,
      date: dateFormatter.format(kickoff),
      t: timeFormatter.format(kickoff),
      h: match.team1.teamName.trim(),
      a: match.team2.teamName.trim(),
      st: match.matchIsFinished ? "post" : "pre",
      hs: homeScore,
      as: awayScore,
      res: homeScore === null || awayScore === null ? null :
        homeScore > awayScore ? "H" : homeScore < awayScore ? "A" : "D"
    };
  }

  const api = { FEEDS, feedsForSeason, mergeMatches, normalizeTeamName, parseMatch, seasonForDate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.OpenLigaDB = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
