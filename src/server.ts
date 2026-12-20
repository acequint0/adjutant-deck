import path from "node:path";
import os from "node:os";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import type { ServerWebSocket } from "bun";
import {
  DEFAULT_DECK_PATH,
  DEFAULT_INBOX_DIR,
  PROJECT_ROOT,
  loadDeck,
  type Deck,
} from "./config";
import { runAction } from "./actions";

export type ServerOptions = {
  port?: number;
  hostname?: string;
  deckPath?: string;
  inboxDir?: string;
  askCommand?: string;
  quiet?: boolean;
};

export type StartedServer = {
  server: ReturnType<typeof Bun.serve>;
  port: number;
  hostname: string;
  url: string;
  deckPath: string;
  inboxDir: string;
  getDeck: () => Deck;
  reloadDeck: () => Deck;
  stop: () => void;
};

type AskRecord = { id: number; at: string; page: string; text: string; status: string };
type WsData = { id: number };

const PUBLIC_DIR = path.resolve(import.meta.dir, "..", "public");
const STATIC_FILES: Record<string, { file: string; type: string }> = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
  "/app.js": { file: "app.js", type: "text/javascript; charset=utf-8" },
  "/style.css": { file: "style.css", type: "text/css; charset=utf-8" },
  "/logo.png": { file: "logo.png", type: "image/png" },
};

const ASK_HEADER = `# ADJUTANT DECK — Freebuff ask inbox

Freebuff: read the newest request at the bottom of this file first.
Project map:
- \`deck.json\` — pages, colors, buttons and actions (edit this to change the deck)
- \`public/\` — the web UI (index.html, style.css, app.js, logo.png)
- \`src/\` — the Bun helper server, deck validation and Windows actions
- \`companion/\` — the Windows helper window (C# WinForms + WebView2)
- \`inbox/\` — this file and asks.jsonl
After a change, run \`bun test\` and \`bun run typecheck\`.
Pages use one hex accent color each. PREV/NEXT navigation tiles are drawn by the UI as one tile each.

---
`;

function two(n: number): string {
  return String(n).padStart(2, "0");
}

function stamp(date: Date = new Date()): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

function clockOf(date: Date): string {
  return `${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

function readAsks(inboxDir: string): AskRecord[] {
  const file = path.join(inboxDir, "asks.jsonl");
  if (!existsSync(file)) return [];
  const asks: AskRecord[] = [];
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    if (line.trim() === "") continue;
    try {
      const parsed = JSON.parse(line) as Partial<AskRecord>;
      if (typeof parsed.id === "number" && typeof parsed.text === "string") {
        asks.push({
          id: parsed.id,
          at: typeof parsed.at === "string" ? parsed.at : "",
          page: typeof parsed.page === "string" ? parsed.page : "",
          text: parsed.text,
          status: typeof parsed.status === "string" ? parsed.status : "queued",
        });
      }
    } catch {
      // Skip a damaged line instead of breaking the inbox.
    }
  }
  return asks;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export function startServer(options: ServerOptions = {}): StartedServer {
  const deckPath = path.resolve(options.deckPath ?? DEFAULT_DECK_PATH);
  const inboxDir = path.resolve(options.inboxDir ?? DEFAULT_INBOX_DIR);
  const root = path.dirname(deckPath);
  let deck = loadDeck(deckPath);
  const hostname = options.hostname ?? "0.0.0.0";
  const envPort = process.env.PORT ? Number(process.env.PORT) : undefined;
  const port = options.port ?? (Number.isInteger(envPort) ? envPort : undefined) ?? deck.port;

  const clients = new Set<ServerWebSocket<WsData>>();
  let nextClientId = 1;

  function broadcast(payload: unknown): void {
    const text = JSON.stringify(payload);
    for (const client of clients) {
      try {
        client.send(text);
      } catch {
        clients.delete(client);
      }
    }
  }

  function currentState() {
    const asks = readAsks(inboxDir);
    const now = new Date();
    return {
      time: clockOf(now),
      date: stamp(now).slice(0, 10),
      asks: asks.filter((ask) => ask.status === "queued").length,
      totalAsks: asks.length,
    };
  }

  function broadcastState(): void {
    broadcast({ type: "state", state: currentState() });
  }

  function reloadDeck(): Deck {
    deck = loadDeck(deckPath);
    broadcast({ type: "deck", deck });
    broadcastState();
    return deck;
  }

  async function handlePress(req: Request): Promise<Response> {
    const body = (await req.json().catch(() => null)) as {
      pageId?: unknown;
      buttonId?: unknown;
      mode?: unknown;
    } | null;
    if (!body || typeof body.pageId !== "string" || typeof body.buttonId !== "string") {
      return json({ ok: false, error: "Missing pageId or buttonId." }, 400);
    }
    const page = deck.pages.find((item) => item.id === body.pageId);
    const button = page?.buttons.find((item) => item.id === body.buttonId);
    if (!page || !button) return json({ ok: false, error: "Button not found in deck.json. Press RELOAD DECK." }, 404);
    const action = button.action;
    if (action.type === "reload") {
      try {
        reloadDeck();
        return json({ ok: true, message: "DECK RELOADED" });
      } catch (error) {
        return json({ ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    }
    if (action.type === "ask" || action.type === "requests" || action.type === "none") {
      return json({ ok: false, error: `Action "${action.type}" runs in the browser UI.` }, 400);
    }
    try {
      const mode = body.mode === "minimize" ? "minimize" : "close";
      const message = await runAction(action, root, mode);
      broadcastState();
      return json({ ok: true, message });
    } catch (error) {
      return json({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  }

  async function handleAsk(req: Request): Promise<Response> {
    const body = (await req.json().catch(() => null)) as { text?: unknown; page?: unknown } | null;
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (text === "") return json({ ok: false, error: "Ask is empty." }, 400);
    if (text.length > 4000) return json({ ok: false, error: "Ask is too long (max 4000 characters)." }, 400);
    const page = typeof body?.page === "string" ? body.page : "";
    mkdirSync(inboxDir, { recursive: true });
    const asks = readAsks(inboxDir);
    const id = asks.reduce((max, ask) => Math.max(max, ask.id), 0) + 1;
    const at = stamp();
    const command = (options.askCommand ?? deck.ask?.command ?? "").trim();
    const status = command !== "" ? "started" : "queued";
    const record: AskRecord = { id, at, page, text, status };
    appendFileSync(path.join(inboxDir, "asks.jsonl"), `${JSON.stringify(record)}\n`, "utf8");
    const mdPath = path.join(inboxDir, "ASKS.md");
    if (!existsSync(mdPath)) appendFileSync(mdPath, ASK_HEADER, "utf8");
    const quoted = text.split(/\r?\n/).map((line) => `> ${line}`).join("\n");
    appendFileSync(
      mdPath,
      `\n## Ask #${id} — ${at}${page !== "" ? ` — page: ${page}` : ""}\n**Status:** ${status}\n\n${quoted}\n`,
      "utf8",
    );
    if (command !== "") {
      try {
        const child = Bun.spawn(["cmd.exe", "/d", "/s", "/c", command], {
          cwd: root,
          env: {
            ...process.env,
            ADJUTANT_ASK_TEXT: text,
            ADJUTANT_ASK_ID: String(id),
            ADJUTANT_ASK_FILE: mdPath,
          },
          detached: true,
          stdio: ["ignore", "ignore", "ignore"],
          windowsHide: true,
        });
        child.unref();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return json({ ok: true, id, status: "queued", message: `ASK #${id} SAVED — COMMAND FAILED: ${message.toUpperCase()}` });
      }
    }
    broadcastState();
    return json({
      ok: true,
      id,
      status,
      message: command !== "" ? `ASK #${id} SENT TO AGENT` : `ASK #${id} SAVED TO INBOX`,
    });
  }

  const server = Bun.serve<WsData>({
    port,
    hostname,
    async fetch(req, srv) {
      const url = new URL(req.url);
      const { pathname } = url;

      if (pathname === "/ws") {
        if (srv.upgrade(req, { data: { id: nextClientId++ } })) return undefined as unknown as Response;
        return new Response("WebSocket upgrade failed", { status: 400 });
      }

      if (req.method === "GET" && pathname in STATIC_FILES) {
        const entry = STATIC_FILES[pathname]!;
        const file = Bun.file(path.join(PUBLIC_DIR, entry.file));
        if (!(await file.exists())) return new Response("Not found", { status: 404 });
        return new Response(file, { headers: { "content-type": entry.type, "cache-control": "no-store" } });
      }

      if (req.method === "GET" && pathname === "/api/deck") return json(deck);
      if (req.method === "GET" && pathname === "/api/state") return json(currentState());
      if (req.method === "GET" && pathname === "/api/asks") {
        const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 20) || 20, 1), 100);
        return json({ asks: readAsks(inboxDir).slice(-limit).reverse() });
      }
      if (req.method === "POST" && pathname === "/api/press") return handlePress(req);
      if (req.method === "POST" && pathname === "/api/ask") return handleAsk(req);
      return json({ ok: false, error: "Not found." }, 404);
    },
    websocket: {
      open(ws) {
        clients.add(ws);
        ws.send(JSON.stringify({ type: "deck", deck }));
        ws.send(JSON.stringify({ type: "state", state: currentState() }));
      },
      close(ws) {
        clients.delete(ws);
      },
      message() {
        // Clients talk over HTTP. The socket only carries deck and state updates.
      },
    },
  });

  const timer = setInterval(() => {
    if (clients.size > 0) broadcastState();
  }, 1000);

  const stop = () => {
    clearInterval(timer);
    for (const client of clients) {
      try {
        client.close();
      } catch {
        // Ignore sockets that are already closed.
      }
    }
    clients.clear();
    server.stop(true);
  };

  const actualPort = server.port ?? port;
  return {
    server,
    port: actualPort,
    hostname,
    url: `http://127.0.0.1:${actualPort}`,
    deckPath,
    inboxDir,
    getDeck: () => deck,
    reloadDeck,
    stop,
  };
}

export function lanAddresses(): string[] {
  const addresses: string[] = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) addresses.push(net.address);
    }
  }
  return addresses;
}
