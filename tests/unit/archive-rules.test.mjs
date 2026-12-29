import assert from "node:assert/strict"
import { test } from "node:test"

import {
  archiveFileUrl,
  buildArchiveQuery,
  cleanTitle,
  findVideoCodec,
  locateMoov,
  parseLength,
  rankVideos,
  usableLicence,
} from "../../lib/archive/rules.ts"

const cc = (path) => `https://creativecommons.org/${path}`

test("licences: public domain and commercial CC pass, with their conditions flagged", () => {
  assert.equal(usableLicence(cc("publicdomain/mark/1.0/")).kind, "public-domain")
  assert.equal(usableLicence(cc("publicdomain/zero/1.0/")).kind, "public-domain")
  assert.equal(usableLicence("http://creativecommons.org/licenses/publicdomain/").kind, "public-domain")
  const bySa = usableLicence(cc("licenses/by-sa/3.0/es/"))
  assert.deepEqual([bySa.kind, bySa.label, bySa.shareAlike, bySa.noDerivatives], ["cc", "CC BY-SA 3.0", true, false])
  assert.equal(usableLicence(cc("licenses/by-nd/4.0/")).noDerivatives, true)
})

test("licences: NonCommercial, unknown and missing are refused", () => {
  for (const code of ["by-nc", "by-nc-sa", "by-nc-nd"]) assert.equal(usableLicence(cc(`licenses/${code}/2.5/`)), null)
  assert.equal(usableLicence(undefined), null)
  assert.equal(usableLicence("https://example.com/licenses/by/4.0/"), null)
  assert.equal(usableLicence("https://evil.test/?creativecommons.org/licenses/by/4.0/"), null)
  assert.equal(usableLicence([cc("publicdomain/mark/1.0/"), cc("licenses/by-nc/4.0/")]), null)
})

const file = (name, format, height, length = "4000", extra = {}) => ({
  name, format, height: String(height), length, size: "1000", source: "original", ...extra,
})

test("files: h.264 at 480p beats _512kb, whatever the order", () => {
  const files = [
    file("a_512kb.mp4", "512Kb MPEG4", 240, "4000", { source: "derivative", original: "a.mpeg" }),
    file("a.mp4", "h.264", 480, "4000.4", { source: "derivative", original: "a.mpeg" }),
    file("a.ogv", "Ogg Video", 480),
  ]
  const { videos, videoCount } = rankVideos(files)
  assert.deepEqual(videos.map((v) => v.name), ["a.mp4", "a_512kb.mp4"])
  assert.equal(videoCount, 1)
})

test("files: 1080p beats 4K, trailers and private files are left out", () => {
  const { videos } = rankVideos([
    file("f4k.mp4", "h.264", 2160),
    file("f1080.mp4", "h.264", 1080),
    file("trailer.mp4", "h.264", 1080, "120"),
    file("locked.mp4", "h.264", 1080, "4000", { private: "true" }),
  ])
  assert.deepEqual(videos.map((v) => v.name), ["f1080.mp4", "f4k.mp4"])
})

test("files: a very heavy 1080p copy loses to a lighter 480p one", () => {
  const { videos } = rankVideos([
    file("heavy.mp4", "h.264", 1080, "4000", { size: "4000000000" }),
    file("light.mp4", "h.264", 480, "4000", { size: "400000000" }),
  ])
  assert.deepEqual(videos.map((v) => v.name), ["light.mp4", "heavy.mp4"])
})

test("files: several films in one item are counted; none is no error", () => {
  assert.equal(rankVideos([file("one.mp4", "MPEG4", 480), file("two.mp4", "MPEG4", 480)]).videoCount, 2)
  assert.deepEqual(rankVideos([]), { videos: [], videoCount: 0 })
})

test("file addresses keep folders and escape the rest", () => {
  assert.equal(archiveFileUrl("x", "Content/A Film (1939)#1.mp4"), "https://archive.org/download/x/Content/A%20Film%20(1939)%231.mp4")
})

test("lengths", () => {
  assert.equal(parseLength("5472.94"), 5473)
  assert.equal(parseLength("1:31:12"), 5472)
  assert.equal(parseLength("95 min"), 0)
  assert.equal(parseLength(undefined), 0)
})

test("titles", () => {
  assert.deepEqual(cleanTitle("The Red Mill 1927 Colorized"), { title: "The Red Mill", year: 1927 })
  assert.deepEqual(cleanTitle("Night of the Living Dead (1968) [colorised, 4k]"), { title: "Night of the Living Dead", year: 1968 })
  assert.deepEqual(cleanTitle("Death Race 2000", 1975), { title: "Death Race 2000", year: 1975 })
  assert.deepEqual(cleanTitle("Stranger, The (1946)"), { title: "The Stranger", year: 1946 })
  assert.deepEqual(cleanTitle("themoth"), { title: "themoth", year: null })
})

test("search words cannot change the query", () => {
  const query = buildArchiveQuery('dead") OR licenseurl:(*nc* 1968')
  assert.ok(query.endsWith("AND title:(dead or licenseurl nc) AND (year:1968 OR title:1968)"), query)
  assert.ok(!buildArchiveQuery("  ").includes("title:"))
})

function box(type, size) {
  const bytes = new Uint8Array(16)
  new DataView(bytes.buffer).setUint32(0, size)
  bytes.set(new TextEncoder().encode(type), 4)
  return bytes
}

test("MP4 index is found at the start, or pointed to when it is at the end", () => {
  const start = new Uint8Array([...box("ftyp", 16), ...box("moov", 5000)])
  assert.deepEqual(locateMoov(start), { moovAt: 16 })
  const end = new Uint8Array([...box("ftyp", 16), ...box("mdat", 9000)])
  assert.deepEqual(locateMoov(end), { nextAt: 9016 })
  assert.equal(locateMoov(new TextEncoder().encode("<!DOCTYPE html><html>")), null)
})

test("codec", () => {
  assert.equal(findVideoCodec(new TextEncoder().encode("..stsd..avc1..")), "h264")
  assert.equal(findVideoCodec(new TextEncoder().encode("..stsd..mp4v..")), "other")
  assert.equal(findVideoCodec(new Uint8Array(8)), null)
})
