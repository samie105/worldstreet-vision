import assert from "node:assert/strict"
import { test } from "node:test"

import { distinctRows, HEADER_TAG, looksModern, mixHeaderFilms, playableFirst } from "../../lib/catalog/header-mix.ts"

const film = (title, extra = {}) => ({ _id: title, title, releaseYear: 2010, ...extra })
const names = (films) => films.map((f) => f.title).join(",")

test("free films alternate with the top films, top film first", () => {
  assert.equal(names(mixHeaderFilms([film("A"), film("B"), film("C")], [film("x"), film("y")])), "A,x,B,y,C")
})

test("free films that can't play are left out", () => {
  assert.equal(names(mixHeaderFilms([film("A")], [film("x", { comingSoon: true }), film("y")])), "A,y")
})

test("a film is never shown twice", () => {
  assert.equal(names(mixHeaderFilms([film("Sintel")], [{ ...film("sintel "), _id: "2" }, film("x"), { ...film("x"), _id: "3" }])), "Sintel,x")
})

test("either list may be empty", () => {
  assert.equal(names(mixHeaderFilms([], [film("x")])), "x")
  assert.equal(names(mixHeaderFilms([film("A"), film("B")], [])), "A,B")
})

test("free films fill the header when there are few others, up to twelve", () => {
  const free = Array.from({ length: 20 }, (_, i) => film(`f${i}`))
  assert.equal(mixHeaderFilms([film("A")], free).length, 12)
  assert.equal(mixHeaderFilms(["A", "B", "C", "D", "E", "F"].map((t) => film(t)), free).length, 12)
})

test("rows that only repeat the ones above are dropped; ranked rows stay", () => {
  const row = (name, ids) => ({ name, titles: ids.split("").map((_id) => ({ _id })) })
  const rows = [row("top", "abc"), row("trending", "abcdef"), row("new", "fedcba"), row("drama", "x"), row("comedy", "axyz"), row("empty", "")]
  assert.deepEqual(distinctRows(rows, (r) => r.name === "top").map((r) => r.name), ["top", "trending", "comedy"])
})

test("only recent films, or ones an admin tagged, suit the header", () => {
  const old = { releaseYear: 1955, posterUrl: "p", tags: [] }
  assert.equal(looksModern(old), false)
  assert.equal(looksModern({ ...old, tags: [HEADER_TAG] }), true)
  assert.equal(looksModern({ ...old, releaseYear: 2008 }), true)
  assert.equal(looksModern({ ...old, releaseYear: 2008, posterUrl: "" }), false)
})

test("modern films that play come first; vintage ones stay where they were", () => {
  const films = [{ id: 1, comingSoon: true, releaseYear: 2020 }, { id: 2, releaseYear: 1940 }, { id: 3, comingSoon: true, releaseYear: 2008 }, { id: 4, releaseYear: 2019 }]
  assert.deepEqual(playableFirst(films).map((f) => f.id), [4, 1, 2, 3])
})

test("a row that always shows needs only one new film, but never shows empty", () => {
  const row = (name, ids) => ({ name, titles: ids.split("").map((_id) => ({ _id })) })
  const rows = [row("full", "abc"), row("short", "x"), row("tiny", ""), row("trending", "abcx")]
  const always = (r) => r.name === "short" || r.name === "tiny"
  assert.deepEqual(distinctRows(rows, () => false, always).map((r) => r.name), ["full", "short"])
})
