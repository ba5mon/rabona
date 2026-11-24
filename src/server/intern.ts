/**
 * Share repeated short strings in data read from storage. JSON.parse gives every occurrence of a value its own
 * copy, and the data repeats the same short strings tens of thousands of times (answers like "lionel messi",
 * dates, tiers, ids), which cost about 25 MB of the server's 512 MB.
 *
 * makeInterner() returns a function that walks a parsed value in place and swaps each short string for one shared
 * copy. (Not a JSON.parse reviver: with a reviver, V8 keeps the source text of every value while parsing, which
 * needs several times the memory of the text itself.) The pool lives as long as the function: make one per load.
 */
const MAX_LEN = 64; // longer strings rarely repeat

export function makeInterner() {
  const pool = new Map<string, string>();
  const one = (s: string) => {
    if (s.length > MAX_LEN) return s;
    const shared = pool.get(s);
    if (shared !== undefined) return shared;
    pool.set(s, s);
    return s;
  };
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return one(v);
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (v[i] !== null && typeof v[i] !== "number" && typeof v[i] !== "boolean") v[i] = walk(v[i]); return v; }
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      for (const k in o) { const x = o[k]; if (x !== null && typeof x !== "number" && typeof x !== "boolean") o[k] = walk(x); }
    }
    return v;
  };
  return walk as <T>(v: T) => T;
}
