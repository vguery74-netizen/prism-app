// PRISM sur iPhone, prototype : tout se passe sur le téléphone. Les calculs sont faits par le moteur de l'app Mac.
import { loadEngine, minimalWasi } from "./engine.mjs";

const $ = (id) => document.getElementById(id);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
/// Nom du raccourci qui dépose le fichier dans le dossier iCloud.
const SHORTCUT = "PRISM Dépôt";

// --- Stockage sur le téléphone (IndexedDB) ---
function store() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("prism", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("kv");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}
async function get(key) {
  const db = await store();
  return new Promise((resolve, reject) => { const r = db.transaction("kv").objectStore("kv").get(key); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}
async function set(key, value) {
  const db = await store();
  return new Promise((resolve, reject) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(value, key); t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); });
}

let call, mode, kind = "out", pending = [], timings = {};

function show(id) { for (const s of ["welcome", "setup", "main"]) $(s).hidden = s !== id; }
function row(title, detail, amount, positive) {
  const div = document.createElement("div"); div.className = "row";
  const left = document.createElement("div"); left.textContent = title;
  if (detail) { const small = document.createElement("small"); small.textContent = detail; left.appendChild(small); }
  const right = document.createElement("div"); right.className = "num" + (positive ? " pos" : ""); right.textContent = amount;
  div.append(left, right); return div;
}
function fill(select, items, empty) {
  select.replaceChildren();
  if (empty) select.append(new Option(empty, ""));
  for (const item of items) select.append(new Option(item.name ?? item, item.id ?? item));
}

function render() {
  const s = call({ op: "summary", today: today() });
  if (s.error) { $("status").textContent = s.error; return; }
  $("period").textContent = s.label;
  $("income").textContent = s.incomeText; $("expenses").textContent = s.expensesText;
  $("accounts").replaceChildren(...s.accounts.map((a) => row(a.name, "", a.text, false)));
  $("recent").replaceChildren(...(s.recent.length ? s.recent.map((f) => row(f.label, f.date, f.text, f.amount > 0)) : [row("Aucune opération", "", "", false)]));
  fill($("op-account"), s.accounts); fill($("op-category"), s.categories, "Sans catégorie");
  $("pending-card").hidden = pending.length === 0;
  $("pending").replaceChildren(...pending.map((p) => row(p.libelle || "Opération", p.date, (p.type === "revenu" ? "+" : "−") + p.montant + " €", p.type === "revenu")));
  $("refresh-label").hidden = mode !== "mac";
  $("op-note").textContent = mode === "mac" ? "L'opération part vers le Mac par le raccourci « " + SHORTCUT + " »." : "L'opération est enregistrée sur ce téléphone.";
  $("status").textContent = (mode === "mac" ? "Avec PRISM sur Mac" : "iPhone seul") + ` · moteur prêt en ${timings.engine} ms`;
  show("main");
}

async function start() {
  const t0 = performance.now();
  const bytes = await (await fetch("prism.wasm")).arrayBuffer();
  call = await loadEngine(bytes, minimalWasi);
  timings.engine = Math.round(performance.now() - t0);
  window.prism = { call, timings };
  if (navigator.storage?.persist) navigator.storage.persist().then((kept) => { $("storage").textContent = kept ? "Stockage protégé par le système." : "Stockage ordinaire : pensez à la copie de secours."; });
  mode = await get("mode"); pending = (await get("pending")) ?? [];
  const data = await get("data");
  if (!mode) { $("status").textContent = "Bienvenue"; return show("welcome"); }
  if (!data) { $("status").textContent = mode === "mac" ? "Chargez les données déposées par le Mac." : "Créez votre premier compte."; return mode === "mac" ? showEmptyMac() : show("setup"); }
  const loaded = call({ op: "load", data, today: today() });
  if (loaded.error) { $("status").textContent = loaded.error; return show("welcome"); }
  render();
}
function showEmptyMac() { show("main"); for (const id of ["period", "income", "expenses"]) $(id).textContent = "—"; $("refresh-label").hidden = false; }

$("choose-solo").onclick = async () => { mode = "solo"; await set("mode", mode); $("status").textContent = "Créez votre premier compte."; show("setup"); };
$("choose-mac").onclick = async () => { mode = "mac"; await set("mode", mode); $("status").textContent = "Chargez les données déposées par le Mac."; showEmptyMac(); };
$("setup-create").onclick = async () => {
  const balance = Number(($("setup-balance").value || "0").replace(",", ".")) || 0;
  const made = call({ op: "create", today: today(), name: $("setup-name").value.trim() || "Compte courant", balance });
  if (made.error) return ($("status").textContent = made.error);
  await set("data", made.data); render();
};
$("kind-out").onclick = () => { kind = "out"; $("kind-out").className = "on"; $("kind-in").className = ""; };
$("kind-in").onclick = () => { kind = "in"; $("kind-in").className = "on"; $("kind-out").className = ""; };

$("op-save").onclick = async () => {
  const amount = Number($("op-amount").value.replace(",", "."));
  if (!(amount > 0)) return ($("op-note").textContent = "Indiquez un montant.");
  const label = $("op-label").value.trim(), account = $("op-account").value, category = $("op-category").value;
  if (mode === "mac") {
    // Le Mac reste seul à écrire : l'opération part sous la forme d'un petit fichier, par le raccourci.
    const accountName = $("op-account").selectedOptions[0]?.textContent ?? "";
    const item = { type: kind === "in" ? "revenu" : "depense", montant: amount, date: today(), libelle: label, compte: accountName, categorie: category };
    pending.push(item); await set("pending", pending);
    const url = "shortcuts://run-shortcut?name=" + encodeURIComponent(SHORTCUT) + "&input=text&text=" + encodeURIComponent(JSON.stringify(item));
    window.prism.lastShortcut = url;
    render();
    if (!window.prism.dryRun) window.location.href = url;
  } else {
    const saved = call({ op: "add", today: today(), date: today(), account, amount, label, category: category || null, income: kind === "in" });
    if (saved.error) return ($("op-note").textContent = saved.error);
    await set("data", saved.data); render();
  }
  $("op-amount").value = ""; $("op-label").value = "";
};

$("file").onchange = async (event) => {
  const file = event.target.files[0]; if (!file) return;
  const text = await file.text();
  const loaded = call({ op: "load", data: text, today: today() });
  if (loaded.error) return ($("status").textContent = loaded.error);
  // Les données du Mac contiennent désormais ce qu'il a reçu : la liste d'attente repart de zéro.
  await set("data", text); pending = []; await set("pending", pending); render();
};
$("export").onclick = async () => {
  const data = await get("data"); if (!data) return;
  const file = new File([data], "PRISM-secours-" + today() + ".json", { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] });
  const link = document.createElement("a"); link.href = URL.createObjectURL(file); link.download = file.name; link.click();
};
$("reset").onclick = async () => { await set("mode", null); mode = null; $("status").textContent = "Bienvenue"; show("welcome"); };

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
start().catch((error) => { $("status").textContent = "Démarrage impossible : " + error.message; });
