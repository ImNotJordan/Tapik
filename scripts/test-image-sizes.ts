/**
 * Tests for sizesInFrame: card image sizes resolved against a device frame
 * (the home page phones, the editor preview). Run: npm run test:images
 */
import assert from "node:assert/strict";
import { sizesInFrame } from "../lib/image-sizes";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

test("100vw in a phone frame is the phone's width", () => assert.equal(sizesInFrame("100vw", 390), "390px"));
test("a share of vw is a share of the frame, rounded up", () => assert.equal(sizesInFrame("46vw", 390), "180px"));
test("min-width conditions are checked against the frame, not the browser", () => {
  assert.equal(sizesInFrame("(min-width: 1024px) 40vw, 100vw", 390), "390px");
  assert.equal(sizesInFrame("(min-width: 1024px) 40vw, 100vw", 1280), "512px");
  assert.equal(sizesInFrame("(min-width: 768px) 360px, 66vw", 768), "360px");
  assert.equal(sizesInFrame("(min-width: 1024px) 440px, (min-width: 560px) 480px, 90vw", 768), "480px");
});
test("max-width conditions", () => assert.equal(sizesInFrame("(max-width: 500px) 100vw, 300px", 390), "390px"));
test("fixed sizes stay as they are", () => assert.equal(sizesInFrame("120px", 390), "120px"));
test("anything unreadable is left alone", () => {
  assert.equal(sizesInFrame("calc(100vw - 32px)", 390), "calc(100vw - 32px)");
  assert.equal(sizesInFrame("(orientation: portrait) 100vw, 50vw", 390), "(orientation: portrait) 100vw, 50vw");
});

console.log(`\n${passed} passed`);
