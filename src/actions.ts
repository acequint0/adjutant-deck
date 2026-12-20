import { dlopen, FFIType } from "bun:ffi";
import path from "node:path";
import type { Action } from "./config";

// Virtual-key codes for Windows (user32 keybd_event).
const VK: Record<string, number> = {
  ESC: 0x1b,
  ESCAPE: 0x1b,
  TAB: 0x09,
  ENTER: 0x0d,
  RETURN: 0x0d,
  SPACE: 0x20,
  BACKSPACE: 0x08,
  BKSP: 0x08,
  DELETE: 0x2e,
  DEL: 0x2e,
  INSERT: 0x2d,
  INS: 0x2d,
  HOME: 0x24,
  END: 0x23,
  PAGEUP: 0x21,
  PAGEDOWN: 0x22,
  UP: 0x26,
  DOWN: 0x28,
  LEFT: 0x25,
  RIGHT: 0x27,
  PRINTSCREEN: 0x2c,
  PRTSC: 0x2c,
  PAUSE: 0x13,
  CAPSLOCK: 0x14,
  NUMLOCK: 0x90,
  SCROLLLOCK: 0x91,
  WIN: 0x5b,
  LWIN: 0x5b,
  RWIN: 0x5c,
  APPS: 0x5d,
  MENU: 0x5d,
  CTRL: 0x11,
  CONTROL: 0x11,
  LCTRL: 0xa2,
  RCTRL: 0xa3,
  ALT: 0x12,
  LALT: 0xa4,
  RALT: 0xa5,
  SHIFT: 0x10,
  LSHIFT: 0xa0,
  RSHIFT: 0xa1,
  VOLUME_MUTE: 0xad,
  VOLUME_DOWN: 0xae,
  VOLUME_UP: 0xaf,
  MEDIA_NEXT_TRACK: 0xb0,
  MEDIA_NEXT: 0xb0,
  MEDIA_PREV_TRACK: 0xb1,
  MEDIA_PREV: 0xb1,
  MEDIA_STOP: 0xb2,
  MEDIA_PLAY_PAUSE: 0xb3,
  PLAY_PAUSE: 0xb3,
  BROWSER_BACK: 0xa6,
  BROWSER_FORWARD: 0xa7,
  BROWSER_REFRESH: 0xa8,
  BROWSER_SEARCH: 0xaa,
  BROWSER_HOME: 0xac,
};

// Keys that Windows treats as extended keys.
const EXTENDED = new Set<number>([
  0x2d, 0x2e, 0x24, 0x23, 0x21, 0x22, 0x25, 0x26, 0x27, 0x28, 0x2c, 0x5b, 0x5c, 0x5d,
  0x90, 0xa3, 0xa5, 0xad, 0xae, 0xaf, 0xb0, 0xb1, 0xb2, 0xb3, 0xa6, 0xa7, 0xa8, 0xaa, 0xac,
]);

const KEYEVENTF_EXTENDEDKEY = 0x0001;
const KEYEVENTF_KEYUP = 0x0002;

export type ParsedKey = { vk: number; extended: boolean; name: string };

export function parseKeys(combo: string): ParsedKey[] {
  const tokens = combo.split("+").map((part) => part.trim()).filter(Boolean);
  if (tokens.length === 0) throw new Error("Key action has an empty keys value.");
  return tokens.map((token) => {
    const upper = token.toUpperCase().replace(/^VK_/, "");
    let vk: number | undefined = VK[upper];
    if (vk === undefined && /^[A-Z0-9]$/.test(upper)) vk = upper.charCodeAt(0);
    if (vk === undefined && /^F([1-9]|1[0-9]|2[0-4])$/.test(upper)) vk = 0x6f + Number(upper.slice(1));
    if (vk === undefined) throw new Error(`Unknown key "${token}" in keys "${combo}".`);
    return { vk, extended: EXTENDED.has(vk), name: upper };
  });
}

type KeybdFn = (vk: number, scan: number, flags: number, extraInfo: number) => void;
type User32 = { symbols: { keybd_event: KeybdFn } };
let user32: User32 | null = null;

function getKeybd(): KeybdFn {
  if (process.platform !== "win32") throw new Error("Key actions work only on Windows.");
  if (!user32) {
    const lib = dlopen("user32.dll", {
      keybd_event: { args: [FFIType.u8, FFIType.u8, FFIType.u32, FFIType.u64], returns: FFIType.void },
    });
    user32 = lib as unknown as User32;
  }
  return user32.symbols.keybd_event;
}

export async function runKeys(combo: string): Promise<string> {
  const keys = parseKeys(combo);
  const keybd = getKeybd();
  for (const key of keys) {
    keybd(key.vk, 0, key.extended ? KEYEVENTF_EXTENDEDKEY : 0, 0);
    await Bun.sleep(18);
  }
  for (const key of keys.slice().reverse()) {
    keybd(key.vk, 0, (key.extended ? KEYEVENTF_EXTENDEDKEY : 0) | KEYEVENTF_KEYUP, 0);
    await Bun.sleep(18);
  }
  return `KEYS ${keys.map((key) => key.name).join("+")}`;
}

function spawnDetached(args: string[], cwd: string): void {
  const child = Bun.spawn(args, {
    cwd,
    detached: true,
    stdio: ["ignore", "ignore", "ignore"],
    windowsHide: true,
  });
  child.unref();
}

export type TrimMode = "close" | "minimize";

export async function runTrim(mode: TrimMode, root: string): Promise<string> {
  if (process.platform !== "win32") throw new Error("Game mode works only on Windows.");
  const script = path.resolve(import.meta.dir, "..", "scripts", "trim.ps1");
  const child = Bun.spawn(
    ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-Mode", mode],
    { cwd: root, stdout: "pipe", stderr: "pipe", windowsHide: true },
  );
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) {
    const detail = (stderr || stdout).trim().split(/\r?\n/).filter(Boolean).pop();
    throw new Error(`Game mode failed${detail ? `: ${detail}` : "."}`);
  }
  const line = stdout.trim().split(/\r?\n/).filter(Boolean).pop() ?? "";
  return `GAME MODE: ${line || (mode === "close" ? "CLOSED 0 APPS" : "MINIMIZED 0 WINDOWS")}`;
}

export async function runAction(action: Action, root: string, mode: TrimMode = "close"): Promise<string> {
  switch (action.type) {
    case "key":
      return runKeys(action.keys);
    case "open":
      if (process.platform === "win32") {
        spawnDetached(["cmd.exe", "/d", "/c", "start", "", action.target], root);
      } else if (process.platform === "darwin") {
        spawnDetached(["open", action.target], root);
      } else {
        spawnDetached(["xdg-open", action.target], root);
      }
      return `OPEN ${action.target.toUpperCase()}`;
    case "lock":
      if (process.platform !== "win32") throw new Error("Lock PC works only on Windows.");
      spawnDetached(["rundll32.exe", "user32.dll,LockWorkStation"], root);
      return "LOCK PC";
    case "run":
      if (process.platform === "win32") {
        spawnDetached(["cmd.exe", "/d", "/c", action.command], root);
      } else {
        spawnDetached(["sh", "-c", action.command], root);
      }
      return "COMMAND STARTED";
    case "reload":
      return "DECK RELOADED";
    case "trim":
      return runTrim(mode, root);
    default:
      throw new Error(`Action "${action.type}" runs in the browser UI.`);
  }
}
