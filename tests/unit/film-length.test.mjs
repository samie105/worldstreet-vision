import assert from "node:assert/strict"
import { test } from "node:test"

import { findShortFilmGroup, isFullMovie, shortFilmGroup } from "../../lib/catalog/film-length.ts"

const film = (minutes, extra = {}) => ({ kind: "movie", durationSeconds: minutes * 60, ...extra })
const group = (minutes, extra) => shortFilmGroup(film(minutes, extra))?.slug ?? null

test("10 to 31 minutes is a short film; anything less has its own group", () => {
  assert.deepEqual([3, 9.9, 10, 24, 31, 31.9].map((m) => group(m)), [
    "under-10-minutes", "under-10-minutes", "short-films", "short-films", "short-films", "short-films",
  ])
})

test("32 minutes and up is in neither short group", () => {
  assert.equal(group(32), null)
  assert.equal(group(98), null)
})

test("a full movie runs an hour or more", () => {
  assert.deepEqual([31, 59, 60, 98].map((m) => isFullMovie(film(m))), [false, false, true, true])
})

test("series and films with no length are left out of both", () => {
  assert.equal(isFullMovie(film(384, { kind: "series" })), false)
  assert.equal(group(9, { kind: "series" }), null)
  assert.equal(group(0), null)
})

test("only known categories are found", () => {
  assert.equal(findShortFilmGroup("short-films")?.label, "Short films")
  assert.equal(findShortFilmGroup("nope"), null)
  assert.equal(findShortFilmGroup(undefined), null)
})
