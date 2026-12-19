import { check, replay, today, apply } from "./ledger.mjs";
export const event = (type, data, date = today()) => ({
  type,
  data,
  date,
  posted: today(),
  at: Date.now(),
  id: crypto.randomUUID(),
});
const digest = async (s) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
export async function backup(app, events) {
  let body = JSON.stringify({ version: 1, app, events });
  return JSON.stringify({ body, sha256: await digest(body) });
}
export async function decode(app, raw) {
  let { body, sha256 } = JSON.parse(raw);
  check((await digest(body)) === sha256, "Backup checksum failed");
  let v = JSON.parse(body);
  check(
    v.version === 1 && app === v.app && Array.isArray(v.events),
    "Wrong edition or backup version",
  );
  replay(v.events);
  return v.events;
}
export async function connect(app, seed = []) {
  let db,
    rev = 0,
    events = [],
    state;
  if (!globalThis.Native) {
    db = await new Promise((resolve, reject) => {
      let r = indexedDB.open(app, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("journal");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  const conflict = "Database changed or write failed. Reload before retrying.";
  async function io(next, append = false) {
    if (!db) {
      if (next) {
        check(Native.write(rev, JSON.stringify(next), append), conflict);
        return;
      }
      return JSON.parse(Native.read());
    }
    return new Promise((resolve, reject) => {
      let t = db.transaction("journal", next ? "readwrite" : "readonly"),
        o = t.objectStore("journal"),
        req = o.get(1),
        v;
      t.onabort = () => reject(Error(conflict));
      t.oncomplete = () => resolve(v);
      req.onsuccess = () => {
        v = req.result || { rev: 0, events: [] };
        if (next) {
          if (v.rev !== rev) {
            t.abort();
            return;
          }
          o.put(
            { rev: rev + 1, events: append ? [...events, ...next] : next },
            1,
          );
        }
      };
    });
  }
  let loaded = await io();
  rev = loaded.rev;
  events = loaded.events;
  state = replay(events);
  let busy = false;
  async function commit(batch, replace = false) {
    check(!busy, "Already saving");
    busy = true;
    try {
      let candidate = replace ? replay(batch) : structuredClone(state);
      if (!replace) for (let e of batch) apply(candidate, e);
      await io(batch, !replace);
      rev++;
      events = replace ? batch : events.concat(batch);
      state = candidate;
    } finally {
      busy = false;
    }
  }
  if (!rev && seed.length) await commit(seed);
  return {
    get state() {
      return state;
    },
    get events() {
      return events;
    },
    commit,
  };
}
