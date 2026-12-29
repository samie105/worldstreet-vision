import assert from "node:assert/strict"
import { test } from "node:test"

import { isComingSoon, isSampleVideo, linkVerdict, watchableFirst } from "../../lib/catalog/coming-soon.ts"

const series = { mainAssetId: null, seasons: [{ episodes: [{ assetId: "e1" }, { assetId: "e2" }] }] }

test("a film is coming soon when its video is missing or not watchable", () => {
  assert.equal(isComingSoon({ mainAssetId: null }, new Set(["a"])), true)
  assert.equal(isComingSoon({ mainAssetId: "gone" }, new Set(["a"])), true)
  assert.equal(isComingSoon({ mainAssetId: "a" }, new Set(["a"])), false)
})

test("search shows films that play before the ones on their way", () => {
  const films = [{ id: 1, comingSoon: true }, { id: 2 }, { id: 3, comingSoon: true }, { id: 4, comingSoon: false }]
  assert.deepEqual(watchableFirst(films).map((f) => f.id), [2, 4, 1, 3])
})

test("a series can be watched once any episode can", () => {
  assert.equal(isComingSoon(series, new Set()), true)
  assert.equal(isComingSoon(series, new Set(["e2"])), false)
})

test("stand-in clips are not the film; archive.org films are", () => {
  assert.equal(isSampleVideo("https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"), true)
  assert.equal(isSampleVideo("https://archive.org/download/detour_1945/detour_4k.ia.mp4"), false)
  assert.equal(isSampleVideo(undefined), false)
})

test("only a missing file counts as dead, not an outage", () => {
  assert.equal(linkVerdict(206), "works")
  assert.equal(linkVerdict(404), "gone")
  assert.equal(linkVerdict(503), "unknown")
})
