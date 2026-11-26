import test from "node:test";
import assert from "node:assert/strict";
import { authHref, authReturnPath, parseSection, safeReturnPath, sectionForLocation, sectionHome } from "./sections";

test("section detection keeps beats, plugins and music independent", () => {
  for (const path of ["/beats", "/beats/test", "/ru/beats", "/checkout/test", "/orders/123"]) assert.equal(sectionForLocation(path), "beats", path);
  for (const path of ["/ru/vst", "/en/vst/hpdg808", "/hpdg/download"]) assert.equal(sectionForLocation(path), "vst", path);
  for (const path of ["/ru/ham", "/tracks", "/en/tracks/release", "/ru/artists/test/music"]) assert.equal(sectionForLocation(path), "music", path);
  assert.equal(sectionForLocation("/profile", "tab=vst"), "vst");
  assert.equal(sectionForLocation("/profile", "tab=purchases"), "beats");
  assert.equal(sectionForLocation("/profile/messages"), null);
});
test("return destinations preserve exact product, checkout choice, search and anchors", () => {
  for (const path of ["/ru/vst/hpdg808#download", "/checkout/test?payment=contact", "/beats?genre=trap&q=CASE&page=2", "/profile?tab=vst", "/en/ham"]) {
    assert.equal(authReturnPath(path, "music", "ru"), path);
    assert.equal(new URLSearchParams(authHref(path).split("?")[1]).get("next"), path);
  }
  assert.equal(sectionForLocation("/auth", "next=" + encodeURIComponent("/ru/vst/hpdg808#download")), "vst");
});
test("auth fallback uses the last section, never sends all new users to tracks", () => {
  assert.equal(authReturnPath(null, "vst", "ru"), "/ru/vst");
  assert.equal(authReturnPath(null, "music", "en"), "/en/ham");
  assert.equal(authReturnPath(null, null, "ru"), "/beats");
  assert.equal(sectionHome("beats", "en"), "/beats");
  assert.equal(parseSection("https://evil.invalid"), null);
});
test("verification return permits only the exact confirmation page", () => {
  const path = "/auth/verify-email?lang=ru";
  assert.equal(safeReturnPath(path), path);
  assert.equal(sectionForLocation("/auth/verify-email"), "vst");
  for (const unsafe of ["/auth/verify-email/other", "/auth/verify-email/../login", "/auth/verify-email-other"]) {
    assert.equal(safeReturnPath(unsafe), null);
  }
});
test("untrusted return paths cannot leave the site, execute script or loop through auth", () => {
  for (const path of ["https://evil.invalid/", "//evil.invalid/", "/\\evil.invalid", "javascript:alert(1)", "/auth?next=/auth", "/api/auth/logout", "/admin", "/beats/../api/auth/logout", "/%2f%2fevil.invalid", "/beats/%5cevil", "/beats\n", "/beats%00", "/ru/auth", "/beats/%zz"]) {
    assert.equal(safeReturnPath(path), null, path);
    assert.equal(authReturnPath(path, "vst", "en"), "/en/vst", path);
  }
});
