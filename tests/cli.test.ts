import { expect, test } from "bun:test";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

async function run(...args: string[]) {
  const child = Bun.spawn([process.execPath, "src/index.ts", ...args], {
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { stdout, stderr, code };
}

test("shows help without starting the server", async () => {
  const result = await run("--help");
  expect(result.code).toBe(0);
  expect(result.stdout).toContain("Usage: adjutant-deck");
  expect(result.stdout).not.toContain("online");
});

test("invalid options and bad ports fail with a useful message", async () => {
  for (const args of [["--unknown"], ["--port"], ["--port", "abc"], ["--port", "70000"]]) {
    const result = await run(...args);
    expect(result.code).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("--help");
  }
});
