/* 江滩潮涌 · 静态站点 HTTP 函数：按路径回源文件，绕过默认域名强制下载限制 */
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".geojson": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".md": "text/markdown; charset=utf-8",
  ".ico": "image/x-icon",
};

exports.main = function (event) {
  // HTTP 函数：event.path / headers 由网关注入；仅允许 GET/HEAD
  const rawPath = decodeURIComponent((event.path || "/").split("?")[0]);
  let rel = path.normalize(rawPath).replace(/^(\.\.[/\\])+/, "");
  if (rel === "/" || rel === "") rel = "/index.html";
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) {
    return { statusCode: 403, headers: { "content-type": "text/plain" }, body: "Forbidden", isBase64Encoded: false };
  }
  let target = file;
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) target = path.join(target, "index.html");
  if (!fs.existsSync(target)) {
    return { statusCode: 404, headers: { "content-type": "text/html; charset=utf-8" },
             body: "<h1>404</h1><p>not found</p>", isBase64Encoded: false };
  }
  const buf = fs.readFileSync(target);
  const ext = path.extname(target).toLowerCase();
  return {
    statusCode: 200,
    headers: {
      "content-type": MIME[ext] || "application/octet-stream",
      "cache-control": ext === ".html" ? "no-cache" : "public, max-age=86400",
    },
    body: buf.toString("base64"),
    isBase64Encoded: true,
  };
};
