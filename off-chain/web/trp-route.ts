// Next.js route handler — copy to FRONTEND/src/app/api/trp/route.ts.
//
// The browser's Tx3 client talks to /api/trp; this forwards to Demeter's TRP
// and adds the API key on the server, so the key never reaches the browser.
// Only the three TRP methods the app needs pass through.
//
// Server-only env (no NEXT_PUBLIC_ prefix): TRP_URL, TRP_API_KEY.
//
// Abuse limits: request and response bodies are capped while they stream in,
// and each client IP gets RATE_LIMIT calls per minute. The rate counter lives
// in this process's memory: fine for `next start` on one machine; on a
// serverless host each instance counts on its own, so put a platform limit
// in front for a long-lived public deployment.

export const runtime = "nodejs";

const ALLOWED = new Set(["trp.resolve", "trp.submit", "trp.checkStatus"]);
const MAX_BODY = 1_000_000; // bytes; a resolve with the vault script is ~40 KB
const MAX_RESPONSE = 2_000_000; // bytes
// One payment is resolve + submit + up to 60 checkStatus polls (5 s apart),
// i.e. ~14 calls a minute while it confirms; 60 leaves room for a few at once.
const RATE_LIMIT = 60;
const WINDOW_MS = 60_000;

const hits = new Map<string, number[]>();

function rpcError(id: unknown, status: number, message: string): Response {
    const safeId = typeof id === "string" || typeof id === "number" ? id : null;
    return Response.json({ jsonrpc: "2.0", id: safeId, error: { code: -32600, message } }, { status });
}

/** Reads a body as UTF-8, giving up (null) as soon as it passes `limit` bytes. */
async function readCapped(body: ReadableStream<Uint8Array> | null, limit: number): Promise<string | null> {
    if (!body) return "";
    const reader = body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) {
            await reader.cancel();
            return null;
        }
        chunks.push(value);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) {
        all.set(c, at);
        at += c.byteLength;
    }
    return new TextDecoder().decode(all);
}

function clientIp(req: Request): string {
    const fwd = req.headers.get("x-forwarded-for");
    return (fwd ? fwd.split(",")[0] : req.headers.get("x-real-ip") ?? "local").trim();
}

function rateLimited(ip: string, now = Date.now()): boolean {
    const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
    const limited = recent.length >= RATE_LIMIT;
    if (!limited) recent.push(now);
    hits.set(ip, recent);
    if (hits.size > 10_000) {
        for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
    }
    return limited;
}

export async function POST(req: Request): Promise<Response> {
    const url = process.env.TRP_URL;
    if (!url) return rpcError(null, 500, "TRP_URL is not configured on the server");

    if (rateLimited(clientIp(req))) return rpcError(null, 429, "too many requests, try again in a minute");

    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_BODY) return rpcError(null, 413, "request too large");
    const text = await readCapped(req.body, MAX_BODY);
    if (text === null) return rpcError(null, 413, "request too large");

    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return rpcError(null, 400, "invalid JSON");
    }
    // One JSON-RPC call per request: no null, arrays (batches) or primitives.
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
        return rpcError(null, 400, "expected one JSON-RPC request object");
    }
    const body = parsed as { method?: unknown; id?: unknown };
    if (typeof body.method !== "string" || !ALLOWED.has(body.method)) {
        return rpcError(body.id, 403, "method not allowed");
    }

    const headers: Record<string, string> = { "content-type": "application/json" };
    if (process.env.TRP_API_KEY) headers["dmtr-api-key"] = process.env.TRP_API_KEY;

    let upstream: Response;
    try {
        upstream = await fetch(url, { method: "POST", headers, body: text, signal: AbortSignal.timeout(30_000) });
    } catch {
        return rpcError(body.id, 502, "TRP endpoint unreachable");
    }
    const reply = await readCapped(upstream.body, MAX_RESPONSE);
    if (reply === null) return rpcError(body.id, 502, "TRP response too large");
    return new Response(reply, {
        status: upstream.status,
        headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
    });
}
