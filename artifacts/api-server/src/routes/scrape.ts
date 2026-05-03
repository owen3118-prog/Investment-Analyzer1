import { Router, type IRouter } from "express";
import * as cheerio from "cheerio";

const router: IRouter = Router();

function extractPrice(text: string): number | undefined {
  const cleaned = text.replace(/[£,\s]/g, "");
  const num = parseFloat(cleaned);
  return isNaN(num) ? undefined : num;
}

function extractBedrooms(text: string): number | undefined {
  const match = text.match(/(\d+)\s*bed/i);
  return match ? parseInt(match[1], 10) : undefined;
}

function normalisePropertyType(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("flat") || lower.includes("apartment")) return "flat";
  if (lower.includes("detached") && lower.includes("semi")) return "semi-detached";
  if (lower.includes("detached")) return "detached";
  if (lower.includes("terraced") || lower.includes("terrace")) return "terraced";
  if (lower.includes("semi")) return "semi-detached";
  if (lower.includes("bungalow")) return "bungalow";
  if (lower.includes("cottage")) return "cottage";
  if (lower.includes("hmo")) return "hmo";
  return raw.trim();
}

router.post("/scrape", async (req, res) => {
  const { url } = req.body as { url?: string };

  if (!url || typeof url !== "string") {
    res.status(400).json({ error: "url is required" });
    return;
  }

  const isRightmove = url.includes("rightmove.co.uk");
  const isZoopla = url.includes("zoopla.co.uk");

  if (!isRightmove && !isZoopla) {
    res.status(400).json({ error: "Only Rightmove and Zoopla URLs are supported" });
    return;
  }

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Accept-Language": "en-GB,en;q=0.9",
        "Accept-Encoding": "gzip, deflate, br",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
      },
    });

    if (!response.ok) {
      res.status(400).json({ error: `Failed to fetch listing: HTTP ${response.status}` });
      return;
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    let address: string | undefined;
    let price: number | undefined;
    let bedrooms: number | undefined;
    let propertyType: string | undefined;
    let description: string | undefined;
    let monthlyRent: number | undefined;

    if (isRightmove) {
      // Try JSON-LD structured data first
      $("script[type='application/ld+json']").each((_, el) => {
        try {
          const json = JSON.parse($(el).html() ?? "{}");
          if (json["@type"] === "Residence" || json["@type"] === "SingleFamilyResidence" || json.name) {
            if (!address && json.address) {
              const a = json.address;
              address = [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode]
                .filter(Boolean)
                .join(", ");
            }
            if (!price && json.offers?.price) price = parseFloat(json.offers.price);
          }
        } catch {
          // ignore
        }
      });

      // Address from page title / header
      if (!address) {
        const h1 = $("h1").first().text().trim();
        if (h1) address = h1;
      }
      if (!address) {
        const title = $("title").text().trim();
        const titleMatch = title.match(/^(.+?)\s*[|–-]/);
        if (titleMatch) address = titleMatch[1].trim();
      }

      // Price
      if (!price) {
        const priceSelectors = [
          "[data-testid='price']",
          ".propertyHeaderPrice",
          "._1gfnqJ3Vtd1z40MlC0MzXu",
          "[class*='price']",
        ];
        for (const sel of priceSelectors) {
          const text = $(sel).first().text().trim();
          if (text) {
            const p = extractPrice(text);
            if (p && p > 1000) { price = p; break; }
          }
        }
      }

      // Bedrooms
      const bedsSelectors = [
        "[data-testid='beds-label']",
        "[class*='bedroom']",
        "svg[aria-label*='bedroom'] + span",
      ];
      for (const sel of bedsSelectors) {
        const text = $(sel).first().text().trim();
        if (text) {
          const b = extractBedrooms(text);
          if (b !== undefined) { bedrooms = b; break; }
        }
      }

      // Also try to find bedrooms from property title text
      if (bedrooms === undefined && address) {
        const b = extractBedrooms(address);
        if (b !== undefined) bedrooms = b;
      }

      // Property type
      const typeSelectors = [
        "[data-testid='property-type']",
        "[class*='propertyType']",
        "[class*='property-type']",
      ];
      for (const sel of typeSelectors) {
        const text = $(sel).first().text().trim();
        if (text) { propertyType = normalisePropertyType(text); break; }
      }

      // Try to detect from page text
      if (!propertyType) {
        const bodyText = $("body").text();
        const typeMatch = bodyText.match(/\b(flat|apartment|terraced|semi-detached|detached|bungalow|cottage|maisonette)\b/i);
        if (typeMatch) propertyType = normalisePropertyType(typeMatch[1]);
      }

      // Description
      const descSelectors = [
        "[data-testid='truncated_text_container']",
        ".OdHjTTUXFabsE2iGHv8r_",
        "[class*='description']",
      ];
      for (const sel of descSelectors) {
        const text = $(sel).first().text().trim().slice(0, 400);
        if (text.length > 30) { description = text; break; }
      }

      // Check if it's a lettings listing (monthly rent)
      const pageText = $("body").text();
      if (price && (url.includes("/to-rent/") || pageText.toLowerCase().includes("per month") || pageText.toLowerCase().includes("pcm"))) {
        monthlyRent = price;
        price = undefined;
      }
    }

    if (isZoopla) {
      // Zoopla structured data
      $("script[type='application/ld+json']").each((_, el) => {
        try {
          const json = JSON.parse($(el).html() ?? "{}");
          if (!address && json.address) {
            const a = json.address;
            address = [a.streetAddress, a.addressLocality, a.postalCode].filter(Boolean).join(", ");
          }
          if (!price && json.offers?.price) price = parseFloat(json.offers.price);
        } catch {
          // ignore
        }
      });

      if (!address) {
        address = $("h1").first().text().trim() || $("title").text().split("|")[0].trim();
      }
      if (!price) {
        const text = $("[data-testid='price']").first().text();
        if (text) price = extractPrice(text) || undefined;
      }
      if (bedrooms === undefined) {
        const text = $("[data-testid='beds-label'], [class*='beds']").first().text();
        if (text) bedrooms = extractBedrooms(text);
      }
    }

    if (!address) {
      res.status(400).json({ error: "Could not extract property data from this listing. The site may be blocking automated access — please enter the details manually." });
      return;
    }

    res.json({
      address: address.trim(),
      price,
      bedrooms,
      propertyType,
      description,
      monthlyRent,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: `Failed to fetch listing: ${msg}` });
  }
});

export default router;
