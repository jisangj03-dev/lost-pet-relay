// Cloudflare Pages `_headers` with the same rules as vercel.json and kit/scripts/serve_site.mjs:
// CORS on the public agent files, and the worker's Content-Security-Policy.
export const WORKER_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

export function pagesHeaders(network) {
  const cors = network
    ? ["/agent-manifest.json", "/links.json", "/agent-mcp.json", `/${network}.network.json`, "/.well-known/*"]
    : [];
  return [
    ...cors.map((p) => `${p}\n  Access-Control-Allow-Origin: *`),
    `/runtime/sandbox-worker.js\n  Content-Security-Policy: ${WORKER_CSP}`,
  ].join("\n") + "\n";
}
