// PRISM sur iPhone. La page ne calcule rien : elle demande au moteur (le modèle Swift de l'app Mac, compilé)
// la description de chaque écran, la dessine, et lui renvoie ce que l'on saisit. Tout reste sur le téléphone.
import { loadEngine, minimalWasi } from "./engine.mjs";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
const pad = (v) => String(v).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const SHORTCUT = "PRISM Dépôt";
// Les pictogrammes : des tracés fixes, dessinés au trait.
const ICONS = {
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/>', list: '<path d="M5 7h14M5 12h14M5 17h14"/>', budget: '<circle cx="12" cy="12" r="8"/><path d="M12 4v8l6 4"/>',
  more: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  transfer: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>', in: '<path d="M12 5v13M6 12l6 6 6-6"/>', out: '<path d="M12 5v13M6 12l6 6 6-6"/>', up: '<path d="M12 19V6M6 12l6-6 6 6"/>', people: '<circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.3"/><path d="M3.5 19c.6-3 2.8-4.5 5.5-4.5s4.900 1.500 5.500 4.500M15.500 14.700c2.300 0 4 1.300 4.700 3.800"/>',
  question: '<path d="M9.2 9.200a3 3 0 115 2.200c-1 .800-2.200 1.400-2.200 2.900"/><circle cx="12" cy="17.600" r=".6"/>', filter: '<path d="M4 6h16l-6 7v5l-4 1v-6z"/>', note: '<path d="M5 19l1-4L16 5l3 3L9 18z"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>', wallet: '<rect x="3.500" y="6" width="17" height="12" rx="2.500"/><path d="M15.500 12h2"/>', repeat: '<path d="M5 12a7 7 0 0112-5l2 2M19 5v4h-4M19 12a7 7 0 01-12 5l-2-2M5 19v-4h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/>',
  data: '<ellipse cx="12" cy="6.500" rx="7" ry="2.800"/><path d="M5 6.500v11c0 1.500 3.100 2.800 7 2.800s7-1.300 7-2.800v-11M5 12c0 1.500 3.100 2.800 7 2.800s7-1.300 7-2.800"/>',
  help: '<circle cx="12" cy="12" r="8.500"/><path d="M9.700 9.700a2.400 2.400 0 114 1.800c-.800.600-1.700 1.100-1.700 2.300"/><circle cx="12" cy="16.700" r=".5"/>', chart: '<path d="M5 19V9M10 19V5M15 19v-7M20 19v-11"/>',
  calendar: '<rect x="4" y="5.500" width="16" height="14" rx="2.500"/><path d="M4 10h16M8.500 3.500v3.500M15.500 3.500v3.500"/>', doc: '<path d="M7 3.500h7l4 4v13H7z"/><path d="M14 3.500v4h4M10 12.500h5M10 16h5"/>',
  bank: '<path d="M4 10l8-5.500 8 5.500M5.500 10v8M10 10v8M14 10v8M18.500 10v8M4 19.500h16"/>', shield: '<path d="M12 3.500l7 2.500v5.500c0 4.300-2.900 7.400-7 9-4.100-1.600-7-4.700-7-9V6z"/>', pulse: '<path d="M3 12h4l2.500-6 4 12 2.500-6h5"/>', percent: '<path d="M6 18L18 6"/><circle cx="7.500" cy="7.500" r="2"/><circle cx="16.500" cy="16.500" r="2"/>',
  dot: ''
};
const svg = (name) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] ?? ""}</svg>`;
const HUES = ["--h0", "--h1", "--h2", "--h3", "--h4", "--h5", "--h6", "--h7"];
const tint = (hue) => `var(${hue >= 0 && hue < 8 ? HUES[hue] : "--hn"})`;
const TONE_TINT = { good: "var(--good)", warn: "var(--warn)", bad: "var(--bad)", accent: "var(--accent)", soft: "var(--soft)" };
const RUBRIC_HUE = { pulse: 7, wallet: 1, repeat: 3, calendar: 6, chart: 0, bank: 4, home: 5, doc: 2, percent: 7, people: 6, shield: 3, gear: -1, data: -1, help: -1 };

// --- Rangement sur le téléphone ---
function db() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("prism", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("kv");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function get(key) {
  const base = await db();
  return new Promise((resolve, reject) => { const r = base.transaction("kv").objectStore("kv").get(key); r.onsuccess = () => resolve(r.result ?? null); r.onerror = () => reject(r.error); });
}
async function set(key, value) {
  const base = await db();
  return new Promise((resolve, reject) => { const t = base.transaction("kv", "readwrite"); t.objectStore("kv").put(value, key); t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); });
}

const state = { call: null, mode: null, hide: false, pending: [], stack: [], hasData: false, lastBackup: null, engineMs: 0, protectedStorage: null };
const ask = (request) => state.call({ today: today(), mode: state.mode ?? "solo", hide: state.hide, ...request });

function toast(message) {
  const node = $("toast"); node.textContent = message; node.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { node.hidden = true; }, 2200);
}

// --- Navigation ---
const top = () => state.stack[state.stack.length - 1];
function go(screen, params = {}, replace = false) {
  if (replace && state.stack.length) state.stack[state.stack.length - 1] = { screen, params, scroll: window.scrollY };
  else { if (top()) top().scroll = window.scrollY; state.stack.push({ screen, params, scroll: 0 }); }
  render(!replace);
}
function back() { if (state.stack.length > 1) { state.stack.pop(); render(false, true); } }
function tab(name) { state.stack = [{ screen: name, params: {}, scroll: 0 }]; render(true); }

async function perform(action, origin) {
  if (!action) return;
  if (action.kind === "open") return go(action.screen, action.params ?? {}, action.replace === true);
  if (action.kind === "form") return openForm(action.form, action.params ?? {});
  if (action.kind === "do") {
    if (action.confirm && !(await confirmSheet(action.confirm))) return;
    return run(action.name, action.params ?? {}, {});
  }
}

async function run(name, params, values) {
  const result = ask({ op: "do", name, params, values });
  if (result.error) return result;
  if (result.data) { await set("data", result.data); state.hasData = true; }
  if (result.deposit) await deposit(result.deposit);
  if (result.message) toast(result.message);
  return result;
}

// --- Mode « avec le Mac » : l'opération part par le raccourci, sous la forme d'un petit fichier ---
async function deposit(item) {
  item.id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  state.pending.push(item); await set("pending", state.pending);
  await sendToMac(item, "Envoi au Mac…");
}
// Annule un envoi : il disparaît d'ici, et le Mac reçoit la consigne de ne plus le proposer.
async function cancelDeposit(item) {
  const name = item.libelle || "cette opération";
  if (!(await confirmSheet("Annuler l'envoi de « " + name + " » ? Le Mac ne la proposera plus. S'il l'a déjà validée, supprimez-la sur le Mac."))) return;
  state.pending = state.pending.filter((p) => p !== item); await set("pending", state.pending);
  render(false);
  if (item.id) await sendToMac({ type: "annulation", annule: item.id }, "Annulation envoyée au Mac");
  else toast("Retirée de la liste");
}
async function sendToMac(item, message) {
  const url = "shortcuts://run-shortcut?name=" + encodeURIComponent(SHORTCUT) + "&input=text&text=" + encodeURIComponent(JSON.stringify(item));
  window.prism.lastShortcut = url;
  toast(message);
  if (!window.prism.dryRun) setTimeout(() => { window.location.href = url; }, 250);
}

// --- Dessin d'un écran ---
function mark(item) {
  const node = el("span", "badge"); node.setAttribute("aria-hidden", "true");
  if (item.badge?.text !== undefined) { node.textContent = item.badge.text; node.style.setProperty("--tint", tint(item.badge.hue)); return node; }
  if (item.badge?.symbol) { node.innerHTML = svg(item.badge.symbol); node.style.setProperty("--tint", TONE_TINT[item.badge.tone] ?? "var(--soft)"); return node; }
  if (item.icon in RUBRIC_HUE && !item.tone) { node.classList.add("square"); node.innerHTML = svg(item.icon); node.style.setProperty("--tint", tint(RUBRIC_HUE[item.icon])); return node; }
  node.innerHTML = svg(item.icon); node.style.setProperty("--tint", TONE_TINT[item.tone] ?? "var(--soft)"); return node;
}
// La carte d'un compte : un fond à facettes, comme les faces d'un prisme.
const FACETS = '<svg class="facets" viewBox="0 0 342 198" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,0 190,0 90,198 0,198" fill="var(--c1)"/><polygon points="190,0 342,0 342,90 150,80" fill="var(--c2)"/><polygon points="150,80 342,90 342,198 230,198" fill="var(--c3)"/><polygon points="90,198 150,80 230,198" fill="var(--c4)"/><polygon points="190,0 150,80 60,62" fill="var(--c5)" opacity=".9"/></svg>';
function accountCard(card) {
  const node = el(card.action ? "button" : "div", "acct " + (card.style ?? "cash")); node.setAttribute("role", "listitem"); node.innerHTML = FACETS;
  const head = el("div", "head"); head.append(el("span", "", card.name), el("b", "", "PRISM"));
  const foot = el("div", "foot"); foot.append(el("span", "", card.left ?? "")); if (card.right) foot.append(el("span", "", card.right));
  node.append(head, el("div", "worth", card.value), foot);
  if (card.action) node.onclick = () => perform(card.action);
  return node;
}
function legend(entries) {
  const node = el("div", "legend");
  for (const entry of entries) { const one = el("span"); const dot = el("i"); dot.style.background = entry.color; one.append(dot, document.createTextNode(entry.name)); if (entry.value) one.append(el("b", "", entry.value)); node.append(one); }
  return node;
}
function figureBox(fig) {
  const box = el("div"); box.append(el("div", "ft", fig.title), el("div", "fv " + toneClass(fig.tone), fig.value));
  if (fig.note) box.append(el("div", "fn", fig.note));
  return box;
}
const toneClass = (tone) => ({ good: "good", warn: "warn", bad: "bad", soft: "soft", accent: "accent-t" }[tone] ?? "");

function drawItem(item) {
  if (item.type === "row") {
    const hasMark = item.badge !== undefined || (item.icon !== undefined && item.icon !== "dot");
    const node = el(item.action ? "button" : "div", "row" + (hasMark ? " has-badge" : ""));
    if (hasMark) node.append(mark(item));
    const main = el("div", "main"); main.append(el("div", "t" + (item.tone === "soft" && !item.value ? " soft" : ""), item.title));
    if (item.detail || item.checked) { const d = el("div", "d"); if (item.checked) { const okMark = el("span", "ok", "✓"); okMark.title = "Pointée"; d.append(okMark); } d.append(document.createTextNode(item.detail ?? "Pointée")); main.append(d); }
    node.append(main);
    if (item.value) node.append(el("div", "v " + toneClass(item.tone), item.value));
    if (item.action) { if (!item.value) { const chev = el("span", "chev"); chev.innerHTML = svg("next"); node.append(chev); } node.onclick = () => perform(item.action); }
    return node;
  }
  if (item.type === "bar") {
    const node = el(item.action ? "button" : "div", "bar");
    const head = el("div", "top"); head.append(el("span", "", item.title), el("span", "v " + toneClass(item.tone), item.value));
    const track = el("div", "track"); const fill = el("div", "fill " + (item.tone === "bad" ? "bad" : "")); if (item.hue !== undefined) fill.style.setProperty("--tint", tint(item.hue)); fill.style.width = Math.round(item.ratio * 100) + "%"; track.append(fill);
    node.append(head, track, el("div", "d", item.detail));
    if (item.action) node.onclick = () => perform(item.action);
    return node;
  }
  if (item.type === "figures") {
    const node = el("div", "figs");
    for (const fig of item.figures) node.append(figureBox(fig));
    return node;
  }
  if (item.type === "cards") {
    const node = el("div", "cards"); node.setAttribute("role", "list");
    for (const card of item.cards) node.append(accountCard(card));
    return node;
  }
  if (item.type === "actions") {
    const node = el("div", "actions");
    for (const one of item.actions) { const b = el("button", one.strong ? "strong" : ""); b.innerHTML = svg(one.icon); b.append(document.createTextNode(one.title)); b.onclick = () => perform(one.action); node.append(b); }
    return node;
  }
  if (item.type === "month") {
    const node = el("div", "monthbox"); const tap = el("button", "month");
    const top = el("div", "top"); top.append(el("b", "", item.title), el("span", "", item.side)); tap.append(top);
    const band = el("div", "spectrum"); band.setAttribute("role", "img"); band.setAttribute("aria-label", item.bands.length ? item.bands.map((x) => x.name + " " + x.value).join(", ") : item.empty);
    item.bands.forEach((x, index) => { const part = el("span"); part.style.width = Math.max(x.ratio * 100, 1.2) + "%"; part.style.background = tint(x.hue); part.style.animationDelay = index * 50 + "ms"; band.append(part); });
    tap.append(band); tap.onclick = () => perform(item.action);
    node.append(tap, item.bands.length ? legend(item.bands.map((x) => ({ name: x.name, value: x.value, color: tint(x.hue) }))) : el("div", "legend", item.empty));
    const strip = el("div", "strip"); for (const fig of item.figures) strip.append(figureBox(fig)); node.append(strip);
    return node;
  }
  if (item.type === "hero") {
    const node = el("div", "hero");
    node.append(el("div", "hl", item.label), el("div", "hv" + (item.negative ? " bad" : ""), item.value));
    const band = el("div", "spectrum"); band.setAttribute("role", "img"); band.setAttribute("aria-label", item.bandsLabel + " : " + item.bands.map((x) => x.name + " " + x.value).join(", "));
    item.bands.forEach((x, index) => { const part = el("span"); part.style.flex = String(Math.max(x.ratio, 0.012)); part.style.background = tint(x.hue); part.style.animationDelay = index * 45 + "ms"; band.append(part); });
    node.append(band, el("div", "bl", item.bandsLabel));
    if (item.bands.length) node.append(legend(item.bands.map((x) => ({ name: x.name, value: x.value, color: tint(x.hue) }))));
    const strip = el("div", "strip"); for (const fig of item.figures) strip.append(figureBox(fig)); node.append(strip);
    return node;
  }
  if (item.type === "columns") {
    const node = el("div", "columns"); const plot = el("div", "plot"); const labels = el("div", "labels");
    for (const one of item.bars) {
      const col = el("div", "col"); col.title = one.title; col.setAttribute("role", "img"); col.setAttribute("aria-label", one.title);
      const a = el("i", "a"); a.style.height = Math.round(one.a * 100) + "%"; const b2 = el("i", "b"); b2.style.height = Math.round(one.b * 100) + "%";
      col.append(a, b2); plot.append(col); labels.append(el("span", "", one.label));
    }
    node.append(plot, labels, legend([{ name: item.legend[0], color: "var(--good)" }, { name: item.legend[1], color: "var(--accent)" }]));
    return node;
  }
  if (item.type === "spark") {
    const node = el("div", "spark"); const values = item.values; const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
    const points = values.map((v, index) => [(index / (values.length - 1)) * 300, 78 - ((v - lo) / span) * 72]);
    const line = points.map((p, index) => (index ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    node.innerHTML = `<svg viewBox="0 0 300 84" preserveAspectRatio="none" role="img" aria-label="${(item.label ?? "Évolution du patrimoine net").replace(/[<>&"]/g, "")}"><path d="${line} L300 84 L0 84 Z" fill="var(--accent)" opacity=".10"/><path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
    return node;
  }
  if (item.type === "text") return el("div", "text " + (item.style ?? ""), item.text);
  if (item.type === "button") { const node = el("button", "btn " + (item.style ?? "")); node.textContent = item.title; node.onclick = () => perform(item.action); return node; }
  if (item.type === "chips") {
    const node = el("div", "chips");
    for (const chip of item.chips) { const b = el("button", "chip" + (chip.on ? " on" : ""), chip.title); b.onclick = () => perform(chip.action); node.append(b); }
    return node;
  }
  if (item.type === "term") { const node = el("div", "term"); node.append(el("b", "", item.term), el("p", "", item.what), el("p", "how", item.how)); return node; }
  if (item.type === "app") return drawAppItem(item.what);
  return el("div", "text", "");
}

function drawSection(sec) {
  const node = el("section");
  if (sec.title) node.append(el("h2", "", sec.title));
  const card = el("div", "card");
  for (const item of sec.items) { const drawn = drawItem(item); if (drawn instanceof DocumentFragment || Array.isArray(drawn)) card.append(...[].concat(drawn)); else card.append(drawn); }
  node.append(card);
  if (sec.note) node.append(el("div", "note", sec.note));
  return node;
}

function render(resetScroll = true, restore = false) {
  const here = top();
  if (!here) return;
  const view = $("view");
  const scr = ask({ op: "screen", name: here.screen, params: here.params });
  $("tabs").hidden = false;
  for (const b of $("tabs").children) b.classList.toggle("on", b.dataset.tab === state.stack[0].screen);
  $("back").hidden = state.stack.length < 2;
  if (scr.error) { $("primary").hidden = true; $("period").replaceChildren(); view.replaceChildren(el("div", "empty", scr.error)); return; }
  $("primary").hidden = !scr.primary;
  $("primary").setAttribute("aria-label", scr.primary?.title ?? "Ajouter");
  $("primary").onclick = () => perform(scr.primary?.action);
  const nodes = [];
  const period = $("period"); period.replaceChildren();
  if (scr.nav) {
    const prev = el("button"); prev.innerHTML = svg("back"); prev.setAttribute("aria-label", "Période précédente"); prev.onclick = () => perform(scr.nav.previous);
    const next = el("button"); next.innerHTML = svg("next"); next.setAttribute("aria-label", "Période suivante"); next.onclick = () => perform(scr.nav.next);
    const label = el("div", "label", scr.nav.title); if (scr.nav.badge) label.append(el("small", "", scr.nav.badge));
    period.append(prev, label, next);
    if (scr.nav.today) { const now = el("button", "today", "Auj."); now.setAttribute("aria-label", "Revenir à aujourd'hui"); now.onclick = () => perform(scr.nav.today); period.append(now); }
  }
  const head = el("div", "screen-head"); head.append(el("h1", "screen-title", scr.title)); if (scr.subtitle) head.append(el("div", "screen-sub", scr.subtitle)); nodes.push(head);
  if (scr.search !== undefined) {
    const input = el("input", "search"); input.type = "search"; input.placeholder = "Rechercher"; input.value = scr.search; input.enterKeyHint = "search";
    input.setAttribute("aria-label", "Rechercher"); input.onchange = () => { const params = { ...here.params }; if (input.value.trim()) params.query = input.value.trim(); else delete params.query; go(here.screen, params, true); };
    nodes.push(input);
  }
  if (here.screen === "home") nodes.push(...homeBanners());
  for (const sec of scr.sections) nodes.push(drawSection(sec));
  view.replaceChildren(...nodes);
  if (resetScroll) { view.classList.remove("enter"); void view.offsetWidth; view.classList.add("enter"); }
  if (restore) window.scrollTo(0, here.scroll ?? 0); else if (resetScroll) window.scrollTo(0, 0);
}

// --- Ce que seule la page sait faire : mode, affichage, copie de secours ---
function homeBanners() {
  const list = [];
  if (state.mode === "mac" && state.pending.length) {
    const sec = { title: "Envoyées au Mac, en attente de validation", items: state.pending.slice(-5).reverse().map((p) => ({ type: "row", badge: { symbol: "clock", tone: "accent" }, tone: "accent", title: p.libelle || "Opération", detail: p.date.split("-").reverse().join("/") + (p.compte ? " · " + p.compte : ""), value: (p.type === "revenu" ? "+" : "−") + String(p.montant).replace(".", ",") + " €", action: { kind: "none" } })),
      note: "Elles entrent dans les soldes après validation sur le Mac, puis « Actualiser depuis le Mac ». Toucher une ligne pour annuler son envoi." };
    const node = drawSection(sec); node.querySelector(".card").classList.add("banner");
    const shown = state.pending.slice(-5).reverse(); node.querySelectorAll(".row").forEach((rowNode, index) => { rowNode.onclick = () => cancelDeposit(shown[index]); });
    list.push(node);
  }
  if (state.mode === "solo") {
    const days = state.lastBackup ? Math.floor((Date.parse(today()) - Date.parse(state.lastBackup)) / 86400000) : null;
    if (days === null || days >= 14) {
      const sec = { items: [{ type: "row", icon: "shield", tone: "warn", badge: { symbol: "shield", tone: "warn" }, title: "Copie de secours", detail: days === null ? "Aucune copie n'a encore été faite" : `La dernière date d'il y a ${days} jours`, action: { kind: "app", name: "backup" } }] };
      const node = drawSection(sec); node.querySelector(".row").onclick = exportBackup; list.push(node);
    }
  }
  return list;
}

function drawAppItem(what) {
  const frag = [];
  const rowButton = (title, detail, handler, style) => { const node = drawItem({ type: "row", title, detail, action: { kind: "none" } }); node.onclick = handler; if (style) node.querySelector(".t").classList.add(style); return node; };
  if (what === "mode") {
    frag.push(drawItem({ type: "row", icon: "check", tone: "good", title: state.mode === "mac" ? "Avec PRISM sur Mac" : "iPhone seul", detail: state.mode === "mac" ? "Le Mac garde les données ; l'iPhone consulte et lui envoie ses saisies." : "Toutes les données sont sur ce téléphone." }));
    frag.push(rowButton("Changer de mode", "Les données présentes sur le téléphone sont remplacées.", changeMode));
  }
  if (what === "hide") {
    const node = el("div", "row"); const main = el("div", "main"); main.append(el("div", "t", "Masquer les montants")); node.append(main);
    const sw = el("button", "switch" + (state.hide ? " on" : "")); sw.setAttribute("role", "switch"); sw.setAttribute("aria-checked", String(state.hide)); sw.setAttribute("aria-label", "Masquer les montants");
    sw.onclick = async () => { state.hide = !state.hide; await set("hide", state.hide); render(false); }; node.append(sw); frag.push(node);
  }
  if (what === "backup") {
    if (state.mode === "mac") frag.push(rowButton("Actualiser depuis le Mac", "Choisir le fichier PRISM-donnees.json du dossier de dépôt", () => pickFile("mac")));
    frag.push(rowButton("Exporter une copie", state.lastBackup ? "Dernière copie : " + state.lastBackup : "Aucune copie n'a encore été faite", exportBackup));
    if (state.mode === "solo") frag.push(rowButton("Restaurer une copie", "Remplace les données de ce téléphone par celles du fichier choisi", () => pickFile("restore")));
    frag.push(drawItem({ type: "text", text: (state.protectedStorage === true ? "iOS protège le stockage de cette app." : "Stockage ordinaire : une copie de secours régulière est recommandée.") + ` Moteur prêt en ${state.engineMs} ms.` }));
  }
  if (what === "tour") frag.push(rowButton("Refaire la visite guidée", "Le tour complet de l'app, écran par écran", () => startTour()));
  if (what === "reset") frag.push(rowButton("Effacer les données de ce téléphone", "Revient à l'écran de bienvenue", resetAll, "bad"));
  return frag;
}

async function exportBackup() {
  const data = await get("data"); if (!data) return toast("Rien à exporter");
  const file = new File([data], "PRISM-secours-" + today() + ".json", { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else { const link = el("a"); link.href = URL.createObjectURL(file); link.download = file.name; link.click(); }
    state.lastBackup = today(); await set("lastBackup", state.lastBackup); render(false);
  } catch (error) { /* partage annulé */ }
}

let fileIntent = null;
function pickFile(intent) { fileIntent = intent; $("file").value = ""; $("file").click(); }
$("file").onchange = async (event) => {
  const file = event.target.files[0]; if (!file) return;
  const text = await file.text();
  const loaded = ask({ op: "load", data: text });
  if (loaded.error) { toast(loaded.error); if (state.hasData) ask({ op: "load", data: await get("data") }); return; }
  await set("data", text); state.hasData = true;
  if (fileIntent === "mac") {
    // Ne restent en attente que les envois que le Mac n'a encore ni validés, ni écartés.
    const done = ask({ op: "tokens" }).tokens ?? [];
    state.pending = state.pending.filter((p) => p.id && !done.includes(p.id)); await set("pending", state.pending);
    toast("Données du Mac chargées");
  } else toast("Copie restaurée");
  tab("home"); maybeTour();
};

async function changeMode() {
  if (!(await confirmSheet("Changer de mode efface les données présentes sur ce téléphone. En mode « iPhone seul », exportez d'abord une copie de secours."))) return;
  await resetAll(true);
}
async function resetAll(skipConfirm) {
  if (skipConfirm !== true && !(await confirmSheet("Toutes les données de ce téléphone seront effacées. Cette action est définitive."))) return;
  await set("data", null); await set("mode", null); await set("pending", []); await set("lastBackup", null);
  Object.assign(state, { mode: null, hasData: false, pending: [], stack: [], lastBackup: null });
  ask({ op: "unload" }); welcome();
}

// --- Feuilles : formulaire, confirmation ---
function closeSheet() { $("sheet").hidden = true; $("sheet-card").replaceChildren(); }
function confirmSheet(message) {
  return new Promise((resolve) => {
    const card = $("sheet-card"); const box = el("div", "card"); box.style.margin = "18px 0 10px";
    box.append(el("div", "text body", message));
    const yes = el("button", "btn danger", "Confirmer"); const no = el("button", "btn", "Annuler");
    yes.onclick = () => { closeSheet(); resolve(true); }; no.onclick = () => { closeSheet(); resolve(false); };
    box.append(yes, no); card.replaceChildren(box); $("sheet").hidden = false;
  });
}

function openForm(name, params, custom) {
  const form = custom ?? ask({ op: "form", name, params });
  if (form.error) return toast(form.error);
  const values = {}; const wrappers = [];
  const card = $("sheet-card"); const head = el("div", "sheet-head");
  const cancel = el("button", "", "Fermer"); cancel.onclick = closeSheet;
  const submit = el("button", "sheet-go", form.submitTitle ?? "Enregistrer");
  head.append(el("h3", "", form.title), cancel);
  const box = el("div", "fields"); const lead = el("div"); const error = el("div", "error"); error.hidden = true;
  const visible = (field) => { if (!field.when) return true; const neq = field.when.includes("!="); const [key, value] = field.when.split(neq ? "!=" : "="); return neq ? values[key] !== value : values[key] === value; };
  const refresh = () => { for (const w of wrappers) w.node.hidden = !visible(w.field); };
  for (const field of form.fields) {
    values[field.id] = field.value;
    if (field.type === "hidden") continue;
    if (field.type === "amount" && !lead.querySelector(".amount-hero")) {
      const hero = el("div", "amount-hero"); const input = el("input"); input.id = "f-" + field.id; input.value = field.value ?? ""; input.inputMode = "decimal"; input.placeholder = "0"; input.setAttribute("aria-label", field.label);
      const fit = () => { input.style.width = Math.max(0.9, Math.min(5.6, (input.value.length || 1) * 0.64 + 0.3)) + "em"; };
      input.oninput = () => { values[field.id] = input.value; fit(); }; fit();
      hero.append(input, el("span", "", "€")); lead.append(hero); if (field.hint) lead.append(el("div", "amount-hint", field.hint));
      continue;
    }
    if (field.type === "segment" && field.id === "kind") {
      const seg = el("div", "seg top"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", field.label);
      for (const option of field.options) { const b = el("button", option.value === field.value ? "on" : "", option.label); b.type = "button"; b.onclick = () => { values[field.id] = option.value; for (const o of seg.children) o.classList.toggle("on", o === b); refresh(); }; seg.append(b); }
      lead.prepend(seg); continue;
    }
    const wrap = el("div", "field" + (field.type === "area" ? " stack" : ""));
    const label = el("label", "", field.label); label.htmlFor = "f-" + field.id;
    let input;
    if (field.type === "segment") {
      input = el("div", "seg");
      for (const option of field.options) {
        const b = el("button", option.value === field.value ? "on" : "", option.label); b.type = "button";
        b.onclick = () => { values[field.id] = option.value; for (const o of input.children) o.classList.toggle("on", o === b); refresh(); };
        input.append(b);
      }
      wrap.classList.add("stack"); wrap.append(label, input);
    } else if (field.type === "toggle") {
      input = el("button", "switch" + (field.value ? " on" : "")); input.type = "button"; input.setAttribute("role", "switch"); input.setAttribute("aria-label", field.label);
      input.onclick = () => { values[field.id] = !values[field.id]; input.classList.toggle("on", values[field.id]); };
      wrap.append(label, input);
    } else if (field.type === "select") {
      input = el("select"); for (const option of field.options ?? []) { const o = new Option(option.label, option.value); input.append(o); }
      input.value = field.value ?? ""; input.onchange = () => { values[field.id] = input.value; refresh(); };
      wrap.append(label, input);
    } else if (field.type === "area") {
      input = el("textarea"); input.value = field.value ?? ""; input.oninput = () => { values[field.id] = input.value; };
      wrap.append(label, input);
    } else {
      input = el("input"); input.value = field.value ?? "";
      input.type = field.type === "date" ? "date" : "text";
      if (field.type === "amount") { input.inputMode = "decimal"; input.placeholder = "0,00"; }
      if (field.type === "number") input.inputMode = "numeric";
      if (field.type === "text") input.autocapitalize = "sentences";
      input.oninput = () => { values[field.id] = input.value; };
      wrap.append(label, input);
    }
    input.id = "f-" + field.id;
    box.append(wrap); wrappers.push({ field, node: wrap });
  }
  refresh();
  const nodes = [head, lead, box, error];
  if (form.note) nodes.push(el("div", "sheet-note", form.note));
  nodes.push(submit);
  if (form.extra) {
    const extra = el("div", "card extra");
    for (const item of form.extra) { const b = drawItem(item); b.onclick = async () => { closeSheet(); await perform(item.action); if ($("sheet").hidden) render(false); }; extra.append(b); }
    nodes.push(extra);
  }
  submit.onclick = async () => {
    const result = custom ? await custom.onSubmit(values) : await run(form.submit, form.params ?? {}, values);
    if (result?.error) { error.textContent = result.error; error.hidden = false; return; }
    closeSheet(); if (state.stack.length) render(false);
  };
  card.replaceChildren(...nodes); $("sheet").hidden = false; card.scrollTop = 0;
  const first = lead.querySelector("input"); if (first && !first.value) setTimeout(() => first.focus(), 320);
}

// --- Bienvenue ---
function welcome() {
  $("tabs").hidden = true; $("back").hidden = true; $("primary").hidden = true; $("period").replaceChildren();
  const box = el("div", "welcome");
  box.append(accountCard({ name: "Votre compte", value: "PRISM", left: "Tout reste sur votre téléphone", style: "cash" }), el("h2", "", "Vos comptes, en clair."), el("p", "", "Comment voulez-vous utiliser PRISM sur cet iPhone ?"));
  const solo = drawSection({ items: [{ type: "row", icon: "home", tone: "accent", title: "iPhone seul", detail: "Tout reste sur ce téléphone", action: { kind: "none" } }], note: "Vous partez d'un premier compte, ou d'une copie de secours." });
  solo.querySelector(".row").onclick = async () => { state.mode = "solo"; await set("mode", "solo"); setupSolo(); };
  const mac = drawSection({ items: [{ type: "row", icon: "transfer", tone: "accent", title: "Avec PRISM sur Mac", detail: "Le Mac garde les données", action: { kind: "none" } }], note: "L'iPhone consulte, et envoie ses saisies au Mac par le raccourci « " + SHORTCUT + " »." });
  mac.querySelector(".row").onclick = async () => { state.mode = "mac"; await set("mode", "mac"); setupMac(); };
  box.append(solo, mac); $("view").replaceChildren(box);
}
function setupSolo() {
  $("period").replaceChildren(); const box = el("div", "welcome"); box.append(el("h2", "", "Pour commencer"), el("p", "", "Créez votre premier compte, ou reprenez une copie de secours."));
  const sec = drawSection({ items: [{ type: "row", title: "Créer mon premier compte", action: { kind: "none" } }, { type: "row", title: "Restaurer une copie de secours", action: { kind: "none" } }, { type: "row", title: "Retour", tone: "soft", action: { kind: "none" } }] });
  const [create, restore, backRow] = sec.querySelectorAll(".row");
  create.onclick = () => openForm(null, null, { title: "Premier compte", submitTitle: "Créer", fields: [{ id: "name", label: "Nom", type: "text", value: "Compte courant" }, { id: "bank", label: "Banque", type: "text", value: "" }, { id: "balance", label: "Solde actuel", type: "amount", value: "" }],
    onSubmit: async (values) => { const made = ask({ op: "create", values }); if (made.error) return made; await set("data", made.data); state.hasData = true; setTimeout(() => { tab("home"); maybeTour(); }, 0); return made; } });
  restore.onclick = () => pickFile("restore");
  backRow.onclick = async () => { await set("mode", null); state.mode = null; welcome(); };
  box.append(sec); $("view").replaceChildren(box);
}
function setupMac() {
  const box = el("div", "welcome"); box.append(el("h2", "", "Charger les données du Mac"), el("p", "", "Sur le Mac : Réglages › Saisie depuis l'iPhone › « Y déposer une copie des données ». Puis choisissez ici le fichier PRISM-donnees.json du dossier de dépôt."));
  const sec = drawSection({ items: [{ type: "row", title: "Choisir le fichier…", action: { kind: "none" } }, { type: "row", title: "Retour", tone: "soft", action: { kind: "none" } }] });
  const [choose, backRow] = sec.querySelectorAll(".row");
  choose.onclick = () => pickFile("mac");
  backRow.onclick = async () => { await set("mode", null); state.mode = null; welcome(); };
  box.append(sec); $("view").replaceChildren(box);
}

// --- Visite guidée : au premier lancement, et à la demande depuis l'Aide ---
const TOUR = [
  { tab: "home", target: ".cards", title: "Vos comptes", text: "Chaque compte est une carte : bleue pour un compte courant, verte pour l'épargne, violette pour un placement. Faites-les défiler de côté, et touchez-en une pour ouvrir le compte." },
  { tab: "home", target: ".actions", title: "Saisir en trois gestes", text: () => state.mode === "mac" ? "Dépense, revenu ou virement : tapez le montant, un libellé, et l'opération part vers le Mac, qui la validera." : "Dépense, revenu ou virement : tapez le montant, un libellé, et enregistrez. Le montant accepte un calcul, comme 12,50+3. Sans catégorie choisie, PRISM reprend celle de vos saisies semblables." },
  { tab: "home", target: ".monthbox", title: "Le mois en une barre", text: "Chaque couleur est une catégorie de dépense. À droite, ce qu'il reste du budget. Dessous : revenus, dépenses et solde de la période. Touchez la barre pour ouvrir le Budget." },
  { tab: "home", target: "#period", title: "Changer de période", text: "Les flèches passent au mois précédent ou suivant. Accueil, Opérations et Budget suivent la même période. « Auj. » ramène à la période en cours." },
  { tab: "home", target: "section:nth-of-type(4)", fallback: ".screen-head", title: "Ce qui vous attend", text: "Sous la barre du mois, PRISM signale ce qui demande un geste : une charge fixe en attente, une opération sans catégorie, une copie de secours à faire. Plus bas, le solde prévu en fin de période et les dernières opérations." },
  { tab: "operations", target: ".search", title: "Rechercher", text: "Tapez un libellé, une catégorie, un compte ou un montant : la liste se réduit aux opérations qui correspondent." },
  { tab: "operations", target: ".chips", title: "Filtrer", text: "Dépenses, revenus, virements, à pointer, sans catégorie. « Tout l'historique » sort de la période affichée." },
  { tab: "operations", target: "section:nth-of-type(2) .row", fallback: ".figs", title: "Modifier une opération", text: () => state.mode === "mac" ? "Chaque ligne montre la catégorie, le compte et le montant. Une coche verte indique une opération pointée. Les modifications se font sur le Mac." : "Touchez une ligne pour la modifier, la pointer, la dupliquer ou la supprimer. Une coche verte indique une opération pointée. Une opération supprimée reste trente jours dans la corbeille." },
  { tab: "budget", target: ".figs", title: "Le budget en trois chiffres", text: "Ce qui est prévu dans vos enveloppes, ce qui est déjà dépensé, et ce qu'il reste pour la période." },
  { tab: "budget", target: "#primary", fallback: "section:nth-of-type(2)", title: "Les enveloppes", text: () => state.mode === "mac" ? "Une enveloppe est le montant prévu pour une catégorie. Sa jauge passe au rouge quand elle est dépassée. Elles se règlent sur le Mac." : "Ce bouton crée une enveloppe : le montant que vous comptez dépenser dans une catégorie, par période ou par semaine. Elle vaut pour ce mois et les suivants. Sa jauge passe au rouge quand elle est dépassée." },
  { tab: "more", target: "section .card", title: "Toutes les rubriques", text: "Le reste de l'app s'ouvre d'ici. Les étapes suivantes font le tour des rubriques, une par une." },
  { go: "accounts", target: ".figs", title: "Comptes", text: "Tous vos comptes, rangés par nature, avec ce qui est disponible, épargné et placé. Touchez un compte pour ses opérations, ce qui reste à pointer et une note libre." },
  { go: "recurring", target: ".figs", title: "Charges fixes", text: "Loyer, abonnements, salaire, épargne programmée. PRISM reconnaît l'opération qui règle chaque échéance. Une échéance passée sans opération apparaît « en attente » : touchez-la pour la saisir." },
  { go: "calendar", target: ".figs", title: "Calendrier", text: "Le mois jour par jour : les opérations passées, et les échéances encore attendues." },
  { go: "analysis", target: ".figs", title: "Analyse", text: "Revenus et dépenses moyens, taux d'épargne, évolution mois par mois et par catégorie, sur 3, 6 ou 12 mois. En bas, le bilan de chaque année." },
  { go: "wealth", target: ".figs", title: "Patrimoine", text: "Votre patrimoine net et sa composition, la réserve de sécurité en mois de dépenses, et vos objectifs d'épargne." },
  { go: "loans", target: ".figs", title: "Prêts et biens", text: "Le capital restant dû, les mensualités, et la valeur nette de chaque bien. Les prêts se créent sur le Mac." },
  { go: "portfolio", target: ".figs", title: "Portefeuille", text: "Vos lignes de placement : quantité, cours, valeur et plus-value de chaque titre." },
  { go: "market", target: "section .card", title: "Marché et signaux", text: "La lecture technique de chaque titre : tendance, RSI, MACD, moyennes, niveaux clés, signaux et stratégies rejouées sur l'historique. « Comprendre les indicateurs » explique chaque terme." },
  { go: "contracts", target: "section .card", title: "Contrats", text: "Assurances, abonnements, garanties. PRISM calcule la date limite pour résilier et vous prévient à l'approche." },
  { go: "tax", target: ".figs", title: "Impôts", text: "Une estimation de l'impôt de l'année, comparée à ce qui est déjà prélevé." },
  { go: "sharing", target: "section .card", title: "Répartition du couple", text: "La part de chacun dans les charges communes, et le versement à faire au compte commun, que PRISM peut créer en une opération." },
  { go: "homeHelp", target: ".figs", title: "Aides à domicile", text: "Ce que coûtent vos intervenants à domicile, les aides reçues et le crédit d'impôt." },
  { go: "settings", target: "section .card", title: "Réglages", text: "Le mode d'utilisation, le masquage des montants, le découpage des périodes, la clôture d'une période, les règles de catégorisation et vos catégories." },
  { go: "data", target: "section:nth-of-type(2) .card", fallback: "section .card", title: "Données et copie de secours", text: () => state.mode === "mac" ? "« Actualiser depuis le Mac » recharge les données déposées par le Mac. La corbeille garde trente jours ce qui a été supprimé." : "Vos données ne vivent que sur ce téléphone : exportez régulièrement une copie de secours, PRISM vous le rappelle. La corbeille garde trente jours ce qui a été supprimé." },
  { go: "help", target: "section .card", title: "Aide", text: "Les réponses aux questions courantes, avec une recherche. C'est ici que cette visite se relance." },
  { tab: "home", target: "#tabs", title: "C'est à vous", text: "Les quatre onglets sont toujours sous le pouce. Bonne gestion." }
];
let tourIndex = -1;
function endTour() { tourIndex = -1; $("tour").hidden = true; set("tourDone", true); }
function maybeTour() { if (!state.tourDone && !location.search.includes("sansvisite")) setTimeout(() => startTour(), 350); }
function startTour() { state.tourDone = true; closeSheet(); showTourStep(0); }
function showTourStep(index) {
  if (index < 0) index = 0;
  if (index >= TOUR.length) { endTour(); tab("home"); return; }
  tourIndex = index; const step = TOUR[index];
  if (step.go) { if (state.stack.length !== 2 || top().screen !== step.go) { tab("more"); go(step.go); } }
  else if (!state.stack.length || state.stack.length > 1 || state.stack[0].screen !== step.tab) tab(step.tab);
  const layer = $("tour"); layer.hidden = false;
  let target = document.querySelector(step.target); if (!target || target.hidden || !target.getBoundingClientRect().width) target = step.fallback ? document.querySelector(step.fallback) : null;
  if (target && !["#tabs", "#period", "#primary"].includes(step.target)) { window.scrollTo(0, 0); const r0 = target.getBoundingClientRect(); if (r0.bottom > window.innerHeight * 0.55) target.scrollIntoView({ block: "center" }); }
  const hole = $("tour-hole"), card = $("tour-card");
  const text = typeof step.text === "function" ? step.text() : step.text;
  $("tour-title").textContent = step.title; $("tour-text").textContent = text; $("tour-count").textContent = (index + 1) + " sur " + TOUR.length;
  $("tour-next").textContent = index === TOUR.length - 1 ? "Terminer" : "Suivant"; $("tour-prev").hidden = index === 0;
  if (target) {
    const r = target.getBoundingClientRect(); const pad = 8; const top = Math.max(4, r.top - pad), height = Math.min(r.height + pad * 2, window.innerHeight * 0.5);
    hole.hidden = false; Object.assign(hole.style, { left: Math.max(6, r.left - pad) + "px", top: top + "px", width: Math.min(window.innerWidth - 12, r.width + pad * 2) + "px", height: height + "px" });
    const below = top + height + 14; const roomBelow = window.innerHeight - below;
    if (roomBelow > 230) { card.style.top = below + "px"; card.style.bottom = "auto"; } else { card.style.top = "auto"; card.style.bottom = (window.innerHeight - top + 14) + "px"; }
  } else { hole.hidden = true; card.style.top = "30%"; card.style.bottom = "auto"; }
  $("tour-next").focus({ preventScroll: true });
}

// --- Démarrage ---
async function start() {
  const t0 = performance.now();
  state.call = await loadEngine(await (await fetch("prism.wasm")).arrayBuffer(), minimalWasi);
  state.engineMs = Math.round(performance.now() - t0);
  window.prism = { state, ask, go, tab, dryRun: false };
  navigator.storage?.persist?.().then((kept) => { state.protectedStorage = kept; });
  state.tourDone = (await get("tourDone")) === true;
  state.mode = await get("mode"); state.hide = (await get("hide")) === true; state.pending = (await get("pending")) ?? []; state.lastBackup = await get("lastBackup");
  const data = await get("data");
  if (data) { const loaded = ask({ op: "load", data }); state.hasData = !loaded.error; }
  if (!state.mode) return welcome();
  if (!state.hasData) return state.mode === "mac" ? setupMac() : setupSolo();
  tab("home"); maybeTour();
}

$("back").innerHTML = svg("back"); $("primary").innerHTML = svg("plus");
for (const b of $("tabs").children) b.insertAdjacentHTML("afterbegin", svg(b.dataset.icon));
$("tour-next").onclick = () => showTourStep(tourIndex + 1);
$("tour-prev").onclick = () => showTourStep(tourIndex - 1);
$("tour-skip").onclick = endTour;
window.addEventListener("resize", () => { if (tourIndex >= 0) showTourStep(tourIndex); });
$("back").onclick = back;
for (const b of $("tabs").children) b.onclick = () => tab(b.dataset.tab);
$("sheet").onclick = (event) => { if (event.target === $("sheet") && !$("sheet-card").querySelector(".sheet-head")) return; };
// Au retour au premier plan, le jour a pu changer : on redessine.
document.addEventListener("visibilitychange", () => { if (!document.hidden && state.stack.length && $("sheet").hidden) render(false); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
start().catch((error) => { $("view").replaceChildren(el("div", "empty", "Démarrage impossible : " + error.message)); });
