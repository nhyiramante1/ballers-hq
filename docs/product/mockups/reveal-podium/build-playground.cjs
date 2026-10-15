const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

async function main() {
  const root = path.resolve(__dirname, "../../../..");
  const destination = process.argv[2];
  if (!destination) throw new Error("Usage: node build-playground.cjs <output-directory>");
  const output = path.resolve(destination);
  const assets = Object.fromEntries(["a-podium", "a-personal", "b-podium", "b-personal", "c-podium", "c-personal"].map(key => [
    key, `data:image/png;base64,${fs.readFileSync(path.join(root, "docs/product/assets/reveal-podium", `${key}.png`)).toString("base64")}`,
  ]));
  const result = await esbuild.build({
    stdin: {
      contents: `import React from 'react'; import { createRoot } from 'react-dom/client'; import { RevealPreview } from './apps/web/src/components/reveal-preview/reveal-preview'; createRoot(document.getElementById('root')).render(<RevealPreview assets={${JSON.stringify(assets)}} />);`,
      resolveDir: root,
      loader: "tsx",
    },
    bundle: true,
    write: false,
    outdir: "build",
    minify: true,
    jsx: "automatic",
    alias: {
      react: path.join(root, "node_modules/react"),
      "react-dom": path.join(root, "node_modules/react-dom"),
    },
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const javascript = result.outputFiles.find(file => file.path.endsWith(".js")).text;
  const css = result.outputFiles.find(file => file.path.endsWith(".css")).text;
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, "reveal-playground.html"), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ballers HQ — try all three reveals</title><style>body{margin:0}${css}</style></head><body><div id="root"></div><script>${javascript.replaceAll("</script", "<\\/script")}</script></body></html>`);
  process.stdout.write(`Built ${path.join(output, "reveal-playground.html")}\n`);
}

main().catch(error => { process.stderr.write(`${error.stack}\n`); process.exitCode = 1; });
