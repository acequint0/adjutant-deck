import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dir, "..");
const companionDir = path.join(root, "companion");
const vendor = path.join(companionDir, "vendor");
const dist = path.join(root, "dist");
const required = ["Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll"];

if (process.platform !== "win32") {
  console.error("The Windows helper can only be built on Windows.");
  process.exit(1);
}
for (const file of required) {
  if (!existsSync(path.join(vendor, file))) {
    console.error(`Missing companion/vendor/${file}.`);
    process.exit(1);
  }
}
const cscCandidates = [
  "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe",
  "C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe",
];
const csc = cscCandidates.find((candidate) => existsSync(candidate));
if (!csc) {
  console.error("The C# compiler (csc.exe) was not found. Install .NET Framework 4.x.");
  process.exit(1);
}

mkdirSync(dist, { recursive: true });
const out = path.join(dist, "AdjutantHelper.exe");
const args = [
  "/nologo",
  "/target:winexe",
  "/platform:x64",
  "/optimize+",
  "/out:" + out,
  "/r:" + path.join(vendor, "Microsoft.Web.WebView2.Core.dll"),
  "/r:" + path.join(vendor, "Microsoft.Web.WebView2.WinForms.dll"),
  "/r:System.Windows.Forms.dll",
  "/r:System.Drawing.dll",
  path.join(companionDir, "Program.cs"),
];
const result = Bun.spawnSync([csc, ...args], { cwd: root, stdout: "pipe", stderr: "pipe" });
const stdout = result.stdout.toString();
const stderr = result.stderr.toString();
if (result.exitCode !== 0) {
  console.error(stdout + stderr);
  process.exit(result.exitCode ?? 1);
}
for (const file of required) copyFileSync(path.join(vendor, file), path.join(dist, file));
console.log(`Built ${out}`);
