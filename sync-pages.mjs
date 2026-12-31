import { cpSync, readdirSync, readFileSync, unlinkSync } from "node:fs";
import { execFileSync } from "node:child_process";
// Only prune tracked, hashed Vite assets referenced by the previous precache.
const prior = readFileSync("sw.js", "utf8");
const incoming = readdirSync("dist/assets");
for (const name of readdirSync("assets")) {
  if (
    !incoming.includes(name) &&
    /^[\w.-]+-[\w-]{8}\.(js|css)$/.test(name) &&
    prior.includes("assets/" + name)
  ) {
    execFileSync("git", ["ls-files", "--error-unmatch", "assets/" + name]);
    execFileSync("git", [
      "diff",
      "--exit-code",
      "HEAD",
      "--",
      "assets/" + name,
    ]);
    unlinkSync("assets/" + name);
  }
}
for (const name of readdirSync("dist")) {
  if (
    !/^(assets|index\.html|icon(192|512)\.png|manifest\.webmanifest|registerSW\.js|sw\.js|workbox-[\w-]+\.js|LICENSE\.txt)$/.test(
      name,
    )
  )
    throw Error("Revisar recurso " + name);
  cpSync("dist/" + name, name, { recursive: true });
}
