import { expect, test } from "bun:test";
import { parseKeys } from "../src/actions";

test("parses key combos and virtual keys", () => {
  expect(parseKeys("CTRL+SHIFT+ESC").map((key) => key.vk)).toEqual([0x11, 0x10, 0x1b]);
  expect(parseKeys("VK_MEDIA_PLAY_PAUSE")[0]).toMatchObject({ vk: 0xb3, extended: true });
  expect(parseKeys("WIN+SHIFT+S").map((key) => key.vk)).toEqual([0x5b, 0x10, 0x53]);
  expect(parseKeys("F5")[0]!.vk).toBe(0x74);
});

test("rejects empty combos and unknown keys", () => {
  expect(() => parseKeys("")).toThrow("empty keys value");
  expect(() => parseKeys("CTRL+NOPE")).toThrow('Unknown key "NOPE"');
});
