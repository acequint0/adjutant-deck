import { existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dir, "..");
const exe = path.join(root, "dist", "AdjutantHelper.exe");
if (!existsSync(exe)) {
  console.error("The helper is not built. Run: bun run build:companion");
  process.exit(1);
}
const child = Bun.spawn([exe, ...process.argv.slice(2)], {
  cwd: root,
  stdio: ["ignore", "ignore", "ignore"],
  detached: true,
});
child.unref();
console.log("Adjutant helper started.");
