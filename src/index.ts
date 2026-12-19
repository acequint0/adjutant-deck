#!/usr/bin/env bun
import { parseArgs } from "node:util";
import { PROJECT_ROOT } from "./config";
import { lanAddresses, startServer } from "./server";

const HELP = `Usage: adjutant-deck [options]

A local control deck: a web UI for your phone or browser plus a Windows helper.

Options:
  -p, --port <port>  Port to listen on (default: deck.json port, then 8777)
  -H, --host <host>  Address to bind (default: 0.0.0.0, so your phone can connect)
  -d, --deck <file>  Deck file to load (default: deck.json)
  -o, --open         Open the deck in the default browser
  -h, --help         Show this help

Examples:
  bun run start
  bun run start --host 127.0.0.1
  bun run start --port 9000 --open`;

function openBrowser(url: string): void {
  const args =
    process.platform === "win32"
      ? ["cmd.exe", "/d", "/c", "start", "", url]
      : process.platform === "darwin"
        ? ["open", url]
        : ["xdg-open", url];
  const child = Bun.spawn(args, { cwd: PROJECT_ROOT, stdio: ["ignore", "ignore", "ignore"], detached: true, windowsHide: true });
  child.unref();
}

try {
  const { values } = parseArgs({
    args: process.argv.slice(2),
    options: {
      port: { type: "string", short: "p" },
      host: { type: "string", short: "H" },
      deck: { type: "string", short: "d" },
      open: { type: "boolean", short: "o" },
      help: { type: "boolean", short: "h" },
    },
    strict: true,
    allowPositionals: false,
  });

  if (values.help) {
    console.log(HELP);
  } else {
    let port: number | undefined;
    if (values.port !== undefined) {
      port = Number(values.port);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("--port must be a whole number from 1 to 65535.");
      }
    }
    const started = startServer({ port, hostname: values.host, deckPath: values.deck });
    const phoneUrls = lanAddresses().map((address) => `http://${address}:${started.port}`);
    console.log(`ADJUTANT DECK — online`);
    console.log(`  Web UI (this PC): ${started.url}`);
    if (phoneUrls.length > 0) {
      for (const url of phoneUrls) console.log(`  Web UI (phone):   ${url}`);
    } else {
      console.log(`  Web UI (phone):   no network address found`);
    }
    console.log(`  Deck file:        ${started.deckPath}`);
    console.log(`  Ask inbox:        ${started.inboxDir}`);
    console.log(`Press Ctrl+C to stop.`);
    if (values.open) openBrowser(started.url);

    const shutdown = () => {
      started.stop();
      process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error("Run with --help to see usage.");
  process.exitCode = 1;
}
