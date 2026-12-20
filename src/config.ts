import { readFileSync } from "node:fs";
import path from "node:path";

export type KeyAction = { type: "key"; keys: string };
export type OpenAction = { type: "open"; target: string };
export type LockAction = { type: "lock" };
export type RunAction = { type: "run"; command: string };
export type ReloadAction = { type: "reload" };
export type TrimAction = { type: "trim" };
export type UiAction = { type: "ask" | "requests" | "none" };
export type Action = KeyAction | OpenAction | LockAction | RunAction | ReloadAction | TrimAction | UiAction;

export type DeckButton = {
  id: string;
  label: string;
  icon?: string;
  hint?: string;
  state?: string;
  action: Action;
};

export type DeckPage = {
  id: string;
  name: string;
  subtitle?: string;
  color: string;
  buttons: DeckButton[];
};

export type Deck = {
  title: string;
  subtitle?: string;
  port: number;
  ask?: { command?: string };
  pages: DeckPage[];
};

export const ACTION_TYPES = ["key", "open", "lock", "run", "reload", "trim", "ask", "requests", "none"] as const;

export const PROJECT_ROOT = path.resolve(import.meta.dir, "..");
export const DEFAULT_DECK_PATH = path.join(PROJECT_ROOT, "deck.json");
export const DEFAULT_INBOX_DIR = path.join(PROJECT_ROOT, "inbox");
export const DEFAULT_PORT = 8777;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireText(value: unknown, where: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${where} must be a non-empty string.`);
  }
  return value.trim();
}

function validateAction(raw: unknown, where: string): Action {
  if (!isRecord(raw)) throw new Error(`${where}.action must be an object.`);
  const type = raw.type;
  if (typeof type !== "string" || !(ACTION_TYPES as readonly string[]).includes(type)) {
    throw new Error(`${where}.action.type must be one of: ${ACTION_TYPES.join(", ")}.`);
  }
  switch (type) {
    case "key":
      return { type, keys: requireText(raw.keys, `${where}.action.keys`) };
    case "open":
      return { type, target: requireText(raw.target, `${where}.action.target`) };
    case "run":
      return { type, command: requireText(raw.command, `${where}.action.command`) };
    default:
      return { type: type as "lock" | "reload" | "trim" | "ask" | "requests" | "none" };
  }
}

export function validateDeck(raw: unknown): Deck {
  if (!isRecord(raw)) throw new Error("deck.json must contain a JSON object.");
  const title = typeof raw.title === "string" && raw.title.trim() !== "" ? raw.title.trim() : "ADJUTANT";
  const subtitle = typeof raw.subtitle === "string" ? raw.subtitle : undefined;
  const port = raw.port === undefined ? DEFAULT_PORT : raw.port;
  if (typeof port !== "number" || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("deck.json: port must be a whole number from 1 to 65535.");
  }
  let ask: Deck["ask"];
  if (raw.ask !== undefined) {
    if (!isRecord(raw.ask)) throw new Error("deck.json: ask must be an object.");
    if (raw.ask.command !== undefined && typeof raw.ask.command !== "string") {
      throw new Error("deck.json: ask.command must be a string.");
    }
    ask = { command: typeof raw.ask.command === "string" ? raw.ask.command.trim() : "" };
  }
  if (!Array.isArray(raw.pages) || raw.pages.length === 0) {
    throw new Error("deck.json: pages must be a non-empty array.");
  }
  const pageIds = new Set<string>();
  const pages: DeckPage[] = raw.pages.map((rawPage, pageIndex) => {
    const pageWhere = `deck.json: pages[${pageIndex}]`;
    if (!isRecord(rawPage)) throw new Error(`${pageWhere} must be an object.`);
    const id = requireText(rawPage.id, `${pageWhere}.id`);
    if (pageIds.has(id)) throw new Error(`deck.json: page id "${id}" is used more than once.`);
    pageIds.add(id);
    const name = requireText(rawPage.name, `${pageWhere}.name`);
    const color = requireText(rawPage.color, `${pageWhere}.color`);
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
      throw new Error(`${pageWhere}.color must be a hex color like "#ff3b3b".`);
    }
    if (!Array.isArray(rawPage.buttons)) throw new Error(`${pageWhere}.buttons must be an array.`);
    const buttonIds = new Set<string>();
    const buttons: DeckButton[] = rawPage.buttons.map((rawButton, buttonIndex) => {
      const buttonWhere = `${pageWhere}.buttons[${buttonIndex}]`;
      if (!isRecord(rawButton)) throw new Error(`${buttonWhere} must be an object.`);
      const buttonId = requireText(rawButton.id, `${buttonWhere}.id`);
      if (buttonIds.has(buttonId)) throw new Error(`${pageWhere}: button id "${buttonId}" is used more than once.`);
      buttonIds.add(buttonId);
      const button: DeckButton = {
        id: buttonId,
        label: requireText(rawButton.label, `${buttonWhere}.label`),
        action: validateAction(rawButton.action, buttonWhere),
      };
      if (typeof rawButton.icon === "string" && rawButton.icon.trim() !== "") button.icon = rawButton.icon.trim();
      if (typeof rawButton.hint === "string" && rawButton.hint.trim() !== "") button.hint = rawButton.hint.trim();
      if (typeof rawButton.state === "string" && rawButton.state.trim() !== "") button.state = rawButton.state.trim();
      return button;
    });
    const page: DeckPage = { id, name, color, buttons };
    if (typeof rawPage.subtitle === "string" && rawPage.subtitle.trim() !== "") page.subtitle = rawPage.subtitle.trim();
    return page;
  });
  const deck: Deck = { title, port, pages };
  if (subtitle !== undefined) deck.subtitle = subtitle;
  if (ask !== undefined) deck.ask = ask;
  return deck;
}

export function loadDeck(deckPath: string = DEFAULT_DECK_PATH): Deck {
  let text: string;
  try {
    text = readFileSync(deckPath, "utf8");
  } catch {
    throw new Error(`Cannot read deck file: ${deckPath}`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new Error(`deck.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  return validateDeck(raw);
}
