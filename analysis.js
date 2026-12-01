(function (root) {
  "use strict";

  const PYTHAGOREAN = Object.fromEntries(
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((letter, index) => [letter, index % 9 + 1])
  );
  const CHALDEAN = {
    A: 1, I: 1, J: 1, Q: 1, Y: 1,
    B: 2, K: 2, R: 2,
    C: 3, G: 3, L: 3, S: 3,
    D: 4, M: 4, T: 4,
    E: 5, H: 5, N: 5, X: 5,
    U: 6, V: 6, W: 6,
    O: 7, Z: 7,
    F: 8, P: 8
  };
  const MASTER_NUMBERS = new Set([11, 22, 33]);
  const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);

  function lettersOf(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toUpperCase().replace(/[^A-Z]/g, "");
  }

  function reduceNumber(value, retainMasters) {
    const steps = [value];
    let result = value;
    while (result > 9 && !(retainMasters && MASTER_NUMBERS.has(result))) {
      result = String(result).split("").reduce((sum, digit) => sum + Number(digit), 0);
      steps.push(result);
    }
    return { value: result, steps };
  }

  function nameNumerology(value, system) {
    const mapping = system === "chaldean" ? CHALDEAN : PYTHAGOREAN;
    const letters = lettersOf(value).split("").map(letter => ({ letter, value: mapping[letter] }));
    const total = letters.reduce((sum, entry) => sum + entry.value, 0);
    const reduced = reduceNumber(total, system !== "chaldean");
    return { system: system === "chaldean" ? "chaldean" : "pythagorean", letters, total, steps: reduced.steps, reduced: reduced.value };
  }

  function angelNumberPatterns(value) {
    const digits = String(value == null ? "" : value).replace(/\D/g, "");
    const findings = [];
    if (!digits) return { digits, findings };
    const runs = digits.match(/(\d)\1+/g) || [];
    if (runs.length) findings.push("Repeated digit patterns: " + [...new Set(runs)].join(", ") + ".");
    if (/^(0|1|2|3|4|5|6|7|8|9)\1+$/.test(digits)) {
      findings.push("Every digit repeats across the whole number.");
    }
    if (digits.length > 1 && digits === digits.split("").reverse().join("")) {
      findings.push("The digits form a mirrored (palindromic) pattern.");
    }
    const families = ["111", "222", "333", "444", "555", "666", "777", "888", "999", "000"];
    const presentFamilies = families.filter(family => digits.includes(family));
    if (presentFamilies.length) findings.push("Repeated-number families present: " + presentFamilies.join(", ") + ".");
    const masterSequences = ["11", "22", "33"].filter(sequence => digits.includes(sequence));
    if (masterSequences.length) findings.push("Master-number sequences present: " + masterSequences.join(", ") + ".");
    if (!findings.length) findings.push("No listed repeated or mirrored pattern was found.");
    return { digits, findings };
  }

  function digitRoot(value) {
    let number = String(value).split("").reduce((sum, digit) => sum + Number(digit), 0);
    while (number > 9) number = String(number).split("").reduce((sum, digit) => sum + Number(digit), 0);
    return number;
  }

  function loShuGrid(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw new TypeError("Enter a valid birth date.");
    const [year, month, day] = date.split("-").map(Number);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
      throw new TypeError("Enter a valid birth date.");
    }
    const birthTotal = digitRoot(date.replace(/\D/g, ""));
    const digits = date.replace(/\D/g, "").split("").map(Number).filter(digit => digit !== 0);
    digits.push(birthTotal);
    const counts = Array(10).fill(0);
    digits.forEach(digit => { counts[digit] += 1; });
    const numbers = [4, 9, 2, 3, 5, 7, 8, 1, 6];
    return {
      birthTotal,
      grid: [numbers.slice(0, 3), numbers.slice(3, 6), numbers.slice(6, 9)],
      counts,
      missing: numbers.filter(number => counts[number] === 0),
      repeated: numbers.filter(number => counts[number] > 1)
        .map(number => ({ number, count: counts[number] }))
    };
  }

  function modPow(base, exponent, modulus) {
    let result = 1n;
    base %= modulus;
    while (exponent > 0n) {
      if (exponent % 2n === 1n) result = result * base % modulus;
      exponent /= 2n;
      base = base * base % modulus;
    }
    return result;
  }

  function isPrimeBigInt(number) {
    if (number < 2n) return false;
    const smallPrimes = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];
    for (const prime of smallPrimes) {
      if (number === prime) return true;
      if (number % prime === 0n) return false;
    }
    let d = number - 1n;
    let shifts = 0;
    while (d % 2n === 0n) { d /= 2n; shifts += 1; }
    for (const witness of [2n, 325n, 9375n, 28178n, 450775n, 9780504n, 1795265022n]) {
      if (witness % number === 0n) continue;
      let x = modPow(witness, d, number);
      if (x === 1n || x === number - 1n) continue;
      let passed = false;
      for (let round = 1; round < shifts; round += 1) {
        x = x * x % number;
        if (x === number - 1n) { passed = true; break; }
      }
      if (!passed) return false;
    }
    return true;
  }

  function gcdBigInt(a, b) {
    a = a < 0n ? -a : a;
    b = b < 0n ? -b : b;
    while (b) [a, b] = [b, a % b];
    return a;
  }

  function pollardRho(number) {
    if (number % 2n === 0n) return 2n;
    if (number % 3n === 0n) return 3n;
    for (let seed = 1n; seed < 32n; seed += 1n) {
      let x = 2n + seed;
      let y = x;
      const constant = seed;
      let divisor = 1n;
      for (let attempts = 0; divisor === 1n && attempts < 120000; attempts += 1) {
        x = (x * x + constant) % number;
        y = (y * y + constant) % number;
        y = (y * y + constant) % number;
        divisor = gcdBigInt(x - y, number);
      }
      if (divisor > 1n && divisor < number) return divisor;
    }
    throw new RangeError("Could not factor this value efficiently; try a smaller integer.");
  }

  function factorize(number, output) {
    if (number === 1n) return;
    if (isPrimeBigInt(number)) { output.push(number); return; }
    const factor = pollardRho(number);
    factorize(factor, output);
    factorize(number / factor, output);
  }

  function nearestPrime(number, direction) {
    let candidate = number;
    if (direction < 0 && candidate <= 2n) return null;
    candidate += BigInt(direction);
    if (candidate < 2n) return direction > 0 ? 2n : null;
    if (candidate === 2n) return 2n;
    if (candidate % 2n === 0n) candidate += BigInt(direction);
    while (candidate >= 2n && !isPrimeBigInt(candidate)) candidate += BigInt(direction * 2);
    return candidate >= 2n ? candidate : null;
  }

  function primeAnalysis(value) {
    if (!/^[+-]?\d+$/.test(String(value).trim())) throw new TypeError("Enter an integer.");
    const number = BigInt(String(value).trim());
    if (number > MAX_SAFE_BIGINT || number < -MAX_SAFE_BIGINT) {
      throw new RangeError("Enter an integer within JavaScript's safe integer range.");
    }
    const prime = isPrimeBigInt(number);
    let factors = [];
    if (number > 1n && !prime) {
      const raw = [];
      factorize(number, raw);
      const frequencies = new Map();
      raw.sort((a, b) => a < b ? -1 : a > b ? 1 : 0).forEach(factor => {
        frequencies.set(factor.toString(), (frequencies.get(factor.toString()) || 0) + 1);
      });
      factors = [...frequencies].map(([factor, count]) => ({ factor, count }));
    }
    return {
      value: number.toString(),
      classification: prime ? "prime" : number > 1n ? "composite" : "neither prime nor composite",
      factors: factors.length ? factors : null,
      previousPrime: nearestPrime(number, -1)?.toString() || null,
      nextPrime: nearestPrime(number, 1)?.toString() || null
    };
  }

  function gcd(valueA, valueB) {
    if (!/^[+-]?\d+$/.test(String(valueA).trim()) || !/^[+-]?\d+$/.test(String(valueB).trim())) {
      throw new TypeError("Enter two integers.");
    }
    const a = BigInt(String(valueA).trim());
    const b = BigInt(String(valueB).trim());
    if (a > MAX_SAFE_BIGINT || a < -MAX_SAFE_BIGINT || b > MAX_SAFE_BIGINT || b < -MAX_SAFE_BIGINT) {
      throw new RangeError("Enter integers within JavaScript's safe integer range.");
    }
    const value = gcdBigInt(a, b);
    return { gcd: value.toString(), coprime: value === 1n };
  }

  function normalizeText(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function phraseMatches(candidate, query, mode) {
    const text = normalizeText(candidate);
    const needle = normalizeText(query);
    if (!needle) return true;
    return mode === "exact" ? text === needle : text.includes(needle);
  }

  function dateFromParts(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) return null;
    const [year, month, day] = date.split("-").map(Number);
    const result = new Date(Date.UTC(year, month - 1, day));
    return result.getUTCFullYear() === year && result.getUTCMonth() === month - 1 && result.getUTCDate() === day
      ? result : null;
  }

  function footballDateKeys(date) {
    if (!dateFromParts(date)) throw new TypeError("Enter a valid match date.");
    const [, month, day] = date.split("-").map(Number);
    const root = reduceNumber(digitRoot(date.replace(/\D/g, "")), false).value;
    const keys = [...new Set([root, reduceNumber(day, false).value, reduceNumber(month, false).value])];
    return { date, root, keys };
  }

  function numberMatches(candidate, query, ignoreZeroes) {
    if (!query) return true;
    let left = String(candidate == null ? "" : candidate).replace(/\D/g, "");
    let right = String(query == null ? "" : query).replace(/\D/g, "");
    if (ignoreZeroes) {
      left = left.replace(/0/g, "");
      right = right.replace(/0/g, "");
    }
    return !!left && !!right && left === right;
  }

  function sportsNameScore(reduced, root, keys) {
    if (!Number.isFinite(reduced) || !Number.isFinite(root)) throw new TypeError("Name and date-root values must be finite numbers.");
    const dateKeys = keys instanceof Set ? keys : new Set(keys);
    const distance = Math.min(4, Math.abs(reduced - root));
    const proximityPoints = 4 - distance;
    const dateKeyPoints = dateKeys.has(reduced) ? 2 : 0;
    return { distance, proximityPoints, dateKeyPoints, points: proximityPoints + dateKeyPoints };
  }

  function normalizeSportsPercentages(points, drawPossible) {
    if (!Array.isArray(points) || points.length !== 3 ||
      points.some(value => !Number.isFinite(value) || value < 0)) {
      throw new TypeError("Provide non-negative home, draw, and away point totals.");
    }
    const total = points.reduce((sum, value) => sum + value, 0);
    if (!total) throw new RangeError("At least one outcome must have points.");
    const percentages = points.map(value => Math.round(100 * value / total));
    if (drawPossible) percentages[1] = 100 - percentages[0] - percentages[2];
    else percentages[2] = 100 - percentages[0];
    return percentages;
  }

  function sportsNameCipherScores(ciphers, root, keys) {
    if (!Array.isArray(ciphers) || ciphers.length === 0) {
      throw new TypeError("Provide at least one cipher with a name and total.");
    }
    let totalPoints = 0;
    const contributions = ciphers.map(cipher => {
      if (!cipher || typeof cipher.name !== "string" ||
        !Number.isSafeInteger(cipher.total) || cipher.total < 0) {
        throw new TypeError("Each cipher needs a name and a non-negative safe-integer total.");
      }
      const reduced = digitRoot(String(cipher.total));
      const score = sportsNameScore(reduced, root, keys);
      totalPoints += score.points;
      return { name: cipher.name, total: cipher.total, reduced, ...score };
    });
    return { ciphers: contributions, totalPoints, maxPoints: contributions.length * 6 };
  }

  function sportsMatchCipherScores(ciphers, root, keys, drawPossible) {
    if (!Array.isArray(ciphers) || ciphers.length === 0) {
      throw new TypeError("Provide at least one cipher with home and away totals.");
    }
    const dateKeys = keys instanceof Set ? keys : new Set(keys);
    const outcomes = [0, 0, 0];
    const contributions = ciphers.map(cipher => {
      if (!cipher || typeof cipher.name !== "string" ||
        !Number.isSafeInteger(cipher.home) || cipher.home < 0 ||
        !Number.isSafeInteger(cipher.away) || cipher.away < 0) {
        throw new TypeError("Each cipher needs a name and non-negative safe-integer team totals.");
      }
      const homeReduced = digitRoot(String(cipher.home));
      const awayReduced = digitRoot(String(cipher.away));
      const homeScore = sportsNameScore(homeReduced, root, dateKeys);
      const awayScore = sportsNameScore(awayReduced, root, dateKeys);
      const combinedReduced = digitRoot(String(cipher.home + cipher.away));
      const drawPoints = drawPossible && dateKeys.has(combinedReduced) ? 3 : 0;
      const points = [homeScore.points + 1, drawPossible ? drawPoints + 1 : 0, awayScore.points + 1];
      points.forEach((value, index) => { outcomes[index] += value; });
      return {
        name: cipher.name,
        homeTotal: cipher.home,
        homeReduced,
        homeScore,
        awayTotal: cipher.away,
        awayReduced,
        awayScore,
        combinedReduced,
        drawPoints,
        points,
        percentages: normalizeSportsPercentages(points, drawPossible)
      };
    });
    return {
      ciphers: contributions,
      outcomes,
      percentages: normalizeSportsPercentages(outcomes, drawPossible)
    };
  }

  function currentRivalryScore(homeTotal, awayTotal, root, keys, drawPossible) {
    if (!Number.isSafeInteger(homeTotal) || homeTotal < 0 ||
      !Number.isSafeInteger(awayTotal) || awayTotal < 0 ||
      !Number.isFinite(root)) {
      throw new TypeError("Provide non-negative team-name totals and a finite date root.");
    }
    const dateKeys = keys instanceof Set ? keys : new Set(keys);
    const homeReduced = digitRoot(String(homeTotal));
    const awayReduced = digitRoot(String(awayTotal));
    const combinedReduced = digitRoot(String(homeTotal + awayTotal));
    const homeNamePoints = 4 - Math.min(4, Math.abs(homeReduced - root));
    const awayNamePoints = 4 - Math.min(4, Math.abs(awayReduced - root));
    const canDraw = drawPossible !== false;
    const drawNamePoints = canDraw && dateKeys.has(combinedReduced) ? 3 : 0;
    const points = [homeNamePoints + 1, canDraw ? drawNamePoints + 1 : 0, awayNamePoints + 1];
    return {
      homeReduced,
      awayReduced,
      combinedReduced,
      combinedMatchesDateKey: canDraw && dateKeys.has(combinedReduced),
      drawPossible: canDraw,
      homeNamePoints,
      drawNamePoints,
      awayNamePoints,
      points,
      percentages: normalizeSportsPercentages(points, canDraw)
    };
  }

  function rivalryMatchesForDate(matches, date) {
    if (!dateFromParts(date)) throw new TypeError("Enter a valid match date.");
    if (!Array.isArray(matches)) return [];
    return matches.filter(match => match && match.date === date && String(match.st || "").toLowerCase() !== "off" &&
      typeof match.h === "string" && match.h.trim() && typeof match.a === "string" && match.a.trim())
      .map(match => ({
        date: match.date,
        league: String(match.lg || "unknown"),
        time: typeof match.t === "string" ? match.t : "",
        status: String(match.st || "unknown"),
        home: match.h.trim(),
        away: match.a.trim(),
        score: Number.isFinite(match.hs) && Number.isFinite(match.as) ? match.hs + "–" + match.as : ""
      }))
      .sort((first, second) => first.time.localeCompare(second.time) ||
        first.home.localeCompare(second.home) || first.away.localeCompare(second.away));
  }

  function analyzeJerseyNumber(value, date) {
    const digits = String(value == null ? "" : value).trim();
    if (!/^\d{1,6}$/.test(digits)) throw new TypeError("Enter a shirt number from 0 to 999999.");
    const number = BigInt(digits);
    const digitSum = [...digits].reduce((sum, digit) => sum + Number(digit), 0);
    const reduced = reduceNumber(digitSum, false).value;
    const dateInfo = footballDateKeys(date);
    const repeatedDigits = [...new Set(digits.match(/(\d)\1+/g) || [])];
    return {
      digits,
      digitSum,
      reduced,
      classification: number < 2n ? "neither prime nor composite" : isPrimeBigInt(number) ? "prime" : "composite",
      repeatedDigits,
      matchesDateKey: dateInfo.keys.includes(Number(digits)),
      reductionMatchesDateRoot: reduced === dateInfo.root
    };
  }

  function analyzeFootballMatch(home, away, participants, date) {
    if (!String(home || "").trim() || !String(away || "").trim()) {
      throw new TypeError("Enter both team names.");
    }
    const dateInfo = footballDateKeys(date);
    const keys = new Set(dateInfo.keys);
    const details = [];
    const teamValues = [home, away].map(name => ({
      name,
      systems: {
        pythagorean: nameNumerology(name, "pythagorean"),
        chaldean: nameNumerology(name, "chaldean")
      }
    }));
    const combinedValues = {};
    const addSignal = (label, explanation) => details.push({ label, explanation, points: 1 });
    ["pythagorean", "chaldean"].forEach(system => {
      const [first, second] = teamValues.map(team => team.systems[system]);
      if (first.letters.length && second.letters.length && first.reduced === second.reduced) {
        addSignal("Matching team-name reductions", home + " and " + away + " both reduce to " + first.reduced + " in " + system + ".");
      }
      teamValues.forEach(team => {
        const value = team.systems[system];
        if (value.letters.length && keys.has(value.reduced)) {
          addSignal("Team name matches a date key", team.name + " reduces to " + value.reduced + " in " + system + ", a date key.");
        }
      });
      if (first.letters.length && second.letters.length) {
        const total = first.total + second.total;
        const reduced = reduceNumber(total, false).value;
        combinedValues[system] = { total, reduced };
        if (reduced === dateInfo.root || keys.has(reduced)) {
          addSignal("Combined team values match the date", first.total + " + " + second.total + " reduces to " + reduced + " in " + system + ".");
        }
      }
    });

    const players = (Array.isArray(participants) ? participants : [])
      .filter(player => player && typeof player.name === "string" && player.name.trim())
      .filter(player => {
        const team = normalizeText(player.team);
        return team && [home, away].some(name => team === normalizeText(name));
      })
      .map(player => {
        const name = player.name.trim();
        const systems = {
          pythagorean: nameNumerology(name, "pythagorean"),
          chaldean: nameNumerology(name, "chaldean")
        };
        const playerDetails = [];
        ["pythagorean", "chaldean"].forEach(system => {
          const value = systems[system];
          if (value.letters.length && keys.has(value.reduced)) {
            playerDetails.push({
              label: "Player name matches a date key",
              explanation: name + " reduces to " + value.reduced + " in " + system + ", a date key.",
              points: 1
            });
          }
        });
        let jersey = null;
        if (String(player.number == null ? "" : player.number).trim()) {
          jersey = analyzeJerseyNumber(player.number, date);
          if (jersey.matchesDateKey) {
            playerDetails.push({
              label: "Shirt number matches a date key",
              explanation: name + "'s shirt number " + jersey.digits + " is a date key.",
              points: 1
            });
          }
          if (jersey.reductionMatchesDateRoot) {
            playerDetails.push({
              label: "Shirt-number reduction matches the date root",
              explanation: name + "'s shirt number " + jersey.digits + " has digit sum " + jersey.digitSum + " and reduces to the date root " + dateInfo.root + ".",
              points: 1
            });
          }
          if (jersey.repeatedDigits.length) {
            playerDetails.push({
              label: "Repeated shirt digits",
              explanation: name + "'s shirt number contains repeated digit pattern(s): " + jersey.repeatedDigits.join(", ") + ".",
              points: 1
            });
          }
        }
        return {
          name,
          team: player.team,
          number: jersey && jersey.digits,
          systems,
          jersey,
          details: playerDetails,
          score: playerDetails.reduce((sum, detail) => sum + detail.points, 0)
        };
      })
      .sort((first, second) => second.score - first.score || first.name.localeCompare(second.name));
    const teamScore = details.reduce((sum, detail) => sum + detail.points, 0);
    return {
      date: dateInfo,
      teams: teamValues,
      combinedValues,
      players,
      details,
      teamScore,
      totalScore: teamScore + players.reduce((sum, player) => sum + player.score, 0)
    };
  }

  function parseFootballRosterCsv(value) {
    if (typeof value !== "string") return { players: [], errors: ["CSV content must be text."] };
    const input = value.replace(/^\uFEFF/, "");
    const rows = [];
    let cells = [], field = "", inQuotes = false, afterQuote = false;
    let line = 1, rowLine = 1, hasContent = false;
    const pushField = () => { cells.push(field); field = ""; };
    const pushRow = () => {
      pushField();
      rows.push({ cells, line: rowLine });
      cells = [];
      hasContent = false;
    };
    const syntaxError = message => ({ players: [], errors: ["Line " + line + ": " + message] });

    for (let index = 0; index < input.length; index += 1) {
      const character = input[index];
      if (inQuotes) {
        if (character === '"') {
          if (input[index + 1] === '"') { field += '"'; index += 1; }
          else { inQuotes = false; afterQuote = true; }
        } else if (character === "\r" || character === "\n") {
          if (character === "\r" && input[index + 1] === "\n") index += 1;
          field += "\n";
          line += 1;
        } else field += character;
        continue;
      }
      if (afterQuote) {
        if (character === ",") { pushField(); afterQuote = false; hasContent = true; }
        else if (character === "\r" || character === "\n") {
          pushRow();
          afterQuote = false;
          if (character === "\r" && input[index + 1] === "\n") index += 1;
          line += 1;
          rowLine = line;
        } else if (character !== " " && character !== "\t") {
          return syntaxError("Unexpected character after a quoted CSV field.");
        }
        continue;
      }
      if (character === ",") { pushField(); hasContent = true; }
      else if (character === "\r" || character === "\n") {
        pushRow();
        if (character === "\r" && input[index + 1] === "\n") index += 1;
        line += 1;
        rowLine = line;
      } else if (character === '"') {
        if (field.length) return syntaxError("Unexpected quote in an unquoted CSV field.");
        inQuotes = true;
        hasContent = true;
      } else {
        field += character;
        if (character.trim()) hasContent = true;
      }
    }
    if (inQuotes) return { players: [], errors: ["Line " + rowLine + ": Unclosed quoted CSV field."] };
    if (field.length || cells.length || afterQuote || hasContent) pushRow();

    const headerRowIndex = rows.findIndex(row => row.cells.some(cell => cell.trim()));
    if (headerRowIndex < 0) return { players: [], errors: ["CSV is empty."] };
    const headerRow = rows[headerRowIndex];
    const aliases = {
      team: new Set(["team", "club", "equipe", "clubteam"]),
      name: new Set(["name", "player", "playername", "nom", "joueur", "nomdujoueur"]),
      number: new Set(["number", "jersey", "shirtnumber", "jerseynumber", "maillot", "numero", "numerodemaillot", "numerodumaillot"])
    };
    const columns = {};
    for (const key of Object.keys(aliases)) {
      const matches = [];
      headerRow.cells.forEach((cell, index) => {
        if (aliases[key].has(normalizeText(cell))) matches.push(index);
      });
      if (matches.length > 1) {
        return { players: [], errors: ["Line " + headerRow.line + ": multiple " + key + " columns found."] };
      }
      if (matches.length) columns[key] = matches[0];
    }
    const missing = Object.keys(aliases).filter(key => columns[key] === undefined);
    if (missing.length) {
      return { players: [], errors: ["Line " + headerRow.line + ": required columns missing: " + missing.join(", ") + "."] };
    }

    const players = [], errors = [];
    rows.slice(headerRowIndex + 1).forEach(row => {
      if (!row.cells.some(cell => cell.trim())) return;
      const team = (row.cells[columns.team] || "").trim();
      const name = (row.cells[columns.name] || "").trim();
      const number = (row.cells[columns.number] || "").trim();
      const rowErrors = [];
      if (!team) rowErrors.push("team is required");
      else if (team.length >= 120) rowErrors.push("team must be shorter than 120 characters");
      if (!name) rowErrors.push("player name is required");
      else if (name.length >= 160) rowErrors.push("player name must be shorter than 160 characters");
      if (!/^\d{1,6}$/.test(number)) rowErrors.push("shirt number must be digits from 0 to 999999");
      if (rowErrors.length) errors.push("Line " + row.line + ": " + rowErrors.join("; ") + ".");
      else players.push({ team, name, number });
    });
    return { players, errors };
  }

  const MAX_ODDS_CSV_CHARACTERS = 2000000;
  const MAX_ODDS_CSV_ROWS = 10000;
  const ODDS_STABLE_THRESHOLD_PERCENT = 0.1;
  const ODDS_STALE_AFTER_MS = 24 * 60 * 60 * 1000;

  function parseCsvRows(value) {
    const rows = [];
    let cells = [], field = "", line = 1, rowLine = 1, inQuotes = false, afterQuote = false, hasContent = false;
    const pushField = () => { cells.push(field); field = ""; };
    const pushRow = () => {
      pushField();
      rows.push({ cells, line: rowLine });
      cells = [];
      hasContent = false;
    };
    const syntaxError = message => ({ rows: [], error: "Line " + line + ": " + message });

    for (let index = 0; index < value.length; index += 1) {
      const character = value[index];
      if (inQuotes) {
        if (character === '"') {
          if (value[index + 1] === '"') { field += '"'; index += 1; }
          else { inQuotes = false; afterQuote = true; }
        } else if (character === "\r" || character === "\n") {
          if (character === "\r" && value[index + 1] === "\n") index += 1;
          field += "\n";
          line += 1;
        } else field += character;
        continue;
      }
      if (afterQuote) {
        if (character === ",") { pushField(); afterQuote = false; hasContent = true; }
        else if (character === "\r" || character === "\n") {
          pushRow();
          afterQuote = false;
          if (character === "\r" && value[index + 1] === "\n") index += 1;
          line += 1;
          rowLine = line;
        } else if (character !== " " && character !== "\t") {
          return syntaxError("Unexpected character after a quoted CSV field.");
        }
        continue;
      }
      if (character === ",") { pushField(); hasContent = true; }
      else if (character === "\r" || character === "\n") {
        pushRow();
        if (character === "\r" && value[index + 1] === "\n") index += 1;
        line += 1;
        rowLine = line;
      } else if (character === '"') {
        if (field.length) return syntaxError("Unexpected quote in an unquoted CSV field.");
        inQuotes = true;
        hasContent = true;
      } else {
        field += character;
        if (character.trim()) hasContent = true;
      }
    }
    if (inQuotes) return { rows: [], error: "Line " + rowLine + ": Unclosed quoted CSV field." };
    if (field.length || cells.length || afterQuote || hasContent) pushRow();
    return { rows, error: "" };
  }

  function oddsFormat(value) {
    const format = normalizeText(value);
    if (format === "decimal" || format === "decimalodds" || format === "cotedecimale") return "decimal";
    if (format === "fractional" || format === "fractionalodds" || format === "fractionnaire") return "fractional";
    if (format === "american" || format === "americanodds" || format === "moneyline" || format === "coteamericaine") return "american";
    return "";
  }

  function normalizeOddsToDecimal(value, format) {
    const kind = oddsFormat(format);
    const text = String(value == null ? "" : value).trim();
    let decimal;
    if (!kind) throw new TypeError("Odds format must be decimal, fractional, or American.");
    if (kind === "decimal") {
      if (text.includes(",")) {
        if (!/^\+?\d+(?:,\d+)?$/.test(text)) throw new TypeError("Decimal odds must use a dot or comma decimal separator.");
        decimal = Number(text.replace(",", "."));
      } else {
        decimal = Number(text);
      }
    } else if (kind === "fractional") {
      const match = text.match(/^(\d+)\/(\d+)$/);
      if (!match || Number(match[2]) === 0) throw new TypeError("Fractional odds must use numerator/denominator form.");
      decimal = 1 + Number(match[1]) / Number(match[2]);
    } else {
      if (!/^[+-]?\d+$/.test(text) || Number(text) === 0) {
        throw new TypeError("American odds must be a non-zero signed or unsigned integer.");
      }
      const american = Number(text);
      decimal = american > 0 ? 1 + american / 100 : 1 + 100 / Math.abs(american);
    }
    if (!Number.isFinite(decimal) || decimal <= 1 || decimal > 1000000) {
      throw new TypeError("Odds must normalize to a finite decimal value greater than 1 and at most 1000000.");
    }
    return decimal;
  }

  function oddsDigitNumerology(value) {
    const digits = String(value == null ? "" : value).replace(/\D/g, "");
    if (!digits) throw new TypeError("Odds quote must contain at least one digit.");
    const digitSum = [...digits].reduce((sum, digit) => sum + Number(digit), 0);
    const reduction = reduceNumber(digitSum, false);
    return { digits, digitSum, reductionSteps: reduction.steps, reduced: reduction.value };
  }

  function validOddsTimestamp(value) {
    if (typeof value !== "string") return false;
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-](\d{2}):(\d{2}))$/i);
    if (!match) return false;
    const [, yearText, monthText, dayText, hourText, minuteText, secondText, offsetHourText, offsetMinuteText] = match;
    const year = Number(yearText), month = Number(monthText), day = Number(dayText);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day ||
      Number(hourText) > 23 || Number(minuteText) > 59 || Number(secondText || 0) > 59 ||
      Number(offsetHourText || 0) > 23 || Number(offsetMinuteText || 0) > 59) return false;
    const time = Date.parse(value);
    return Number.isFinite(time);
  }

  function validOddsRecord(record) {
    if (!record || typeof record !== "object" || Array.isArray(record) ||
      !validOddsTimestamp(record.timestamp) ||
      !["source", "sport", "event", "market", "selection", "rawOdds"].every(key =>
        typeof record[key] === "string" && record[key].trim().length > 0 && record[key].trim() === record[key]) ||
      record.source.length > 100 || record.sport.length > 60 || record.event.length > 200 ||
      record.market.length > 120 || record.selection.length > 160 || record.rawOdds.length > 40 ||
      oddsFormat(record.format) !== record.format ||
      !Number.isFinite(record.decimalOdds) || record.decimalOdds <= 1 || record.decimalOdds > 1000000) return false;
    try {
      return new Date(record.timestamp).toISOString() === record.timestamp &&
        normalizeOddsToDecimal(record.rawOdds, record.format) === record.decimalOdds;
    } catch (error) {
      return false;
    }
  }

  function safeReadOddsRecords(storage) {
    try {
      const store = storage || root.localStorage;
      const value = JSON.parse(store.getItem("nreader-odds-records") || "[]");
      if (!Array.isArray(value)) return { records: [], errors: ["Saved odds history is not a list."] };
      const records = value.filter(validOddsRecord);
      const ignored = value.length - records.length;
      return {
        records,
        errors: ignored ? [ignored + " invalid saved odds record(s) were ignored."] : []
      };
    } catch (error) {
      return { records: [], errors: ["Could not read saved odds history: " + (error.message || "storage unavailable")] };
    }
  }

  function parseOddsCsv(value) {
    if (typeof value !== "string") return { records: [], errors: ["CSV content must be text."] };
    if (value.length > MAX_ODDS_CSV_CHARACTERS) return { records: [], errors: ["CSV exceeds the 2 MB import limit."] };
    const input = value.replace(/^\uFEFF/, "");
    const parsed = parseCsvRows(input);
    if (parsed.error) return { records: [], errors: [parsed.error] };
    const rows = parsed.rows;
    if (rows.length > MAX_ODDS_CSV_ROWS + 1) {
      return { records: [], errors: ["CSV exceeds the 10000-row import limit."] };
    }
    const headerIndex = rows.findIndex(row => row.cells.some(cell => cell.trim()));
    if (headerIndex < 0) return { records: [], errors: ["CSV is empty."] };
    const aliases = {
      timestamp: new Set(["timestamp", "time", "capturedat", "horodatage", "dateheure"]),
      source: new Set(["source", "bookmaker", "sportsbook", "provider", "operateur"]),
      sport: new Set(["sport", "discipline"]),
      event: new Set(["event", "match", "eventid", "race", "evenement", "rencontre"]),
      market: new Set(["market", "bettingmarket", "marche"]),
      selection: new Set(["selection", "outcome", "runner", "issue", "participant"]),
      format: new Set(["format", "oddsformat", "priceformat", "formatdecote"]),
      odds: new Set(["odds", "price", "cote", "prix"])
    };
    const columns = {};
    const header = rows[headerIndex];
    for (const key of Object.keys(aliases)) {
      const matches = [];
      header.cells.forEach((cell, index) => {
        if (aliases[key].has(normalizeText(cell))) matches.push(index);
      });
      if (matches.length > 1) {
        return { records: [], errors: ["Line " + header.line + ": multiple " + key + " columns found."] };
      }
      if (matches.length) columns[key] = matches[0];
    }
    const missing = Object.keys(aliases).filter(key => columns[key] === undefined);
    if (missing.length) {
      return { records: [], errors: ["Line " + header.line + ": required columns missing: " + missing.join(", ") + "."] };
    }

    const fieldLimits = { source: 100, sport: 60, event: 200, market: 120, selection: 160 };
    const records = [], errors = [], seen = new Set();
    rows.slice(headerIndex + 1).forEach(row => {
      if (!row.cells.some(cell => cell.trim())) return;
      const get = key => (row.cells[columns[key]] || "").trim();
      const record = {
        timestamp: get("timestamp"),
        source: get("source"),
        sport: get("sport"),
        event: get("event"),
        market: get("market"),
        selection: get("selection"),
        format: oddsFormat(get("format")),
        rawOdds: get("odds")
      };
      const rowErrors = [];
      if (!validOddsTimestamp(record.timestamp)) rowErrors.push("timestamp must be ISO 8601 with a timezone");
      ["source", "sport", "event", "market", "selection"].forEach(key => {
        if (!record[key]) rowErrors.push(key + " is required");
        else if (record[key].length > fieldLimits[key]) rowErrors.push(key + " is too long");
      });
      if (!record.format) rowErrors.push("format must be decimal, fractional, or American");
      if (record.rawOdds.length > 40) rowErrors.push("odds text is too long");
      if (record.format) {
        try {
          record.decimalOdds = normalizeOddsToDecimal(record.rawOdds, record.format);
        } catch (error) {
          rowErrors.push(error.message);
        }
      }
      if (rowErrors.length) {
        errors.push("Line " + row.line + ": " + rowErrors.join("; ") + ".");
        return;
      }
      record.timestamp = new Date(record.timestamp).toISOString();
      const identity = oddsRecordIdentity(record);
      if (seen.has(identity)) {
        errors.push("Line " + row.line + ": duplicate source, event, market, selection, and timestamp.");
        return;
      }
      seen.add(identity);
      records.push(record);
    });
    return errors.length ? { records: [], errors } : { records, errors: [] };
  }

  function oddsRecordIdentity(record) {
    return JSON.stringify([
      normalizeText(record.sport), normalizeText(record.event), normalizeText(record.market),
      normalizeText(record.selection), normalizeText(record.source), record.timestamp
    ]);
  }

  function oddsMovement(first, latest) {
    const movementPct = (latest - first) / first * 100;
    return {
      movementPct,
      trend: Math.abs(movementPct) <= ODDS_STABLE_THRESHOLD_PERCENT ? "stable" : movementPct > 0 ? "rising" : "falling"
    };
  }

  function aggregateOddsTrends(records) {
    if (!Array.isArray(records) || !records.every(validOddsRecord)) {
      throw new TypeError("Odds history must contain validated odds records.");
    }
    const groups = new Map();
    records.forEach(record => {
      const identity = JSON.stringify([
        normalizeText(record.sport), normalizeText(record.event),
        normalizeText(record.market), normalizeText(record.selection)
      ]);
      if (!groups.has(identity)) {
        groups.set(identity, {
          sport: record.sport, event: record.event, market: record.market, selection: record.selection,
          sourceQuotes: new Map()
        });
      }
      const group = groups.get(identity);
      const sourceKey = normalizeText(record.source);
      if (!group.sourceQuotes.has(sourceKey)) {
        group.sourceQuotes.set(sourceKey, { source: record.source, byTimestamp: new Map() });
      }
      const source = group.sourceQuotes.get(sourceKey);
      const quotes = source.byTimestamp.get(record.timestamp) || new Set();
      quotes.add(record.decimalOdds);
      source.byTimestamp.set(record.timestamp, quotes);
    });

    return [...groups.values()].map(group => {
      const sources = [], excludedObservations = [];
      for (const source of group.sourceQuotes.values()) {
        const quotes = [];
        source.byTimestamp.forEach((values, timestamp) => {
          if (values.size !== 1) {
            excludedObservations.push({ source: source.source, timestamp, reason: "conflicting quotes at the same timestamp" });
          } else {
            quotes.push({ timestamp, decimalOdds: [...values][0] });
          }
        });
        quotes.sort((first, second) => Date.parse(first.timestamp) - Date.parse(second.timestamp));
        if (!quotes.length) continue;
        const first = quotes[0], latest = quotes[quotes.length - 1];
        const movement = quotes.length > 1 ? oddsMovement(first.decimalOdds, latest.decimalOdds) : null;
        sources.push({
          source: source.source, observations: quotes.length,
          firstTimestamp: first.timestamp, latestTimestamp: latest.timestamp,
          firstOdds: first.decimalOdds, latestOdds: latest.decimalOdds,
          movementPct: movement ? movement.movementPct : null,
          trend: movement ? movement.trend : "insufficient-history"
        });
      }
      sources.sort((first, second) => first.source.localeCompare(second.source));
      const observations = sources.flatMap(source => [source.firstTimestamp, source.latestTimestamp]).sort();
      const movementSources = sources.filter(source => source.observations > 1);
      const currentOdds = sources.map(source => source.latestOdds);
      const firstMovementAverage = movementSources.length
        ? movementSources.reduce((sum, source) => sum + source.firstOdds, 0) / movementSources.length : null;
      const latestMovementAverage = movementSources.length
        ? movementSources.reduce((sum, source) => sum + source.latestOdds, 0) / movementSources.length : null;
      const consensusMovement = movementSources.length ? oddsMovement(firstMovementAverage, latestMovementAverage) : null;
      return {
        sport: group.sport, event: group.event, market: group.market, selection: group.selection,
        sourceCount: sources.length,
        firstObserved: observations[0] || "",
        latestObserved: observations[observations.length - 1] || "",
        spanMs: observations.length > 1 ? Date.parse(observations[observations.length - 1]) - Date.parse(observations[0]) : 0,
        currentAverage: currentOdds.length ? currentOdds.reduce((sum, value) => sum + value, 0) / currentOdds.length : null,
        movementSourceCount: movementSources.length,
        firstAverage: firstMovementAverage,
        latestMovementAverage,
        movementPct: consensusMovement ? consensusMovement.movementPct : null,
        trend: consensusMovement ? consensusMovement.trend : "insufficient-history",
        sources,
        excludedObservations
      };
    }).sort((first, second) =>
      first.sport.localeCompare(second.sport) || first.event.localeCompare(second.event) ||
      first.market.localeCompare(second.market) || first.selection.localeCompare(second.selection)
    );
  }

  function oddsSnapshotsForTrend(records, trend) {
    if (!Array.isArray(records) || !records.every(validOddsRecord)) {
      throw new TypeError("Odds history must contain validated odds records.");
    }
    if (!trend || typeof trend !== "object" ||
      !["sport", "event", "market", "selection"].every(key => typeof trend[key] === "string")) {
      throw new TypeError("An odds trend identity is required.");
    }
    return records.filter(record =>
      normalizeText(record.sport) === normalizeText(trend.sport) &&
      normalizeText(record.event) === normalizeText(trend.event) &&
      normalizeText(record.market) === normalizeText(trend.market) &&
      normalizeText(record.selection) === normalizeText(trend.selection)
    ).map(record => ({
      source: record.source,
      timestamp: record.timestamp,
      format: record.format,
      rawOdds: record.rawOdds,
      decimalOdds: record.decimalOdds,
      ...oddsDigitNumerology(record.rawOdds)
    })).sort((first, second) =>
      first.timestamp.localeCompare(second.timestamp) || first.source.localeCompare(second.source)
    );
  }

  function footballOddsTrendsForMatch(trends, home, away, date) {
    if (!Array.isArray(trends)) throw new TypeError("Odds trends must be a list.");
    if (!dateFromParts(date)) return [];
    const normalizedHome = normalizeText(home), normalizedAway = normalizeText(away);
    if (!normalizedHome || !normalizedAway) return [];
    return trends.filter(trend => {
      if (!trend || normalizeText(trend.sport) !== "football") return false;
      const event = String(trend.event || "");
      const eventDates = event.match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
      if (!eventDates.includes(date)) return false;
      const withoutDate = event.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
        .replace(/^[\s:·,;|()[\]{}-]+|[\s:·,;|()[\]{}-]+$/g, "");
      const teams = withoutDate.split(/\s+(?:vs?\.?|[-–—])\s+/i);
      if (teams.length !== 2) return false;
      return normalizeText(teams[0]) === normalizedHome && normalizeText(teams[1]) === normalizedAway;
    });
  }

  function oddsTrendFreshness(trend, now) {
    const observed = Date.parse(trend && trend.latestObserved || "");
    const currentTime = now === undefined ? Date.now() : Number(now);
    if (!Number.isFinite(observed) || !Number.isFinite(currentTime)) return "unknown";
    return currentTime - observed > ODDS_STALE_AFTER_MS ? "stale" : "current";
  }

  function ageAt(birthday, onDate) {
    const birth = dateFromParts(birthday);
    const at = dateFromParts(onDate);
    if (!birth || !at || birth > at) return null;
    let age = at.getUTCFullYear() - birth.getUTCFullYear();
    if (at.getUTCMonth() < birth.getUTCMonth() ||
      (at.getUTCMonth() === birth.getUTCMonth() && at.getUTCDate() < birth.getUTCDate())) age -= 1;
    return age;
  }

  function birthdayWithin(birthday, eventDate, days) {
    const birth = dateFromParts(birthday);
    const event = dateFromParts(eventDate);
    if (!birth || !event || !Number.isInteger(days) || days < 0) return false;
    const years = [event.getUTCFullYear() - 1, event.getUTCFullYear(), event.getUTCFullYear() + 1];
    return years.some(year => {
      const candidate = new Date(Date.UTC(year, birth.getUTCMonth(), birth.getUTCDate()));
      return Math.abs(candidate - event) <= days * 86400000;
    });
  }

  function makeSigilSvg(value, removeVowels) {
    const excluded = removeVowels ? new Set(["A", "E", "I", "O", "U"]) : new Set();
    const unique = [...new Set(lettersOf(value).split("").filter(letter => !excluded.has(letter)))];
    if (!unique.length) return { letters: [], svg: "" };
    const center = 120;
    const radius = 88;
    const points = unique.map(letter => {
      const index = letter.charCodeAt(0) - 65;
      const angle = (index / 26) * Math.PI * 2 - Math.PI / 2;
      return { letter, x: +(center + radius * Math.cos(angle)).toFixed(2), y: +(center + radius * Math.sin(angle)).toFixed(2) };
    });
    const path = points.length > 1
      ? points.map((point, index) => (index ? "L" : "M") + point.x + " " + point.y).join(" ") + " Z"
      : "M120 32 L128 48 L120 64 L112 48 Z";
    const markers = points.map(point => '<circle cx="' + point.x + '" cy="' + point.y + '" r="3.5"/>').join("");
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img" aria-label="Generated geometric sigil">' +
      '<rect width="240" height="240" rx="18" fill="#f8f8f5"/><circle cx="120" cy="120" r="96" fill="none" stroke="#deded6" stroke-width="1"/>' +
      '<path d="' + path + '" fill="none" stroke="#172033" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<g fill="#c08017">' + markers + '</g></svg>';
    return { letters: unique, svg };
  }

  function safeReadArray(key, validate, storage) {
    try {
      const store = storage || root.localStorage;
      const value = JSON.parse(store.getItem(key) || "[]");
      return Array.isArray(value) ? value.filter(validate) : [];
    } catch (error) {
      return [];
    }
  }

  const api = {
    angelNumberPatterns,
    ageAt,
    birthdayWithin,
    gcd,
    loShuGrid,
    makeSigilSvg,
    aggregateOddsTrends,
    oddsDigitNumerology,
    oddsSnapshotsForTrend,
    footballOddsTrendsForMatch,
    oddsTrendFreshness,
    analyzeFootballMatch,
    analyzeJerseyNumber,
    normalizeOddsToDecimal,
    parseOddsCsv,
    parseFootballRosterCsv,
    footballDateKeys,
    nameNumerology,
    numberMatches,
    normalizeSportsPercentages,
    sportsMatchCipherScores,
    sportsNameCipherScores,
    sportsNameScore,
    currentRivalryScore,
    rivalryMatchesForDate,
    normalizeText,
    phraseMatches,
    primeAnalysis,
    reduceNumber,
    safeReadArray,
    safeReadOddsRecords,
    validOddsRecord
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.NumberReaderAnalysis = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
