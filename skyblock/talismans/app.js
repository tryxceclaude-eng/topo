const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const RC = r => `var(--r-${String(r).toLowerCase().replace("very ", "").replace("supreme", "mythic")})`;
const SC = { ready: "var(--ready)", event: "var(--close)", locked: "var(--close)", no: "var(--far)" };
const ST = { ready: "Unlocked", event: "Event only", locked: "Needs an unlock", no: "Not obtainable" };
const num = n => Math.round(n).toLocaleString("en");
const fh = h => h < 1 ? Math.max(1, Math.round(h * 60)) + " min" : h < 10 ? h.toFixed(1).replace(".0", "") + " h" : h < 1000 ? Math.round(h) + " h" : "1000+ h";
const wait = ms => { const m = Math.max(0, ms) / 6e4; return m < 60 ? Math.round(m) + " min" : m < 1440 ? Math.floor(m / 60) + " h " + Math.round(m % 60) + " min" : Math.floor(m / 1440) + " d " + Math.round(m % 1440 / 60) + " h"; };
const KEY = "talisman-finder-v2";
let D, F, P, preset, tab = "route", target = 0, open = null, q = "", filt = "all";
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ P, target })); } catch (e) {} };

const line = p => p.kind === "gather" ? `${num(p.n)} ${p.label}` : p.label;
const buyText = r => (r.parts.find(p => p.kind === "buy")?.label || r.it.how.replace(/ \([^)]*\d[^)]*\)+/, "").replace(/: [\d,]+ coins$/, "")) + `, ${num(r.coins)} coins`;
const first = s => s.split(/(?<=[a-z)\d])[.;] /)[0].replace(/ \((?=[^)]*\d)[^)]*,[^)]*\)/g, "").replace(/\.$/, "");
function work(r) {
  if (r.state === "no") return r.blocked;
  if (!r.parts.some(p => p.h > 0) || r.parts.every(p => p.kind === "buy" || p.kind === "stock")) return r.coins ? buyText(r) : first(r.it.how);
  const task = r.parts.find(p => p.kind === "task");
  return task && r.parts.length === 1 ? first(r.it.how) : r.parts.filter(p => p.kind !== "stock" && p.kind !== "coins").map(line).slice(0, 3).join(", ");
}
function detail(r) {
  const it = r.it, mats = r.parts.filter(p => p.kind === "gather" || p.kind === "buy").map(p => `<li>${esc(line(p))}${p.method ? `<span style="color:var(--t3)">${esc(p.method)}</span>` : ""}</li>`).join("");
  const gates = r.gates.map(g => `<li class="${g.met ? "" : "no"}"><span class="d" style="--c:${g.met ? "var(--ready)" : "var(--far)"}"></span>${g.type === "other" ? `<label class="tg"><input type="checkbox" class="ck" data-done="${esc(g.k)}" ${g.met ? "checked" : ""}> ${esc(g.text)}</label>` : esc(Finder.gateLabel(g))}${g.type === "collection" ? `<span class="mono" style="color:var(--t3);font-size:12px">${num(g.have)} of ${num(g.target)}</span>` : g.have !== "" && g.have != null ? `<span class="mono" style="color:var(--t3);font-size:12px">you: ${esc(g.have)}</span>` : ""}</li>`).join("");
  return `<dl class="dl">
    <dt>How</dt><dd>${r.steps.map(s => `<div>${r.steps.length > 1 ? `<span style="color:var(--t3)">${esc(s.name)}:</span> ` : ""}${esc(s.how)}</div>`).join("")}</dd>
    ${mats ? `<dt>Get</dt><dd><ul class="reqs">${mats}</ul></dd>` : ""}
    ${gates ? `<dt>Unlocks</dt><dd><ul class="reqs">${gates}</ul></dd>` : ""}
    ${r.coins ? `<dt>Coins</dt><dd>${num(r.coins)}</dd>` : ""}
    ${r.events.length ? `<dt>Event</dt><dd>${r.events.map(e => esc(e.name) + (e.unknown ? ", no fixed date" : e.live ? ", running now" : `, starts in ${wait(e.start - Date.now())}`)).join("<br>")}</dd>` : ""}
    <dt>Effect</dt><dd>${esc(it.effect)}</dd>
    ${it.conflicts ? `<dt>Note</dt><dd style="color:var(--t2)">${esc(it.conflicts)}</dd>` : ""}
  </dl><div class="src"><a href="${esc(it.url)}" target="_blank" rel="noopener">Wiki page</a>${r.unverified ? `<span style="color:var(--close)">Source not fully confirmed</span>` : ""}</div>`;
}
function row(r, i) {
  const it = r.it, o = open === it.id, ws = r.events.find(e => e.live && e.name === "Jerry's Workshop");
  const sub = r.state === "event" ? r.waiting.map(e => e.name + (e.unknown ? "" : " in " + wait(e.start - Date.now()))).join(", ") : [ws && `Closes in ${wait(ws.end - Date.now())}`, r.have && `Upgrades your ${r.have.name}`].filter(Boolean).join(". ");
  return `<div class="item ${o ? "open" : ""}" data-id="${esc(it.id)}"><div class="head" role="button" tabindex="0" aria-expanded="${o}">
    <span class="rk">${i + 1}</span>
    <span><span class="nm">${esc(it.name)}</span><span class="sub">${esc(work(r))}</span>${sub ? `<span class="sub" style="color:var(--close)">${esc(sub)}</span>` : ""}</span>
    <span class="gain" style="color:${RC(it.rarity)}" title="${esc(it.rarity)}">+${r.ap}</span>
    ${r.blocked ? "<span></span>" : `<label class="own" title="I have it"><input type="checkbox" data-got="${esc(it.id)}" aria-label="I have ${esc(it.name)}"></label>`}</div>
    ${o ? `<div class="body">${detail(r)}</div>` : ""}</div>`;
}
const list = rows => rows.length ? `<div class="list">${rows.join("")}</div>` : `<div class="list"><div class="empty">Nothing here</div></div>`;

function summary(plan) {
  const ap = F.totalAP(P), used = F.bagUsed(P), sl = F.slots(P), buys = plan.steps.filter(s => s.buy), n = plan.steps[0];
  $("meta").textContent = `${P.name}, ironman`;
  $("do").innerHTML = !n ? `<div class="k">You reached your target. Raise it below</div>` : buys.length ? `<div class="k">Next</div><h2>Buy ${buys.length === 1 ? buys[0].it.name : buys.length + " talismans"}</h2><div class="sm">+${buys.reduce((x, r) => x + r.ap, 0)} Accessory Power for ${num(buys.reduce((x, r) => x + r.coins, 0))} coins</div>`
    : `<div class="k">Next</div><h2>${esc(n.it.name)}</h2><div class="sm">${esc(work(n))}</div>`;
  $("apNow").textContent = ap; $("apSub").textContent = `Accessory Power, ${used} of ${sl} slots used`;
  const own = Object.keys(F.lines).map(l => F.best(P, l)).filter(Boolean).sort((a, b) => b.ap - a.ap);
  const nx = plan.steps.filter(s => s.newSlot).slice(0, Math.max(0, sl - own.length));
  const cell = (it, cls, s) => `<div class="slot ${cls}" style="--c:${RC(it.rarity)}" tabindex="0" data-slot="${esc(it.id)}" data-sub="${esc(s)}" aria-label="${esc(it.name + ", " + s)}"></div>`;
  $("tip").classList.remove("on");
  $("slots").innerHTML = Array.from({ length: Math.min(96, sl) }, (_, i) => { const r = nx[i - own.length]; return own[i] ? cell(own[i], "f", `${own[i].rarity}, +${own[i].ap}`) : r ? cell(r.it, "n", `Next: ${work(r)}`) : `<div class="slot"></div>`; }).join("");
  $("legend").innerHTML = ["Common", "Uncommon", "Rare", "Epic", "Legendary"].map(r => `<span><i style="--c:${RC(r)}"></i>${r}</span>`).join("") + "<span>Dashed: next</span>";
  $("nextLine").innerHTML = plan.steps.length ? `<b>${plan.ap}</b> after the ${plan.steps.length} below${plan.full ? ". Your bag is then full, so more Redstone is needed" : ""}` : "";
}
const VIEWS = {
  route(plan) {
    const buys = plan.steps.filter(r => r.buy), rest = plan.steps.filter(r => !r.buy), gear = F.gearFirst(P, target, Date.now());
    const h = x => `<p class="gh">${x}</p>`;
    return `<div class="tools"><span class="lb">Target</span><div class="seg">${[50, 100, 150, 200, 300].map(t => `<button data-target="${t}" class="${target === t ? "on" : ""}">${t}</button>`).join("")}</div></div>
      ${buys.length ? h("Buy now") + list(buys.map((r, i) => row(r, i))) : ""}
      ${gear.length ? h("Make this first, it speeds up the rest") + list(gear.map(g => `<div class="item"><div class="head" style="cursor:default"><span class="rk"></span><span><span class="nm">${esc(g.name)}</span><span class="sub">${esc(g.how)}</span></span><span></span><label class="own" title="I have it"><input type="checkbox" data-gear="${esc(g.id)}" aria-label="I have ${esc(g.name)}"></label></div></div>`)) : ""}
      ${rest.length ? h(buys.length ? "Then, in this order" : "Next, in this order") + list(rest.map((r, i) => row(r, i))) : ""}`;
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
      <div class="block"><h3>Gear</h3><p class="hint">Used to decide what is easy for you</p><div class="grid">${D.gear.map(g => `<label class="tg"><input type="checkbox" class="ck" data-gear="${esc(g.id)}" ${P.gear[g.id] ? "checked" : ""}> ${esc(g.name)}</label>`).join("")}</div></div>
      <div class="block"><h3>Levels</h3><p class="hint">Changes save as you type</p><div class="grid">${Object.keys(D.rates.skill).map(k => f(k, `data-p="skills.${k}"`, P.skills[k])).join("")}${Object.keys(D.xp.slayer).map(k => f(k + " Slayer", `data-p="slayers.${k}"`, P.slayers[k])).join("")}${f("HOTM", 'data-p="hotm"', P.hotm)}${f("Catacombs", 'data-p="catacombs"', P.catacombs)}${f("SkyBlock level", 'data-p="level"', P.level)}${f("Coins", 'data-p="coins"', P.coins)}${f("Extra bag slots", 'data-p="extraSlots"', P.extraSlots)}</div></div>
      <div class="block"><h3>Collections</h3><p class="hint">Total amounts from the collection menu. Empty counts as 0</p><div class="grid">${Object.keys(D.collections).sort().map(k => f(k, `data-p="coll.${k}"`, P.coll[k])).join("")}</div></div>
      <div class="block"><h3>Materials in your sacks and chests</h3><p class="hint">Raw amounts. 1 enchanted item is usually 160 raw.</p><div class="grid">${mats.map(([m, x]) => f(x.name, `data-p="stock.${m}"`, P.stock[m])).join("")}</div></div>
      <button class="btn ghost" id="reset">Reset to my SkyCrypt profile</button>`;
  }
};
function render() {
  const res = F.all(P, Date.now()), plan = F.plan(P, target, Date.now(), 60);
  summary(plan);
  $("tabs").innerHTML = [["route", "Next"], ["all", "All accessories"], ["events", "Events"], ["profile", "My profile"]].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("");
  $("view").innerHTML = VIEWS[tab](plan, res);
}
const got = id => { const it = F.byId[id]; F.lines[it.line].forEach(i => { if (i.tier <= it.tier) delete P.owned[i.id]; }); P.owned[id] = 1; };
/* Name of the slot under the pointer. Shows at once and stays while crossing the gaps between slots */
function tip(slot) {
  const el = $("tip"); document.querySelectorAll(".slot.hot").forEach(x => x.classList.remove("hot"));
  if (!slot) return el.classList.remove("on");
  slot.classList.add("hot");
  el.innerHTML = `<b>${esc(F.byId[slot.dataset.slot].name)}</b><span>${esc(slot.dataset.sub)}</span>`;
  const s = slot.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, above = s.top > h + 16;
  el.style.left = Math.min(innerWidth - w - 8, Math.max(8, s.left + s.width / 2 - w / 2)) + "px";
  el.style.top = (above ? s.top - h - 8 : s.bottom + 8) + "px";
  el.classList.add("on");
}
$("slots").addEventListener("pointerover", e => { const s = e.target.closest(".slot"); if (s) tip(s.dataset.slot ? s : null); });
$("slots").addEventListener("pointerleave", e => { if (e.pointerType !== "touch") tip(null); });
$("slots").addEventListener("focusin", e => tip(e.target.closest("[data-slot]")));
$("slots").addEventListener("focusout", () => tip(null));
addEventListener("scroll", () => tip(null), { passive: true });
document.addEventListener("click", e => {
  const b = e.target.closest("[data-tab],[data-target],[data-filt],#reset"), h = e.target.closest(".head");
  if (b) {
    const d = b.dataset;
    if (d.tab) { tab = d.tab; open = null; } if (d.target) target = +d.target; if (d.filt) filt = d.filt;
    if (b.id === "reset") P = JSON.parse(JSON.stringify(preset));
  } else if (h && !e.target.closest("label")) { const id = h.parentElement.dataset.id; open = open === id ? null : id; } else return;
  save(); render();
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.classList.contains("head")) { e.preventDefault(); e.target.click(); } });
document.addEventListener("input", e => { if (e.target.id === "q") { q = e.target.value; const p = e.target.selectionStart; render(); $("q").focus(); try { $("q").setSelectionRange(p, p); } catch (x) {} } });
document.addEventListener("change", e => {
  const t = e.target, d = t.dataset;
  if (d.got) { got(d.got); open = null; save(); render(); }
  else if (d.gear) { P.gear[d.gear] = t.checked ? 1 : 0; save(); render(); }
  else if (d.done) { if (t.checked) P.done[d.done] = 1; else delete P.done[d.done]; save(); render(); }
  else if (d.own) { if (t.checked) P.owned[d.own] = 1; else delete P.owned[d.own]; save(); summary(F.plan(P, target, Date.now(), 60)); }
  else if (d.p) { const i = d.p.indexOf("."), v = t.value === "" ? undefined : +t.value; if (i < 0) P[d.p] = v || 0; else P[d.p.slice(0, i)][d.p.slice(i + 1)] = v; save(); summary(F.plan(P, target, Date.now(), 60)); }
});
Promise.all(["data.json", "profile.json"].map(f => fetch(f + "?v=" + Date.now()).then(r => r.json()))).then(([d, p]) => {
  D = d; preset = p; F = Finder.make(D);
  let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  P = s?.P || JSON.parse(JSON.stringify(p)); target = s?.target || 100;
  if ((P.v || 0) < p.v) { // newer screenshots: take the higher collection numbers, keep what was ticked
    const c = { ...p.coll }; for (const k in P.coll) c[k] = Math.max(+P.coll[k] || 0, c[k] || 0);
    P = { ...JSON.parse(JSON.stringify(p)), owned: { ...p.owned, ...P.owned }, stock: P.stock || {}, done: { ...p.done, ...P.done }, skills: P.skills, slayers: P.slayers, coll: c };
  }
  $("foot").textContent = `${D.items.length} accessories. Rarity, unlocks and recipes come from Hypixel's API and the NotEnoughUpdates item data. The order is an estimate based on your gear, collections and coins`;
  render(); setInterval(() => { if (tab === "events") render(); }, 6e4);
}).catch(e => { $("view").innerHTML = `<div class="empty">Couldn't load the data: ${esc(e.message)}</div>`; });
