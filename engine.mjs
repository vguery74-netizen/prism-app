// Charge le moteur de PRISM (WebAssembly) et lui parle en JSON. Utilisable dans la page comme ici, pour les essais.
export async function loadEngine(bytes, wasiImports) {
  const { instance } = await WebAssembly.instantiate(bytes, { wasi_snapshot_preview1: wasiImports(() => instance) });
  if (instance.exports._initialize) instance.exports._initialize();
  const enc = new TextEncoder(), dec = new TextDecoder();
  return function call(request) {
    const input = enc.encode(JSON.stringify(request));
    const ptr = instance.exports.prism_alloc(input.length);
    new Uint8Array(instance.exports.memory.buffer, ptr, input.length).set(input);
    const out = instance.exports.prism_call(ptr, input.length);
    instance.exports.prism_free(ptr);
    const view = new DataView(instance.exports.memory.buffer);
    const length = view.getUint32(out, true);
    const text = dec.decode(new Uint8Array(instance.exports.memory.buffer, out + 4, length));
    instance.exports.prism_free(out);
    return JSON.parse(text);
  };
}

// Le strict nécessaire de WASI : une horloge, du hasard, pas de fichiers, pas de variables d'environnement.
export function minimalWasi(getInstance) {
  const mem = () => new DataView(getInstance().exports.memory.buffer);
  const ok = 0, badf = 8, nosys = 52;
  const base = {
    args_sizes_get: (c, s) => { mem().setUint32(c, 0, true); mem().setUint32(s, 0, true); return ok; },
    args_get: () => ok,
    environ_sizes_get: (c, s) => { mem().setUint32(c, 0, true); mem().setUint32(s, 0, true); return ok; },
    environ_get: () => ok,
    clock_res_get: (id, p) => { mem().setBigUint64(p, 1000000n, true); return ok; },
    clock_time_get: (id, prec, p) => { mem().setBigUint64(p, BigInt(Date.now()) * 1000000n, true); return ok; },
    random_get: (p, n) => { crypto.getRandomValues(new Uint8Array(getInstance().exports.memory.buffer, p, n)); return ok; },
    fd_write: (fd, iovs, count, written) => {
      let total = 0, text = "";
      for (let i = 0; i < count; i++) {
        const ptr = mem().getUint32(iovs + i * 8, true), len = mem().getUint32(iovs + i * 8 + 4, true);
        text += new TextDecoder().decode(new Uint8Array(getInstance().exports.memory.buffer, ptr, len));
        total += len;
      }
      if (text.trim()) console.log("[moteur]", text.trim());
      mem().setUint32(written, total, true);
      return ok;
    },
    fd_prestat_get: () => badf,
    proc_exit: (code) => { throw new Error("moteur arrêté, code " + code); },
  };
  return new Proxy(base, { get: (t, k) => t[k] ?? (() => nosys), has: () => true });
}
