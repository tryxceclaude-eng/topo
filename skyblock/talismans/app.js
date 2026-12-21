const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const RC = r => `var(--r-${String(r).toLowerCase().replace("very ", "").replace("supreme", "mythic")})`;
const SC = { ready: "var(--ready)", event: "var(--close)", locked: "var(--close)", no: "var(--far)" };
const ST = { ready: "Unlocked", event: "Event only", locked: "Needs an unlock", no: "Not obtainable" };
const num = n => Math.round(n).toLocaleString("en");
const fh = h => h < 1 ? Math.max(1, Math.round(h * 60)) + " min" : h < 10 ? h.toFixed(1).replace(".0", "") + " h" : h < 1000 ? Math.round(h) + " h" : "1000+ h";
const wait = ms => { const m = Math.max(0, ms) / 6e4; return m < 60 ? Math.round(m) + " min" : m < 1440 ? Math.floor(m / 60) + " h " + Math.round(m % 60) + " min" : Math.floor(m / 1440) + " d " + Math.round(m % 1440 / 60) + " h"; };
const KEY = "talisman-finder-v2";
let D, F, P, preset, tab = "route", target = 0, mode = "value", open = null, q = "", filt = "all";
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ P, target, mode })); } catch (e) {} };

function work(r) {
  if (!r.parts.some(p => p.h > 0) && !r.short) return r.it.how.replace(/ \([^)]*\d[^)]*\)+/, "");
  const top = r.parts.filter(p => p.h > 0).slice(0, 2).map(p => p.kind === "gather" ? `${num(p.n)} ${p.label}` : p.kind === "task" ? p.label : p.label);
  const c = r.coins && !r.short ? `${num(r.coins)} coins` : "";
  return [...top, c].filter(Boolean).slice(0, 2).join(", ") || "You have everything for this";
}
function detail(r) {
  const it = r.it, rows = r.parts.map(p => {
    if (p.kind === "gather") return `<tr><td>${num(p.n)} ${esc(p.label)}<small>${p.need && p.n > p.need + 1 ? `${num(p.need)} for the recipe, the rest to reach the collection. ` : ""}${esc(p.method)}</small></td><td class="r"><input class="num" type="number" min="1" data-rate="${esc(p.m)}" value="${Math.round(p.rate)}" aria-label="${esc(p.label)} per hour"> /h</td><td class="r">${fh(p.h)}</td></tr>`;
    if (p.kind === "stock") return `<tr><td>${num(p.n)} ${esc(p.label)}</td><td class="r">in stock</td><td class="r"></td></tr>`;
    return `<tr><td>${esc(p.label)}${p.text ? `<small>${esc(p.text)}</small>` : ""}</td><td></td><td class="r">${fh(p.h)}</td></tr>`;
  }).join("");
  const gates = r.gates.map(g => `<li class="${g.met ? "" : "no"}"><span class="d" style="--c:${g.met ? "var(--ready)" : "var(--far)"}"></span>${g.type === "other" ? `<label class="tg"><input type="checkbox" class="ck" data-done="${esc(g.k)}" ${g.met ? "checked" : ""}> ${esc(g.text)}</label>` : esc(Finder.gateLabel(g))}${g.type === "collection" ? `<span class="mono" style="color:var(--t3);font-size:12px">${num(g.have)} of ${num(g.target)}${g.known ? "" : ", not filled in"}</span>` : g.have !== "" && g.have != null ? `<span class="mono" style="color:var(--t3);font-size:12px">you: ${esc(g.have)}</span>` : ""}</li>`).join("");
  return `<dl class="dl">
    <dt>Effect</dt><dd>${esc(it.effect)}</dd>
    ${r.steps.length > 1 ? `<dt>Path</dt><dd>${r.steps.map(s => esc(s.name)).join(", then ")}</dd>` : ""}
    <dt>How</dt><dd>${r.steps.map(s => `<div>${r.steps.length > 1 ? `<span style="color:var(--t3)">${esc(s.name)}:</span> ` : ""}${esc(s.how)}</div>`).join("")}</dd>
    ${gates ? `<dt>Unlocks</dt><dd><ul class="reqs">${gates}</ul></dd>` : ""}
    ${rows ? `<dt>Time</dt><dd><table class="bd">${rows}</table></dd>` : ""}
    ${r.coins ? `<dt>Coins</dt><dd>${num(r.coins)}</dd>` : ""}
    ${r.passive ? `<dt>Waiting</dt><dd>${fh(r.passive)} in the forge, you can do other things</dd>` : ""}
    ${r.events.length ? `<dt>Event</dt><dd>${r.events.map(e => esc(e.name) + (e.unknown ? ", no fixed date" : e.live ? ", running now" : `, starts in ${wait(e.start - Date.now())}`)).join("<br>")}</dd>` : ""}
    ${r.blocked ? `<dt>Blocked</dt><dd>${esc(r.blocked)}</dd>` : ""}
    ${it.conflicts ? `<dt>Note</dt><dd style="color:var(--t2)">${esc(it.conflicts)}</dd>` : ""}
  </dl><div class="src"><a href="${esc(it.url)}" target="_blank" rel="noopener">Wiki page</a>${r.unverified ? `<span style="color:var(--close)">Source not fully confirmed</span>` : ""}
  ${r.blocked ? "" : `<button class="btn ghost" data-got="${esc(it.id)}">I have it</button>`}</div>`;
}
function row(r, i, cum) {
  const it = r.it, o = open === it.id, sub = r.state === "locked" ? "Needs " + r.unmet.map(Finder.gateLabel).join(", ") : r.state === "event" ? r.waiting.map(e => e.name + (e.unknown ? "" : " in " + wait(e.start - Date.now()))).join(", ") : r.state === "no" ? r.blocked : r.events[0]?.live && r.events[0].name === "Jerry's Workshop" ? `Jerry's Workshop closes in ${wait(r.events[0].end - Date.now())}` : r.have ? "Upgrades your " + r.have.name : it.effect;
  return `<div class="item ${o ? "open" : ""}" data-id="${esc(it.id)}"><div class="head" role="button" tabindex="0" aria-expanded="${o}">
    <span class="rk">${i + 1}</span><span class="dot" style="--c:${SC[r.state]}" title="${ST[r.state]}"></span>
    <span><span class="nm">${esc(it.name)}</span><span class="sub">${esc(sub)}</span></span>
    <span class="work">${esc(r.state === "no" ? "" : work(r))}</span>
    <span class="gain" style="color:${RC(it.rarity)}" title="${esc(it.rarity)}">+${r.ap} AP</span>
    <span class="time">${r.state === "no" || r.rough ? "unknown" : (r.atLeast ? "over " : "") + fh(r.hours)}</span><span class="cum">${cum ?? ""}</span></div>
    ${o ? `<div class="body">${detail(r)}</div>` : ""}</div>`;
}
const list = rows => rows.length ? `<div class="list">${rows.join("")}</div>` : `<div class="list"><div class="empty">Nothing here</div></div>`;

function summary(plan) {
  const ap = F.totalAP(P), used = F.bagUsed(P), sl = F.slots(P), n = plan.steps[0];
  $("meta").textContent = `${P.name}, ironman. Game data ${D.version}, ${D.updated}`;
  $("do").innerHTML = n ? `<div class="k">Make this next</div><h2>${esc(n.it.name)}</h2><div class="sm">+${n.ap} Accessory Power in about ${fh(n.hours)}. ${esc(n.it.effect)}</div>
    <ul>${n.parts.filter(p => p.h > 0).slice(0, 4).map(p => `<li><span>${p.kind === "gather" ? num(p.n) + " " : ""}${esc(p.label)}</span><span>${fh(p.h)}</span></li>`).join("") || `<li><span>${esc(n.it.how)}</span><span></span></li>`}</ul>
    <button class="btn" data-got="${esc(n.it.id)}">I have it, next</button>` : `<div class="k">You reached your target. Raise it below</div>`;
  $("apNow").textContent = ap; $("apSub").textContent = `Accessory Power, ${used} of ${sl} slots used`;
  const own = Object.keys(F.lines).map(l => F.best(P, l)).filter(Boolean).sort((a, b) => b.ap - a.ap);
  const nx = plan.steps.filter(s => s.newSlot).slice(0, Math.max(0, sl - own.length));
  $("slots").innerHTML = Array.from({ length: Math.min(96, sl) }, (_, i) => own[i] ? `<div class="slot f" style="--c:${RC(own[i].rarity)}" title="${esc(own[i].name)}"></div>` : nx[i - own.length] ? `<div class="slot n" style="--c:${RC(nx[i - own.length].it.rarity)}" title="Planned: ${esc(nx[i - own.length].it.name)}"></div>` : `<div class="slot"></div>`).join("");
  $("legend").innerHTML = ["Common", "Uncommon", "Rare", "Epic", "Legendary"].map(r => `<span><i style="--c:${RC(r)}"></i>${r}</span>`).join("") + "<span>Dashed: planned</span>";
  $("nextLine").innerHTML = plan.steps.length ? `${plan.reached ? "" : "Best reachable: "}<b>${plan.ap} AP</b> after ${plan.steps.length} items, about <b>${fh(plan.hours)}</b> of play${plan.full ? ". Your bag is then full, so more Redstone is needed" : ""}` : "";
}
const VIEWS = {
  route(plan) {
    return `<div class="tools"><span class="lb">Target</span><div class="seg">${[50, 100, 150, 200, 300].map(t => `<button data-target="${t}" class="${target === t ? "on" : ""}">${t} AP</button>`).join("")}</div>
      <div class="seg"><button data-mode="value" class="${mode === "value" ? "on" : ""}">Fastest route</button><button data-mode="easy" class="${mode === "easy" ? "on" : ""}">Quick wins first</button></div></div>
      <p class="note">Every step already counts what earlier steps gathered. Mining for one recipe also raises the collection for the next. The last column is your running total</p>${list(plan.steps.map((r, i) => row(r, i, r.totalAP + " AP")))}`;
  },
  all(plan, res) {
    const n = q.toLowerCase(), ord = { ready: 0, locked: 1, event: 2, no: 3 };
    const rows = res.filter(r => (filt === "all" ? r.state !== "no" : r.state === filt) && (!n || (r.it.name + r.it.effect + r.it.how).toLowerCase().includes(n))).sort((a, b) => (filt === "all" ? 0 : ord[a.state] - ord[b.state]) || a.rough - b.rough || a.hours - b.hours);
    return `<div class="tools"><div class="seg">${[["all", "All"], ["ready", "Unlocked"], ["locked", "Needs an unlock"], ["event", "Event only"], ["no", "Not obtainable"]].map(([k, l]) => `<button data-filt="${k}" class="${filt === k ? "on" : ""}">${l} ${res.filter(r => k === "all" ? r.state !== "no" : r.state === k).length}</button>`).join("")}</div>
      <input class="search" id="q" type="search" placeholder="Search" aria-label="Search accessories" value="${esc(q)}"></div>${list(rows.map((r, i) => row(r, i)))}`;
  },
  events(plan, res) {
    const by = {}; res.filter(r => r.state !== "no").forEach(r => r.events.forEach(e => (by[e.name] = by[e.name] || { e, r: [] }).r.push(r)));
    return Object.values(by).sort((a, b) => (a.e.unknown ? 9e15 : a.e.start) - (b.e.unknown ? 9e15 : b.e.start)).map(({ e, r }) => `<p class="count" style="margin-top:16px"><b style="color:var(--t1);font-weight:500">${esc(e.name)}</b>, ${e.unknown ? "no fixed date" : e.live ? "running now, ends in " + wait(e.end - Date.now()) : `${new Date(e.start).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}, in ${wait(e.start - Date.now())}`}</p>${list(r.sort((a, b) => a.hours - b.hours).map((x, i) => row(x, i)))}`).join("");
  },
  profile() {
    const f = (l, attr, v, hint) => `<label class="fld"><span>${esc(l)} ${hint ? `<small>${esc(hint)}</small>` : ""}</span><input class="num" type="number" min="0" ${attr} value="${v ?? ""}" placeholder="?"></label>`;
    const mats = Object.entries(D.materials).filter(([m]) => D.items.some(i => i.raw && i.raw[m])).sort((a, b) => a[1].name.localeCompare(b[1].name));
    return `<div class="block"><h3>Accessories you have</h3><p class="hint">Tick the highest one of each line</p><div class="grid">${D.items.filter(i => i.obtainable !== false || P.owned[i.id]).sort((a, b) => a.name.localeCompare(b.name)).map(i => `<label class="tg"><input type="checkbox" class="ck" data-own="${esc(i.id)}" ${P.owned[i.id] ? "checked" : ""}> ${esc(i.name)}</label>`).join("")}</div></div>
      <div class="block"><h3>Levels</h3><p class="hint">Changes save as you type</p><div class="grid">${Object.keys(D.rates.skill).map(k => f(k, `data-p="skills.${k}"`, P.skills[k])).join("")}${Object.keys(D.xp.slayer).map(k => f(k + " Slayer", `data-p="slayers.${k}"`, P.slayers[k])).join("")}${f("HOTM", 'data-p="hotm"', P.hotm)}${f("Catacombs", 'data-p="catacombs"', P.catacombs)}${f("SkyBlock level", 'data-p="level"', P.level)}${f("Coins", 'data-p="coins"', P.coins)}${f("Coins per hour", 'data-p="coinsPerHour"', P.coinsPerHour)}${f("Extra bag slots", 'data-p="extraSlots"', P.extraSlots)}</div></div>
      <div class="block"><h3>Collections</h3><p class="hint">Total amounts from the collection menu. Empty counts as 0</p><div class="grid">${Object.keys(D.collections).sort().map(k => f(k, `data-p="coll.${k}"`, P.coll[k])).join("")}</div></div>
      <div class="block"><h3>Materials in your sacks and chests</h3><p class="hint">Raw amounts. 1 enchanted item is usually 160 raw. This shortens the times the most</p><div class="grid">${mats.map(([m, x]) => f(x.name, `data-p="stock.${m}"`, P.stock[m])).join("")}</div></div>
      <button class="btn ghost" id="reset">Reset to my SkyCrypt profile</button>`;
  }
};
function render() {
  const res = F.all(P, Date.now()), plan = F.plan(P, target, Date.now(), 40, mode);
  summary(plan);
  $("tabs").innerHTML = [["route", "Route"], ["all", "All accessories"], ["events", "Events"], ["profile", "My profile"]].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("");
  $("view").innerHTML = VIEWS[tab](plan, res);
}
const got = id => { const it = F.byId[id]; F.lines[it.line].forEach(i => { if (i.tier <= it.tier) delete P.owned[i.id]; }); P.owned[id] = 1; };
document.addEventListener("click", e => {
  const b = e.target.closest("[data-tab],[data-target],[data-mode],[data-filt],[data-got],#reset"), h = e.target.closest(".head");
  if (b) {
    const d = b.dataset;
    if (d.tab) { tab = d.tab; open = null; } if (d.target) target = +d.target; if (d.mode) mode = d.mode; if (d.filt) filt = d.filt;
    if (d.got) { got(d.got); open = null; } if (b.id === "reset") P = JSON.parse(JSON.stringify(preset));
  } else if (h) { const id = h.parentElement.dataset.id; open = open === id ? null : id; } else return;
  save(); render();
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("head")) { e.preventDefault(); e.target.click(); } });
document.addEventListener("input", e => { if (e.target.id === "q") { q = e.target.value; const p = e.target.selectionStart; render(); $("q").focus(); try { $("q").setSelectionRange(p, p); } catch (x) {} } });
document.addEventListener("change", e => {
  const t = e.target, d = t.dataset;
  if (d.rate) { P.rates[d.rate] = +t.value || undefined; save(); render(); }
  else if (d.done) { if (t.checked) P.done[d.done] = 1; else delete P.done[d.done]; save(); render(); }
  else if (d.own) { if (t.checked) P.owned[d.own] = 1; else delete P.owned[d.own]; save(); summary(F.plan(P, target, Date.now(), 40, mode)); }
  else if (d.p) { const i = d.p.indexOf("."), v = t.value === "" ? undefined : +t.value; if (i < 0) P[d.p] = v || 0; else P[d.p.slice(0, i)][d.p.slice(i + 1)] = v; save(); summary(F.plan(P, target, Date.now(), 40, mode)); }
});
Promise.all(["data.json", "profile.json"].map(f => fetch(f + "?v=" + Date.now()).then(r => r.json()))).then(([d, p]) => {
  D = d; preset = p; F = Finder.make(D);
  let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  P = s?.P || JSON.parse(JSON.stringify(p)); target = s?.target || 100; mode = s?.mode || "value";
  $("foot").textContent = `${D.items.length} accessories. Rarity, unlocks and recipes come from Hypixel's API and the NotEnoughUpdates item data. Gathering speeds are estimates: change them in any row`;
  render(); setInterval(() => { if (tab === "events") render(); }, 6e4);
}).catch(e => { $("view").innerHTML = `<div class="empty">Couldn't load the data: ${esc(e.message)}</div>`; });
