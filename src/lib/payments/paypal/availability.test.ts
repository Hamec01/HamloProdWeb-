import test from "node:test";
import assert from "node:assert/strict";
import { paypalAudienceAllowed } from "./availability";

test("Sandbox is administrator-only; Live is available to buyers", () => {
  assert.equal(paypalAudienceAllowed("sandbox", false), false);
  assert.equal(paypalAudienceAllowed("sandbox", true), true);
  assert.equal(paypalAudienceAllowed("live", false), true);
  assert.equal(paypalAudienceAllowed("live", true), true);
  assert.equal(paypalAudienceAllowed(undefined, true), false);
});
