import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAccessCode } from "./passwords";

test("normalizeAccessCode removes paste marks and keeps the password itself", () => {
  assert.equal(normalizeAccessCode("  AbCdef  "), "AbCdef");
  assert.equal(normalizeAccessCode("\uFEFFAbCdef\u200B"), "AbCdef");
  assert.equal(normalizeAccessCode("AbCdef"), "AbCdef");
});
