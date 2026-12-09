import { test, expect } from "@playwright/test"

import { selectDefaultViewerProfile } from "./utils"

const DOTS = "All WorldStreet platforms"

test("robots keeps non-production builds out of search, sitemap names the production host", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text()
  expect(robots).toMatch(/Disallow: \/\s*$/m)
  const sitemap = await (await request.get("/sitemap.xml")).text()
  expect(sitemap).toContain("https://vision.worldstreetgold.com/")
})

test("OG and X card images are static PNGs", async ({ request }) => {
  for (const path of ["/opengraph-image.png", "/twitter-image.png"]) {
    const res = await request.get(path)
    expect(res.status()).toBe(200)
    expect(res.headers()["content-type"]).toContain("image/png")
  }
})

test("sign-in page has the nine dots and a production canonical", async ({ page }) => {
  await page.goto("/invite/abc")
  await expect(page.getByRole("button", { name: DOTS })).toBeVisible()
  await page.goto("/login")
  await expect(page).toHaveTitle(/Vsion/)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://vision.worldstreetgold.com/login")
})

test.describe("phone width", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test("top bar keeps the nine dots and the account picture on screen", async ({ page, context }) => {
    await selectDefaultViewerProfile(context)
    await page.goto("/")
    for (const name of [DOTS, "Account"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox()
      expect(box).not.toBeNull()
      expect(box!.x + box!.width).toBeLessThanOrEqual(390)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await page.getByRole("button", { name: DOTS }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
  })
})
