
const { chromium } = require("playwright");

const EPISODE_URL =
  "https://www.sonyliv.com/shows/kaun-banega-crorepati-1700000195/shweta-shirish-umre-takes-the-hot-seat-1090548004?watch=true";

const detected = new Map();

function redactUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return `${url.origin}${url.pathname}${url.search ? "?[signed query hidden]" : ""}`;
  } catch {
    return "[URL hidden]";
  }
}

function isMpdUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.pathname.toLowerCase().endsWith(".mpd");
  } catch {
    return false;
  }
}

(async () => {
  const browser = await chromium.launch({
    headless: true
  });

  const page = await browser.newPage();

  page.on("request", request => {
    const url = request.url();

    if (isMpdUrl(url)) {
      detected.set(url, {
        status: "Request observed",
        type: request.resourceType()
      });

      console.log("MPD REQUEST:", redactUrl(url));
    }
  });

  page.on("response", async response => {
    const url = response.url();

    try {
      const headers = await response.allHeaders();
      const contentType = headers["content-type"] || "";

      const mpd =
        isMpdUrl(url) ||
        contentType.toLowerCase().includes("application/dash+xml");

      if (mpd) {
        detected.set(url, {
          status: response.status(),
          contentType
        });

        console.log(
          "MPD RESPONSE:",
          response.status(),
          contentType,
          redactUrl(url)
        );
      }
    } catch (error) {
      console.log("Response inspection warning:", error.message);
    }
  });

  page.on("pageerror", error => {
    console.log("Page error:", error.message);
  });

  try {
    console.log("Opening the specified SonyLIV episode...");
    console.log("Monitoring network requests for 60 seconds.");

    const response = await page.goto(EPISODE_URL, {
      waitUntil: "domcontentloaded",
      timeout: 60000
    });

    console.log("Page HTTP status:", response?.status() ?? "unknown");
    console.log("Page title:", await page.title());

    await page.waitForTimeout(60000);

    if (detected.size > 0) {
      console.log("--------------------------------");
      console.log("RESULT: MPD_DETECTED");
      console.log("Detected manifest entries:", detected.size);
      console.log("Signed query parameters were not printed.");
    } else {
      console.log("--------------------------------");
      console.log("RESULT: NO_MPD_DETECTED");
      console.log("No MPD request or DASH manifest response was observed.");
      process.exitCode = 2;
    }
  } catch (error) {
    console.error("TEST_ERROR:", error.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
