import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { startServer, type StartedServer } from "../src/server";

let dir: string;
let deckPath: string;
let started: StartedServer;

const deck = {
  title: "TEST DECK",
  port: 8777,
  pages: [
    {
      id: "one",
      name: "ONE",
      color: "#ff0000",
      buttons: [
        { id: "clock", label: "Clock", state: "time", action: { type: "none" } },
        { id: "reload", label: "Reload", action: { type: "reload" } },
      ],
    },
    { id: "two", name: "TWO", color: "#00ff00", buttons: [] },
  ],
};

beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "adjutant-test-"));
  deckPath = path.join(dir, "deck.json");
  writeFileSync(deckPath, JSON.stringify(deck));
  started = startServer({
    port: 0,
    hostname: "127.0.0.1",
    deckPath,
    inboxDir: path.join(dir, "inbox"),
  });
});

afterAll(() => {
  started.stop();
  rmSync(dir, { recursive: true, force: true });
});

test("serves the web UI, deck and state", async () => {
  const html = await fetch(started.url + "/");
  expect(html.status).toBe(200);
  expect(await html.text()).toContain("ADJUTANT");

  const deckRes = await fetch(started.url + "/api/deck");
  expect(deckRes.status).toBe(200);
  expect((await deckRes.json()).pages).toHaveLength(2);

  const state = await (await fetch(started.url + "/api/state")).json();
  expect(state.time).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  expect(state.asks).toBe(0);
});

test("saves asks to the inbox and lists them newest first", async () => {
  const post = async (text: string) =>
    fetch(started.url + "/api/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, page: "one" }),
    });

  const empty = await post("   ");
  expect(empty.status).toBe(400);

  const first = await (await post("Make ALPHA blue")).json();
  expect(first).toMatchObject({ ok: true, id: 1, status: "queued" });
  const second = await (await post("Add an OBS page")).json();
  expect(second.id).toBe(2);

  const mdPath = path.join(dir, "inbox", "ASKS.md");
  expect(existsSync(mdPath)).toBe(true);
  const markdown = readFileSync(mdPath, "utf8");
  expect(markdown).toContain("> Make ALPHA blue");
  expect(markdown).toContain("> Add an OBS page");

  const list = await (await fetch(started.url + "/api/asks")).json();
  expect(list.asks.map((ask: { id: number }) => ask.id)).toEqual([2, 1]);

  const state = await (await fetch(started.url + "/api/state")).json();
  expect(state.asks).toBe(2);
  expect(state.totalAsks).toBe(2);
});

test("reloads an edited deck and rejects unknown buttons", async () => {
  writeFileSync(deckPath, JSON.stringify({ ...deck, title: "EDITED DECK" }));
  const reload = await (
    await fetch(started.url + "/api/press", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pageId: "one", buttonId: "reload" }),
    })
  ).json();
  expect(reload).toEqual({ ok: true, message: "DECK RELOADED" });
  expect((await (await fetch(started.url + "/api/deck")).json()).title).toBe("EDITED DECK");

  const missing = await fetch(started.url + "/api/press", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pageId: "one", buttonId: "nope" }),
  });
  expect(missing.status).toBe(404);
  expect((await missing.json()).ok).toBe(false);
});
