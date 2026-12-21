/* Talisman finder engine. Pure functions, no DOM, so it can be tested in Node.
   time = exact missing amounts / gathering rate. Collection progress and recipe
   materials come from the same mining, so the larger of the two counts, not the sum. */
(function (root) {
  const cum = a => { let s = 0; return [0, ...a.map(x => (s += x))]; };
  const DAY = 1200e3, EPOCH = 1560275700e3, YEAR = 372 * DAY; // SkyBlock calendar: 20 min days, 31 day months
  // [first day of year (0-based), length in days]
  const EVENTS = {
    "Spooky Festival": [[7 * 31 + 28, 3]], "Season of Jerry": [[11 * 31 + 23, 3]], "Jerry's Workshop": [[11 * 31, 31]],
    "Traveling Zoo": [[3 * 31, 3], [9 * 31, 3]], "New Year": [[11 * 31 + 28, 3]], "Hoppity's Hunt": [[0, 93]]
  };
  const HOURLY = ["Jacob's Farming Contest", "Dark Auction"]; // about once an hour, so never a real wait
  function nextEvent(name, now) {
    if (HOURLY.includes(name)) return { start: now, end: now + 36e5, live: true };
    const spans = EVENTS[name]; if (!spans) return null;
    const y = Math.floor((now - EPOCH) / YEAR); let best = null;
    for (const k of [y, y + 1]) for (const [d, len] of spans) {
      const start = EPOCH + k * YEAR + d * DAY, end = start + len * DAY;
      if (end > now && (!best || start < best.start)) best = { start, end, live: start <= now };
    }
    if (name === "Jerry's Workshop") { // also open for the whole of real-life December
      const d = new Date(now), Y = d.getUTCFullYear(), a = Date.UTC(Y, 11, 1), b = Date.UTC(Y + 1, 0, 1);
      if (now >= a && now < b) return { start: a, end: b, live: true };
    }
    return best;
  }
  function make(D) {
    const byId = Object.fromEntries(D.items.map(i => [i.id, i]));
    const lines = {}; D.items.forEach(i => (lines[i.line] = lines[i.line] || []).push(i));
    const skillCum = cum(D.xp.skill);
    const tierOf = (c, amt) => { let t = 0; for (const x of (D.collections[c] || [])) if (amt >= x) t++; return t; };
    const cloneState = s => ({ ...s, owned: { ...s.owned }, coll: { ...s.coll }, skills: { ...s.skills }, slayers: { ...s.slayers }, stock: { ...s.stock }, done: { ...s.done } });
    const best = (s, line) => (lines[line] || []).filter(i => s.owned[i.id]).sort((a, b) => b.ap - a.ap || b.tier - a.tier)[0] || null;
    const totalAP = s => Object.keys(lines).reduce((n, l) => n + (best(s, l)?.ap || 0), 0);
    const bagUsed = s => Object.keys(lines).filter(l => best(s, l)).length;
    const slots = s => D.slots.base + D.slots.perTier * D.slots.tiers.filter(t => tierOf("Redstone Dust", s.coll["Redstone Dust"] || 0) >= t).length + (+s.extraSlots || 0);
    /* Speed from what you wear. Only used to order the list, never shown.
       Mining time in ticks = strength * 30 / speed, never under 4. Spread breaks extra blocks per 100. */
    const UPTIME = .3; // share of the time spent breaking blocks: walking and respawns eat the rest
    function mined(s, m) {
      const own = D.gear.filter(g => (s.gear || {})[g.id]), lvl = +s.skills.Mining || 0;
      const sum = (l, k) => l.reduce((n, g) => n + (g[k] || 0), 0);
      const armors = [...own.filter(g => g.slot === "armor"), {}], rest = own.filter(g => g.slot !== "armor");
      return Math.max(...armors.map(a => {
        const l = [...rest, a], speed = Math.max(50, sum(l, "speed") + sum(l, "speedPerLevel") * lvl);
        const fortune = 4 * lvl + sum(l, "fortune") + sum(l, m.kind);
        const ticks = Math.max(4, Math.round(m.strength * 30 / speed));
        return 20 / ticks * (1 + sum(l, "spread") / 100) * m.base * (1 + fortune / 100) * 3600 * UPTIME;
      }));
    }
    const rate = (s, m) => {
      const x = D.materials[m]; if (!x) return 0;
      if (x.mine) return mined(s, x.mine);
      return (x.perHour || 0) * (x.chop ? D.gear.reduce((n, g) => (s.gear || {})[g.id] && g.chop ? Math.max(n, g.chop) : n, 1) : 1);
    };

    function path(s, it) {            // lower tiers still to make, then the item
      const out = [it]; let cur = it, g = 0;
      const have = best(s, it.line);
      while (cur.prev && byId[cur.prev] && !s.owned[cur.prev] && g++ < 32) {
        cur = byId[cur.prev];
        if (have && have.line === cur.line && have.tier >= cur.tier) break;
        out.unshift(cur);
      }
      return out;
    }
    function evaluate(s, it, now) {
      const have = best(s, it.line);
      if (s.owned[it.id] || (have && have.tier >= it.tier)) return null;
      const steps = path(s, it), need = {}, coll = {}, gates = {}, parts = [], events = new Set();
      let coins = 0, passive = 0, hours = 0, unverified = false, blocked = null, rough = false;
      const addGate = r => {
        if (!r || !r.type) return;
        if (r.type === "event") return void events.add(r.key);
        if (r.type === "collection") return void (coll[r.key] = Math.max(coll[r.key] || 0, r.tier));
        const k = r.type + ":" + (r.key || r.text || ""), v = r.level || 1;
        if (!gates[k] || gates[k].v < v) gates[k] = { ...r, k, v };
      };
      for (const st of steps) {
        if (st.obtainable === false) blocked = st.whyNot || "Not obtainable";
        if (st.verified === false) unverified = true;
        if (st.rough) rough = true;
        (st.unlocks || []).forEach(addGate); if (st.event) events.add(st.event);
        coins += st.coins || 0; passive += st.passiveH || 0;
        for (const [m, n] of Object.entries(st.raw || {})) need[m] = (need[m] || 0) + n;
        if (st.minutes) { hours += st.minutes / 60; parts.push({ kind: "task", label: st.name, text: st.basis || st.how, h: st.minutes / 60 }); }
      }
      // materials and collections share the same gathering
      const collOf = m => D.materials[m]?.collection, gathered = {}, bought = {}, matHours = {};
      for (const [m, n] of Object.entries(need)) {
        const mat = D.materials[m] || {}, left = Math.max(0, n - (+s.stock[m] || 0));
        if (left <= 0) { parts.push({ kind: "stock", m, label: mat.name || m, n, h: 0 }); continue; }
        if (mat.obtainable === false) blocked = blocked || (mat.name || m) + " is not obtainable";
        // small amounts are cheaper to buy, but bought items never raise a collection
        if (mat.npc && left <= 3 * (mat.npc.dailyLimit || 640) && !(mat.collection && coll[mat.collection] && (D.collections[mat.collection]?.[coll[mat.collection] - 1] || 0) > (+s.coll[mat.collection] || 0))) {
          coins += left * mat.npc.coinsEach; hours += .08; bought[m] = left; passive += 24 * (Math.ceil(left / (mat.npc.dailyLimit || 640)) - 1);
          parts.push({ kind: "buy", label: `Buy ${Math.ceil(left)} ${mat.name} from ${mat.npc.seller}`, h: .08 }); continue;
        }
        (mat.requirements || []).forEach(addGate); if (mat.event) events.add(mat.event);
        coins += (mat.coinsEach || 0) * left;
        const r = rate(s, m); if (!r) { rough = true; continue; }
        gathered[m] = left; matHours[m] = left / r;
      }
      for (const [c, t] of Object.entries(coll)) {
        const have = +s.coll[c] || 0, target = D.collections[c]?.[t - 1];
        if (target == null) { rough = true; continue; }
        const miss = Math.max(0, target - have);
        gates["collection:" + c] = { type: "collection", key: c, tier: t, k: "collection:" + c, met: miss === 0, miss, have, target, known: s.coll[c] != null };
        if (!miss) continue;
        const mats = Object.keys(D.materials).filter(m => collOf(m) === c), got = mats.reduce((x, m) => x + (gathered[m] || 0), 0);
        if (miss > got && mats.length) {
          const m = mats.sort((a, b) => rate(s, b) - rate(s, a))[0], r = rate(s, m);
          (D.materials[m].requirements || []).forEach(addGate);
          if (r) { gathered[m] = (gathered[m] || 0) + miss - got; matHours[m] = gathered[m] / r; }
        } else if (!mats.length) rough = true;
      }
      for (const m in gathered) {
        matHours[m] += .05; // getting there and setting up
        hours += matHours[m];
        parts.push({ kind: "gather", m, label: D.materials[m].name, n: Math.ceil(gathered[m]), need: need[m] || 0, stock: +s.stock[m] || 0, rate: rate(s, m), method: D.materials[m].method, h: matHours[m] });
      }
      const G = Object.values(gates).map(g => {
        if (g.type === "collection") return g;
        const R = D.rates; let met = true, h = 0, haveTxt = "";
        if (g.type === "skill") { const v = +s.skills[g.key] || 0; met = v >= g.v; haveTxt = v; if (!met) h = (skillCum[g.v] - skillCum[v]) / (R.skill[g.key] || 30000); }
        else if (g.type === "slayer") { const v = +s.slayers[g.key] || 0; met = v >= g.v; haveTxt = v; const x = D.xp.slayer[g.key] || []; if (!met) { const a = x[g.v - 1] || 1e6, b = v ? x[v - 1] : 0; h = (a - b) / (a <= 200 ? R.slayerEarly : a <= 5000 ? R.slayerMid : R.slayerLate); coins += (a - b) * R.slayerCoinsPerXp; } }
        else if (g.type === "hotm") { const v = +s.hotm || 0; met = v >= g.v; haveTxt = v; const x = cum(D.xp.hotm); if (!met) h = (x[g.v] - x[Math.max(1, v)]) / R.hotm; }
        else if (g.type === "catacombs") { const v = +s.catacombs || 0; met = v >= g.v; haveTxt = v; const x = cum(D.xp.catacombs); if (!met) h = (x[g.v] - x[v]) / R.catacombs; }
        else if (g.type === "sblevel") { const v = +s.level || 0; met = v >= g.v; haveTxt = v; if (!met) h = (g.v - v) * R.levelHours; }
        else { met = !!s.done[g.k]; h = met ? 0 : R.otherHours; }
        if (!met && h) { hours += h; parts.push({ kind: "gate", label: gateLabel(g), h }); }
        return { ...g, met, h, have: haveTxt };
      });
      const short = Math.max(0, coins - (+s.coins || 0));
      if (short) { const h = short / (+s.coinsPerHour || D.rates.coins); hours += h; parts.push({ kind: "coins", label: "Earn " + Math.round(short).toLocaleString("en") + " more coins", h }); }
      const ap = it.ap - (have?.ap || 0);
      const ev = [...events].map(n => ({ name: n, ...(nextEvent(n, now) || { unknown: true }) }));
      const waiting = ev.filter(e => !e.live);
      const unmet = G.filter(g => !g.met);
      hours = Math.max(hours, .05);
      const atLeast = unmet.some(g => g.type === "other");
      const state = blocked ? "no" : waiting.length ? "event" : unmet.length ? "locked" : "ready";
      return { it, steps, have, ap, hours, passive, coins, short, parts: parts.sort((a, b) => b.h - a.h), gates: G, unmet, events: ev, waiting, state, blocked, unverified, atLeast, rough, gathered, bought, need, perHour: ap / (hours + coins / 1e6), newSlot: !have };
    }
    function apply(s, r) {            // state after making the item
      const n = cloneState(s);
      for (const [m, g] of Object.entries(r.gathered)) { const c = D.materials[m]?.collection; if (c) n.coll[c] = (+n.coll[c] || 0) + g; }
      for (const [m, x] of Object.entries(r.need)) n.stock[m] = Math.max(0, (+n.stock[m] || 0) + (r.gathered[m] || 0) + (r.bought[m] || 0) - x);
      for (const g of r.gates) { if (g.type === "skill") n.skills[g.key] = Math.max(+n.skills[g.key] || 0, g.v); if (g.type === "slayer") n.slayers[g.key] = Math.max(+n.slayers[g.key] || 0, g.v); if (g.type === "hotm") n.hotm = Math.max(n.hotm, g.v); if (g.type === "catacombs") n.catacombs = Math.max(+n.catacombs || 0, g.v); if (g.type === "sblevel") n.level = Math.max(n.level, g.v); if (g.type === "other") n.done[g.k] = 1; }
      n.coins = Math.max(0, (+n.coins || 0) - r.coins);
      for (const i of lines[r.it.line]) if (i.tier < r.it.tier) delete n.owned[i.id];
      n.owned[r.it.id] = 1; return n;
    }
    const all = (s, now) => D.items.map(i => evaluate(s, i, now)).filter(Boolean);
    function plan(s, target, now, max = 40, mode = "value") {
      let cur = cloneState(s), out = [], ap = totalAP(cur), h = 0;
      while (out.length < max && ap < target) {
        const free = slots(cur) - bagUsed(cur);
        const c = all(cur, now).filter(r => (r.state === "ready" || r.state === "locked") && !r.rough && !r.atLeast && r.ap > 0 && (free > 0 || !r.newSlot));
        if (!c.length) break;
        c.sort(mode === "easy" ? (a, b) => a.hours - b.hours || b.ap - a.ap : (a, b) => b.perHour - a.perHour || a.hours - b.hours);
        const r = c[0]; cur = apply(cur, r); ap = totalAP(cur); h += r.hours;
        out.push({ ...r, totalAP: ap, totalH: h });
      }
      // things you only have to pay for come first
      const shop = r => r.state === "ready" && r.coins > 0 && r.parts.every(p => p.kind === "buy" || p.kind === "stock");
      out.forEach(r => (r.buy = shop(r)));
      out = [...out.filter(r => r.buy), ...out.filter(r => !r.buy)]; ap = totalAP(s); out.forEach(r => (r.totalAP = ap += r.ap));
      return { steps: out, ap, hours: h, reached: ap >= target, state: cur, full: slots(cur) - bagUsed(cur) <= 0 };
    }
    /* gear worth making first: it must save more time on this route than it costs */
    function gearFirst(s, target, now) {
      const base = plan(s, target, now).hours;
      return D.gear.filter(g => g.easy && !(s.gear || {})[g.id]).map(g => {
        const cost = Object.entries(g.raw).reduce((n, [m, x]) => n + Math.max(0, x - (+s.stock[m] || 0)) / rate(s, m), .1);
        return { g, saves: base - plan({ ...s, gear: { ...s.gear, [g.id]: 1 } }, target, now).hours - cost };
      }).filter(x => x.saves > 0).sort((a, b) => b.saves - a.saves).map(x => x.g);
    }
    return { gearFirst, byId, lines, evaluate, all, apply, plan, totalAP, bagUsed, slots, best, tierOf, rate };
  }
  function gateLabel(g) {
    const R = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV"];
    return g.type === "collection" ? g.key + " " + (R[g.tier] || g.tier) : g.type === "skill" ? g.key + " " + g.v : g.type === "slayer" ? g.key + " Slayer " + g.v : g.type === "hotm" ? "HOTM " + g.v : g.type === "catacombs" ? "Catacombs " + g.v : g.type === "sblevel" ? "SkyBlock level " + g.v : g.text || g.key;
  }
  root.Finder = { make, nextEvent, gateLabel, EVENTS };
})(typeof window === "undefined" ? globalThis : window);
