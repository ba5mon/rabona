// A tiny in-memory stand-in for R2's S3 API: PUT/GET/HEAD/DELETE objects and ListObjectsV2 (paged).
import http from "node:http";
export const objects = new Map<string, Buffer>();
export const counts = { put: 0, get: 0, head: 0, del: 0, list: 0 };
export let failPuts = 0;
export const setFailPuts = (n: number) => { failPuts = n; };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function start(): Promise<string> {
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url!, "http://x");
    const [, bucket, ...rest] = u.pathname.split("/");
    const key = rest.map(decodeURIComponent).join("/");
    const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
    if (!req.headers.authorization?.startsWith("AWS4-HMAC-SHA256")) { res.writeHead(403).end("unsigned"); return; }
    if (bucket !== "rabona-test") { res.writeHead(404).end("NoSuchBucket"); return; }
    if (req.method === "GET" && u.searchParams.get("list-type") === "2") {
      counts.list++;
      const prefix = u.searchParams.get("prefix") ?? "", after = u.searchParams.get("continuation-token") ?? "";
      const all = [...objects.keys()].filter((k) => k.startsWith(prefix) && k > after).sort();
      const page = all.slice(0, 7), more = all.length > 7;
      res.writeHead(200, { "content-type": "application/xml" }).end(`<?xml version="1.0"?><ListBucketResult><IsTruncated>${more}</IsTruncated>` +
        page.map((k) => `<Contents><Key>${esc(k)}</Key></Contents>`).join("") + (more ? `<NextContinuationToken>${esc(page[page.length - 1])}</NextContinuationToken>` : "") + `</ListBucketResult>`);
      return;
    }
    if (req.method === "PUT") { counts.put++; if (failPuts > 0) { failPuts--; res.writeHead(500).end("boom"); return; } objects.set(key, Buffer.concat(chunks)); res.writeHead(200).end(); return; }
    if (req.method === "DELETE") { counts.del++; objects.delete(key); res.writeHead(204).end(); return; }
    const o = objects.get(key);
    if (req.method === "HEAD") { counts.head++; res.writeHead(o ? 200 : 404).end(); return; }
    if (req.method === "GET") { counts.get++; if (!o) { res.writeHead(404).end("NoSuchKey"); return; } res.writeHead(200).end(o); return; }
    res.writeHead(400).end();
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => { const a = srv.address() as { port: number }; srv.unref(); r(`http://127.0.0.1:${a.port}`); }));
}
export const failsLeft = () => failPuts;
