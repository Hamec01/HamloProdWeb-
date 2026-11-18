import test from "node:test";
import assert from "node:assert/strict";
import { beatDeliverySchema } from "./beat-delivery";

test("private delivery accepts Yandex Disk, Google Drive and arbitrary HTTP(S) links", () => {
  for (const url of [
    "https://disk.yandex.ru/d/example-beat",
    "https://yadi.sk/d/example-beat",
    "https://drive.google.com/file/d/1234567890abcdefgh/view?usp=sharing",
    "https://drive.google.com/drive/folders/1234567890abcdefgh",
    "https://drive.google.com/open?id=1234567890abcdefgh",
    "https://www.dropbox.com/scl/fi/example/beat.zip?dl=1",
    "https://files.example.com/beat.zip?token=abc%2B123&download=1#files",
    "https://files.example.com:8443/beat.wav",
    "http://files.example.com/beat.mp3",
  ]) {
    assert.deepEqual(beatDeliverySchema.parse({ url: `  ${url}  ` }), { url });
  }
});

test("private delivery rejects invalid URLs, executable schemes and embedded credentials", () => {
  for (const url of [
    "not a URL",
    "disk.yandex.ru/d/example-beat",
    "/beat.zip",
    "//files.example.com/beat.zip",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///tmp/beat.zip",
    "ftp://files.example.com/beat.zip",
    "https://",
    "https://user:pass@files.example.com/beat.zip",
    "https://user@files.example.com/beat.zip",
    `https://files.example.com/${"a".repeat(4000)}`,
  ]) {
    assert.equal(beatDeliverySchema.safeParse({ url }).success, false, url);
  }
});

test("private delivery can be cleared and rejects unexpected fields", () => {
  assert.deepEqual(beatDeliverySchema.parse({ url: "  " }), { url: "" });
  assert.equal(beatDeliverySchema.safeParse({ url: "", beatId: "another-beat" }).success, false);
});
