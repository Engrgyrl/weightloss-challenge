import assert from "node:assert/strict";
import test from "node:test";
import { clearUnlockFailures, recordUnlockFailure, tooManyUnlockAttempts } from "./rate-limit";

function requestWithIp(ip: string): Request {
  return new Request("http://127.0.0.1/api/unlock", {
    headers: { "x-forwarded-for": ip },
  });
}

test("successful logins do not consume the unlock limit", () => {
  const request = requestWithIp("203.0.113.10");
  clearUnlockFailures(request);
  for (let i = 0; i < 12; i += 1) {
    assert.equal(tooManyUnlockAttempts(request), false);
    clearUnlockFailures(request);
  }
});

test("eight failed unlocks block the next attempt", () => {
  const request = requestWithIp("203.0.113.11");
  clearUnlockFailures(request);
  for (let i = 0; i < 8; i += 1) {
    assert.equal(tooManyUnlockAttempts(request), false);
    recordUnlockFailure(request);
  }
  assert.equal(tooManyUnlockAttempts(request), true);
  clearUnlockFailures(request);
  assert.equal(tooManyUnlockAttempts(request), false);
});
