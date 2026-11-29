// PRISM sur iPhone. La page ne calcule rien : elle demande au moteur (le modèle Swift de l'app Mac, compilé)
// la description de chaque écran, la dessine, et lui renvoie ce que l'on saisit. Tout reste sur le téléphone.
import { loadEngine, minimalWasi } from "./engine.mjs";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = text; return node; };
const pad = (v) => String(v).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const SHORTCUT = "PRISM Dépôt";
const GLYPHS = { check: "✓", dot: "", clock: "◷", transfer: "⇄", people: "⚇", question: "?", filter: "⌕", note: "✎", trash: "⌫", wallet: "▭", repeat: "↻", gear: "⚙", data: "▤", help: "?", chart: "↗", calendar: "▦", home: "⌂", doc: "▤", bank: "▥", shield: "◈", percent: "%" };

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
  state.pending.push(item); await set("pending", state.pending);
  const url = "shortcuts://run-shortcut?name=" + encodeURIComponent(SHORTCUT) + "&input=text&text=" + encodeURIComponent(JSON.stringify(item));
  window.prism.lastShortcut = url;
  toast("Envoi au Mac…");
  if (!window.prism.dryRun) setTimeout(() => { window.location.href = url; }, 250);
}

// --- Dessin d'un écran ---
function glyph(icon, tone) {
  const node = el("span", "glyph" + (tone ? " " + toneClass(tone) : ""), GLYPHS[icon] ?? "");
  node.setAttribute("aria-hidden", "true"); return node;
}
const toneClass = (tone) => ({ good: "good", warn: "warn", bad: "bad", soft: "soft", accent: "accent-t" }[tone] ?? "");

function drawItem(item) {
  if (item.type === "row") {
    const node = el(item.action ? "button" : "div", "row");
    if (item.icon !== undefined) node.append(glyph(item.icon, item.tone));
    const main = el("div", "main"); main.append(el("div", "t" + (item.tone === "soft" ? " soft" : ""), item.title));
    if (item.detail) main.append(el("div", "d", item.detail));
    node.append(main);
    if (item.value) node.append(el("div", "v " + toneClass(item.tone), item.value));
    if (item.action) { if (!item.value) node.append(el("span", "chev", "›")); node.onclick = () => perform(item.action); }
    return node;
  }
  if (item.type === "bar") {
    const node = el(item.action ? "button" : "div", "bar");
    const head = el("div", "top"); head.append(el("span", "", item.title), el("span", "v " + toneClass(item.tone), item.value));
    const track = el("div", "track"); const fill = el("div", "fill " + (item.tone ?? "")); fill.style.width = Math.round(item.ratio * 100) + "%"; track.append(fill);
    node.append(head, track, el("div", "d", item.detail));
    if (item.action) node.onclick = () => perform(item.action);
    return node;
  }
  if (item.type === "figures") {
    const node = el("div", "figs");
    for (const fig of item.figures) {
      const box = el("div"); box.append(el("div", "ft", fig.title), el("div", "fv " + toneClass(fig.tone), fig.value));
      if (fig.note) box.append(el("div", "fn", fig.note));
      node.append(box);
    }
    return node;
  }
  if (item.type === "text") return el("div", "text " + (item.style ?? ""), item.text);
  if (item.type === "button") { const node = el("button", "btn " + (item.style ?? "")); node.textContent = item.title; node.onclick = () => perform(item.action); return node; }
  if (item.type === "chips") {
    const node = el("div", "chips");
    for (const chip of item.chips) { const b = el("button", "chip" + (chip.on ? " on" : ""), chip.title); b.onclick = () => perform(chip.action); node.append(b); }
    return node;
  }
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
  if (scr.error) { $("title").textContent = "PRISM"; $("subtitle").textContent = ""; $("primary").hidden = true; view.replaceChildren(el("div", "empty", scr.error)); return; }
  $("title").textContent = scr.title; $("subtitle").textContent = scr.subtitle ?? "";
  $("primary").hidden = !scr.primary;
  $("primary").setAttribute("aria-label", scr.primary?.title ?? "Ajouter");
  $("primary").onclick = () => perform(scr.primary?.action);
  const nodes = [];
  if (scr.nav) {
    const nav = el("div", "nav");
    const prev = el("button", "", "‹"); prev.setAttribute("aria-label", "Période précédente"); prev.onclick = () => perform(scr.nav.previous);
    const next = el("button", "", "›"); next.setAttribute("aria-label", "Période suivante"); next.onclick = () => perform(scr.nav.next);
    const label = el("div", "label", scr.nav.title); if (scr.nav.badge) label.append(el("small", "", scr.nav.badge));
    nav.append(prev, label);
    if (scr.nav.today) { const now = el("button", "today", "Auj."); now.onclick = () => perform(scr.nav.today); nav.append(now); }
    nav.append(next); nodes.push(nav);
  }
  if (scr.search !== undefined) {
    const input = el("input", "search"); input.type = "search"; input.placeholder = "Rechercher"; input.value = scr.search; input.enterKeyHint = "search";
    input.onchange = () => { const params = { ...here.params }; if (input.value.trim()) params.query = input.value.trim(); else delete params.query; go(here.screen, params, true); };
    nodes.push(input);
  }
  if (here.screen === "home") nodes.push(...homeBanners());
  for (const sec of scr.sections) nodes.push(drawSection(sec));
  view.replaceChildren(...nodes);
  if (restore) window.scrollTo(0, here.scroll ?? 0); else if (resetScroll) window.scrollTo(0, 0);
}

// --- Ce que seule la page sait faire : mode, affichage, copie de secours ---
function homeBanners() {
  const list = [];
  if (state.mode === "mac" && state.pending.length) {
    const sec = { title: "Envoyées au Mac, en attente de validation", items: state.pending.slice(-5).reverse().map((p) => ({ type: "row", icon: "clock", tone: "accent", title: p.libelle || "Opération", detail: p.date.split("-").reverse().join("/") + (p.compte ? " · " + p.compte : ""), value: (p.type === "revenu" ? "+" : "−") + String(p.montant).replace(".", ",") + " €" })),
      note: "Elles apparaîtront dans les soldes après validation sur le Mac, puis « Actualiser depuis le Mac »." };
    const node = drawSection(sec); node.querySelector(".card").classList.add("banner"); list.push(node);
  }
  if (state.mode === "solo") {
    const days = state.lastBackup ? Math.floor((Date.parse(today()) - Date.parse(state.lastBackup)) / 86400000) : null;
    if (days === null || days >= 14) {
      const sec = { items: [{ type: "row", icon: "shield", tone: "warn", title: "Copie de secours", detail: days === null ? "Aucune copie n'a encore été faite" : `La dernière date d'il y a ${days} jours`, action: { kind: "app", name: "backup" } }] };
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
  if (fileIntent === "mac") { state.pending = []; await set("pending", []); toast("Données du Mac chargées"); } else toast("Copie restaurée");
  tab("home");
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
  const cancel = el("button", "", "Annuler"); cancel.onclick = closeSheet;
  const submit = el("button", "go", form.submitTitle ?? "Enregistrer");
  head.append(cancel, el("h3", "", form.title), submit);
  const box = el("div", "card"); const error = el("div", "error"); error.hidden = true;
  const visible = (field) => { if (!field.when) return true; const neq = field.when.includes("!="); const [key, value] = field.when.split(neq ? "!=" : "="); return neq ? values[key] !== value : values[key] === value; };
  const refresh = () => { for (const w of wrappers) w.node.hidden = !visible(w.field); };
  for (const field of form.fields) {
    values[field.id] = field.value;
    if (field.type === "hidden") continue;
    const wrap = el("div", "field" + (field.type === "area" ? " stack" : "") + (field.type === "amount" ? " amount-big" : ""));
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
  const nodes = [head, box, error];
  if (form.note) { const n = el("div", "note"); n.style.cssText = "color:var(--soft);font-size:13px;margin:8px 6px"; n.textContent = form.note; nodes.push(n); }
  if (form.extra) {
    const extra = el("div", "card"); extra.style.marginTop = "16px";
    for (const item of form.extra) { const b = drawItem(item); b.onclick = async () => { closeSheet(); await perform(item.action); if ($("sheet").hidden) render(false); }; extra.append(b); }
    nodes.push(extra);
  }
  submit.onclick = async () => {
    const result = custom ? await custom.onSubmit(values) : await run(form.submit, form.params ?? {}, values);
    if (result?.error) { error.textContent = result.error; error.hidden = false; return; }
    closeSheet(); if (state.stack.length) render(false);
  };
  card.replaceChildren(...nodes); $("sheet").hidden = false; card.scrollTop = 0;
  const first = box.querySelector("input[inputmode=decimal]"); if (first && !first.value) setTimeout(() => first.focus(), 60);
}

// --- Bienvenue ---
function welcome() {
  $("tabs").hidden = true; $("back").hidden = true; $("primary").hidden = true;
  $("title").textContent = "PRISM"; $("subtitle").textContent = "";
  const box = el("div", "welcome");
  box.append(el("h2", "", "Bienvenue"), el("p", "", "Comment voulez-vous utiliser PRISM sur cet iPhone ?"));
  const solo = drawSection({ items: [{ type: "row", icon: "home", tone: "accent", title: "iPhone seul", detail: "Tout reste sur ce téléphone", action: { kind: "none" } }], note: "Vous partez d'un premier compte, ou d'une copie de secours." });
  solo.querySelector(".row").onclick = async () => { state.mode = "solo"; await set("mode", "solo"); setupSolo(); };
  const mac = drawSection({ items: [{ type: "row", icon: "transfer", tone: "accent", title: "Avec PRISM sur Mac", detail: "Le Mac garde les données", action: { kind: "none" } }], note: "L'iPhone consulte, et envoie ses saisies au Mac par le raccourci « " + SHORTCUT + " »." });
  mac.querySelector(".row").onclick = async () => { state.mode = "mac"; await set("mode", "mac"); setupMac(); };
  box.append(solo, mac); $("view").replaceChildren(box);
}
function setupSolo() {
  const box = el("div", "welcome"); box.append(el("h2", "", "Pour commencer"), el("p", "", "Créez votre premier compte, ou reprenez une copie de secours."));
  const sec = drawSection({ items: [{ type: "row", title: "Créer mon premier compte", action: { kind: "none" } }, { type: "row", title: "Restaurer une copie de secours", action: { kind: "none" } }, { type: "row", title: "Retour", tone: "soft", action: { kind: "none" } }] });
  const [create, restore, backRow] = sec.querySelectorAll(".row");
  create.onclick = () => openForm(null, null, { title: "Premier compte", submitTitle: "Créer", fields: [{ id: "name", label: "Nom", type: "text", value: "Compte courant" }, { id: "bank", label: "Banque", type: "text", value: "" }, { id: "balance", label: "Solde actuel", type: "amount", value: "" }],
    onSubmit: async (values) => { const made = ask({ op: "create", values }); if (made.error) return made; await set("data", made.data); state.hasData = true; setTimeout(() => tab("home"), 0); return made; } });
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

// --- Démarrage ---
async function start() {
  const t0 = performance.now();
  state.call = await loadEngine(await (await fetch("prism.wasm")).arrayBuffer(), minimalWasi);
  state.engineMs = Math.round(performance.now() - t0);
  window.prism = { state, ask, go, tab, dryRun: false };
  navigator.storage?.persist?.().then((kept) => { state.protectedStorage = kept; });
  state.mode = await get("mode"); state.hide = (await get("hide")) === true; state.pending = (await get("pending")) ?? []; state.lastBackup = await get("lastBackup");
  const data = await get("data");
  if (data) { const loaded = ask({ op: "load", data }); state.hasData = !loaded.error; }
  if (!state.mode) return welcome();
  if (!state.hasData) return state.mode === "mac" ? setupMac() : setupSolo();
  tab("home");
}

$("back").onclick = back;
for (const b of $("tabs").children) b.onclick = () => tab(b.dataset.tab);
$("sheet").onclick = (event) => { if (event.target === $("sheet") && !$("sheet-card").querySelector(".sheet-head")) return; };
// Au retour au premier plan, le jour a pu changer : on redessine.
document.addEventListener("visibilitychange", () => { if (!document.hidden && state.stack.length && $("sheet").hidden) render(false); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
start().catch((error) => { $("view").replaceChildren(el("div", "empty", "Démarrage impossible : " + error.message)); });
