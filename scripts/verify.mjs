import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, basename } from "node:path";
const root = fileURLToPath(new URL("../dist/", import.meta.url));
const files = readdirSync(root);
const required = ["index.html", "detective.css", "detective-app.mjs", "native-ui.mjs", "address-core.mjs", "address-view.mjs", "explorer-links.mjs", "chain-catalog.mjs", "tim.webp", "favicon.png", "Caveat-LICENSE.txt", "Nunito-LICENSE.txt", "CHAIN-REGISTRY-LICENSE.txt"];
for (const file of required) if (!files.includes(file) || statSync(join(root, file)).size === 0) throw Error("Missing asset: " + file);
for (const file of files.filter(f => /\.(html|css|mjs)$/.test(f) && f !== "chain-catalog.mjs")) {
  const text = readFileSync(join(root, file), "utf8");
  const refs = file.endsWith(".html")
    ? [...text.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]).filter(p=>!p.startsWith("#")&&!p.includes("://"))
    : file.endsWith(".css")
      ? [...text.matchAll(/url\(["']?([^)"']+)["']?\)/g)].map(m=>m[1]).filter(p=>!p.startsWith("data:"))
      : [...text.matchAll(/(?:from\s*|import\(\s*)["'](\.\/[^"']+)["']/g)].map(m=>m[1]);
  for (const ref of refs) if (!files.includes(basename(ref))) throw Error("Missing local reference: "+file+" → "+ref);
}
const html=readFileSync(join(root,"index.html"),"utf8");
if(!html.includes("Content-Security-Policy")||!html.includes("Timtamz • Onchain Detective"))throw Error("Required security or branding metadata missing.");
console.log("Static build verified: "+files.length+" files, "+files.reduce((n,f)=>n+statSync(join(root,f)).size,0)+" bytes.");
