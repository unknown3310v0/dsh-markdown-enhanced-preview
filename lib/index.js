// src/index.ts
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
var name = "dsh-markdown-enhanced-preview";
var MERMAID_ROUTE_PATH = "/dsh-markdown-enhanced-preview/vendor/mermaid.js";
var cachedAsset = null;
function resolveMermaidFile() {
  const require2 = createRequire(import.meta.url);
  return require2.resolve("mermaid/dist/mermaid.min.js");
}
function loadMermaidAsset(filePath) {
  const loader = async () => {
    const raw = await readFile(filePath ?? resolveMermaidFile());
    const gzipped = gzipSync(raw);
    const etag = `"${createHash("sha1").update(raw).digest("hex").slice(0, 16)}"`;
    return { raw, gzipped, etag };
  };
  if (filePath !== void 0) return loader();
  if (cachedAsset === null) {
    cachedAsset = loader().catch((error) => {
      cachedAsset = null;
      throw error;
    });
  }
  return cachedAsset;
}
function etagMatches(header, etag) {
  if (!header) return false;
  return header.split(",").some((candidate) => {
    const value = candidate.trim().replace(/^W\//u, "");
    return value === "*" || value === etag;
  });
}
function acceptsGzip(header) {
  return typeof header === "string" && /\bgzip\b/iu.test(header);
}
async function serveMermaidAsset(req, res, filePath) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    res.end();
    return;
  }
  let asset;
  try {
    asset = await loadMermaidAsset(filePath);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    res.end("Mermaid asset not found");
    return;
  }
  const headers = {
    "content-type": "text/javascript; charset=utf-8",
    "cache-control": "public, max-age=86400",
    vary: "Accept-Encoding",
    etag: asset.etag
  };
  if (etagMatches(req.headers["if-none-match"], asset.etag)) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  const useGzip = acceptsGzip(req.headers["accept-encoding"]);
  const body = useGzip ? asset.gzipped : asset.raw;
  if (useGzip) headers["content-encoding"] = "gzip";
  headers["content-length"] = body.length;
  res.writeHead(200, headers);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}
function resolveWebServer(ctx) {
  return ctx.webServer ?? ctx.reflect?.get?.("webServer");
}
function registerMermaidRoute(webCtx, resolved) {
  const webServer = resolved ?? resolveWebServer(webCtx);
  if (webServer === void 0) return false;
  const mount = () => webServer.register({
    kind: "exact",
    path: MERMAID_ROUTE_PATH,
    handler: (req, res) => serveMermaidAsset(req, res)
  });
  if (typeof webCtx.effect === "function") {
    webCtx.effect(mount, "markdown-preview: mermaid asset route");
    return true;
  }
  mount();
  return true;
}
function apply(ctx) {
  console.log("[dsh-markdown-enhanced-preview] host half loaded");
  if (typeof ctx.inject === "function") {
    ctx.inject(["webServer"], (webCtx) => {
      registerMermaidRoute(webCtx);
    });
    return;
  }
  registerMermaidRoute(ctx, resolveWebServer(ctx));
}
export {
  MERMAID_ROUTE_PATH,
  apply,
  name,
  serveMermaidAsset
};
