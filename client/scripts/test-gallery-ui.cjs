// Isolated UI regression check: fixture API, production Next server, no real wallet/database.
// Run after `npm run build`: node scripts/test-gallery-ui.cjs
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { readFileSync, mkdirSync } = require("node:fs");
const { resolve } = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("@playwright/test");

const image = readFileSync(resolve(__dirname, "../public/loginregister.jpg"));
const artist = { id: "fixture-artist", username: "Linh Nguyễn", bio: "Những câu chuyện nhỏ qua ánh sáng và màu sắc.", walletAddress: "0x1111111111111111111111111111111111111111" };
const works = Array.from({ length: 25 }, (_, i) => ({ id: `fixture-${i}`, title: i === 1 ? "Một khoảng trời rất xa và những câu chuyện được kể bằng ánh sáng, màu sắc và ký ức" : ["Khoảng lặng", "Nắng qua ô cửa", "Sau cơn mưa", "Góc phố cũ"][i % 4], thumbnailUrl: "/uploads/test-valid.jpg", originalIpfsCid: "/uploads/test-original.jpg", artist, tokenId: i % 2 ? String(i) : null, category: { id: "photo", name: "Nhiếp ảnh" }, status: "DRAFT", _count: { likes: i + 2, comments: i } }));
const profileWorks = works.slice(0, 4).map(work => ({ ...work }));
profileWorks[1].thumbnailUrl = "/uploads/missing.jpg";
profileWorks[2].thumbnailUrl = "ipfs://bafyfixture/image.jpg";
profileWorks[2].originalIpfsCid = null;
profileWorks[3].thumbnailUrl = "/uploads/missing.jpg";
profileWorks[3].originalIpfsCid = "/uploads/missing-original.jpg";

const api = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const json = data => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(data)); };
  if (["/uploads/test-valid.jpg", "/uploads/test-original.jpg"].includes(url.pathname)) {
    res.setHeader("Content-Type", "image/jpeg"); res.setHeader("Cache-Control", "public, max-age=86400"); res.end(image); return;
  }
  if (url.pathname.startsWith("/api/users/")) return json({ user: { ...artist, createdArtworks: profileWorks } });
  if (url.pathname === "/api/collections" || url.pathname === "/api/artworks/marketplace") return json({ collections: [], artworks: [], total: 0, pages: 1, filters: { categories: [], collections: [] } });
  if (url.pathname === "/api/artworks") {
    const page = Number(url.searchParams.get("page")) || 1;
    assert.equal(url.searchParams.get("limit"), "12");
    return json({ artworks: works.slice((page - 1) * 12, page * 12), page, pages: 3, total: 25, categories: [{ id: "photo", name: "Nhiếp ảnh" }] });
  }
  if (url.pathname.startsWith("/api/social/artists/")) return json({ followers: 0, following: false });
  res.statusCode = 404; json({ error: "Fixture not found" });
});

async function main() {
  await new Promise((done, reject) => { api.once("error", reject); api.listen(4002, "127.0.0.1", done); });
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "3108"], { cwd: resolve(__dirname, ".."), env: { ...process.env, BACKEND_API_URL: "http://127.0.0.1:4002" }, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  let logs = "";
  server.stdout.on("data", data => { logs += data; }); server.stderr.on("data", data => { logs += data; });
  let browser;
  try {
    for (let i = 0; i < 80; i++) {
      try { if ((await fetch("http://127.0.0.1:3108/how-it-works")).ok) break; } catch {}
      if (i === 79) throw new Error(`Next did not start: ${logs}`);
      await new Promise(done => setTimeout(done, 250));
    }
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    let fallbackGateway = false;
    await page.route("**/_next/image?*", route => {
      const url = new URL(route.request().url());
      return url.searchParams.get("url")?.includes("bafyfixture") ? route.fulfill({ status: 502, body: "Fixture gateway unavailable" }) : route.continue();
    });
    await page.route("https://gateway.pinata.cloud/ipfs/bafyfixture/**", route => route.fulfill({ status: 502, body: "Fixture gateway unavailable" }));
    await page.route("https://ipfs.io/ipfs/bafyfixture/**", route => { fallbackGateway = true; return route.fulfill({ contentType: "image/jpeg", body: image }); });
    const screenshots = resolve(__dirname, "../../output/ui-review"); mkdirSync(screenshots, { recursive: true });
    const noOverflow = async () => {
      const overflow = await page.evaluate(() => [...document.querySelectorAll("body *")].filter(node => {
        const box = node.getBoundingClientRect(); return box.width && (box.right > innerWidth + 1 || box.left < -1);
      }).slice(0, 10).map(node => `${node.tagName}.${node.className} right=${node.getBoundingClientRect().right}`));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Horizontal overflow at ${page.url()}: ${overflow.join(", ")}`);
    };
    const chrome = async () => { assert.equal(await page.locator(".site-header").count(), 1); assert.equal(await page.locator(".site-footer").count(), 1); };

    await page.goto("http://127.0.0.1:3108/gallery?ref=review&tag=a&tag=b");
    await page.locator(".gallery-item").first().waitFor();
    await chrome(); await noOverflow();
    assert.equal(await page.locator(".gallery-item").count(), 12);
    assert.ok((await page.locator(".gallery-image").first().boundingBox()).y < 650);
    await page.screenshot({ path: resolve(screenshots, "gallery-desktop.png"), fullPage: false });
    await page.getByRole("button", { name: "Trang sau", exact: true }).click();
    await page.waitForURL(url => url.searchParams.get("page") === "2");
    assert.equal(new URL(page.url()).searchParams.get("ref"), "review");
    assert.deepEqual(new URL(page.url()).searchParams.getAll("tag"), ["a", "b"]);
    await page.waitForTimeout(700);
    assert.ok((await page.locator("#gallery-results").boundingBox()).y >= 65, "Sticky header hides results");
    await page.getByRole("button", { name: "NFT", exact: true }).click();
    await page.waitForURL(url => url.searchParams.get("kind") === "nft" && url.searchParams.get("page") === "1");
    await page.getByRole("button", { name: "Trang sau", exact: true }).click();
    await page.waitForURL(url => url.searchParams.get("page") === "2");
    await page.getByRole("textbox", { name: "Tìm tác phẩm hoặc nghệ sĩ" }).fill("ánh sáng");
    await page.waitForURL(url => url.searchParams.get("search") === "ánh sáng" && url.searchParams.get("page") === "1");

    await page.goto(`http://127.0.0.1:3108/artists/${artist.walletAddress}`);
    await page.locator(".artist-artwork-card").first().waitFor(); await chrome();
    const cards = page.locator(".artist-artwork-card");
    await page.waitForFunction(() => [...document.querySelectorAll(".artist-artwork-card .resilient-image")].every(node => node.getAttribute("aria-busy") === "false"));
    assert.equal(await cards.locator("img").count(), 3);
    assert.ok(await cards.nth(1).locator("img").evaluate(img => img.complete && img.naturalWidth > 0), "Original fallback did not load");
    assert.ok(fallbackGateway, "Secondary IPFS gateway was not tried");
    assert.equal(await cards.nth(3).getByText("Không tải được ảnh").count(), 1);
    const heights = await cards.evaluateAll(nodes => nodes.slice(0, 3).map(node => node.getBoundingClientRect().height));
    assert.ok(Math.max(...heights) - Math.min(...heights) < 2, "Card heights differ");
    await noOverflow();
    await page.screenshot({ path: resolve(screenshots, "artist-desktop.png"), fullPage: true });
    for (const width of [768, 640, 390, 320]) {
      await page.setViewportSize({ width, height: 844 }); await noOverflow();
      await page.goto("http://127.0.0.1:3108/gallery"); await page.locator(".gallery-item").first().waitFor(); await noOverflow();
      await page.getByRole("button", { name: "NFT", exact: true }).click();
      await page.waitForURL(url => url.searchParams.get("kind") === "nft");
      if (width === 390) await page.screenshot({ path: resolve(screenshots, "gallery-mobile.png"), fullPage: false });
      await page.goto(`http://127.0.0.1:3108/artists/${artist.walletAddress}`); await page.locator(".artist-page:visible").waitFor();
    }
    for (const card of await page.locator(".artist-artwork-card:visible").all()) {
      await card.scrollIntoViewIfNeeded();
      await card.locator(".resilient-image[aria-busy=false]").waitFor();
    }
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: resolve(screenshots, "artist-mobile.png"), fullPage: true });
    for (const path of ["/how-it-works", "/profile", "/login", "/admin", "/unknown-page"]) {
      await page.goto(`http://127.0.0.1:3108${path}`); await chrome();
    }
    assert.deepEqual(errors, []);
    await require("./check-transfer-ui.cjs")(browser, screenshots);
    console.log("PASS: shared header/footer, 12-item pagination, URL preservation/reset, image/original/IPFS fallbacks, equal cards, desktop/mobile layout. Screenshots: output/ui-review/");
  } finally {
    await browser?.close(); server.kill(); api.closeAllConnections(); await new Promise(done => api.close(done));
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
