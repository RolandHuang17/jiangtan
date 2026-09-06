/* 江滩潮涌 · 静态站点 Web 服务器（HTTP 函数，监听 9000） */
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PORT = 9000;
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

const server = http.createServer((req, res) => {
  try {
    let rel = decodeURIComponent((req.url || "/").split("?")[0]);
    rel = path.normalize(rel).replace(/^(\.\.[/\\])+/, "");
    if (rel === "/" || rel === "") rel = "/index.html";
    const target = path.resolve(ROOT, "." + rel);
    // 严格根目录边界：目标必须落在站点根内（或就是根本身）
    if (target !== ROOT && !target.startsWith(ROOT + path.sep)) {
      res.writeHead(403); return res.end("Forbidden");
    }
    let finalTarget = target;
    if (fs.existsSync(finalTarget) && fs.statSync(finalTarget).isDirectory()) {
      finalTarget = path.join(finalTarget, "index.html");
    }
    if (!fs.existsSync(finalTarget)) {
      res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
      return res.end("<h1>404</h1>");
    }
    const ext = path.extname(finalTarget).toLowerCase();
    res.writeHead(200, {
      "content-type": MIME[ext] || "application/octet-stream",
      "cache-control": ext === ".html" ? "no-cache" : "public, max-age=86400",
    });
    fs.createReadStream(finalTarget).pipe(res);
  } catch (e) {
    res.writeHead(500); res.end("error");
  }
});

server.listen(PORT, () => console.log("serving on", PORT));
