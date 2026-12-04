const { chromium } = require("playwright");

const EPISODE_URL =
  "https://www.sonyliv.com/shows/kaun-banega-crorepati-1700000195/sujeet-kumar-s-journey-to-the-jackpot-1090557937?watch=true";

function hideQuery(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}${parsed.search ? "?[query hidden]" : ""}`;
  } catch {
    return "[URL hidden]";
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const found = new Map();

  page.on("request", request => {
    const url = request.url();
    if (/\.mpd(?:$|[?#])/i.test(url)) {
      found.set(url, { source: "request", status: "not checked" });
      console.log("MPD request detected:", hideQuery(url));
    }
  });

  page.on("response", response => {
    const url = response.url();
    if (/\.mpd(?:$|[?#])/i.test(url)) {
      found.set(url, { source: "response", status: response.status() });
      console.log(`MPD response detected (HTTP ${response.status()}):`, hideQuery(url));
    }
  });

  try {
    console.log("Opening the public episode page. No sign-in, playback click, or access-control bypass is performed.");
    await page.goto(EPISODE_URL, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(45000);

    if (found.size > 0) {
      console.log(`RESULT: MPD_DETECTED (${found.size} unique MPD URL(s)).`);
      console.log("This confirms detection on this one page only; it does not verify playback, URL conversion, other episodes, or scheduled playlist updates.");
    } else {
      console.log("RESULT: NO_MPD_DETECTED during the observation window.");
      console.log("The page may require normal user interaction, a different browser context, or may not expose an MPD request during page load.");
      process.exitCode = 2;
    }
  } catch (error) {
    console.error("TEST_ERROR:", error.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
