import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
const mime = {
  ".mjs": "text/javascript",
  ".html": "text/html",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};
createServer(async (req, res) => {
  if (req.url === "/") {
    res.writeHead(302, { Location: "/workspace/grocery-classic/index.html" });
    res.end();
    return;
  }
  let match = req.url.match(
    /^\/workspace\/((?:grocery|beverage)-(classic|next))\/(\w+\.(?:html|css|mjs|svg|woff2|png))$/,
  );
  if (match) {
    let [, slug, edition, file] = match;
    let dir = ["entry.mjs", "brand.svg", "station.mjs"].includes(file)
      ? `apps/${slug}/source`
      : file === "shell.mjs"
        ? `shared/${edition}`
        : "shared/web";
    try {
      let data = await readFile(`${dir}/${file}`);
      res.setHeader("Content-Type", mime[extname(file)]);
      res.end(data);
      return;
    } catch {}
  }
  res.writeHead(404);
  res.end();
}).listen(4080, "127.0.0.1", () =>
  console.log("Preview: http://127.0.0.1:4080"),
);
