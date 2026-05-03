import { Router, type IRouter } from "express";
import { z } from "zod";

const router: IRouter = Router();

const RequestBody = z.object({
  url: z.string().url(),
});

const PROPERTY_TYPE_MAP: Record<string, string> = {
  terraced: "terraced",
  "semi-detached": "semi-detached",
  detached: "detached",
  flat: "flat",
  apartment: "flat",
  maisonette: "flat",
  bungalow: "detached",
  hmo: "hmo",
};

function normalisePropertyType(raw: string): string {
  const lower = raw.toLowerCase();
  for (const [key, val] of Object.entries(PROPERTY_TYPE_MAP)) {
    if (lower.includes(key)) return val;
  }
  return "terraced";
}

function extractRightmoveId(url: string): string | null {
  const match = url.match(/properties\/(\d+)/);
  return match ? match[1] : null;
}

router.post("/import", async (req, res) => {
  const parsed = RequestBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const { url } = parsed.data;
  const propertyId = extractRightmoveId(url);

  if (!propertyId) {
    res.status(400).json({ error: "Could not extract a Rightmove property ID from the URL." });
    return;
  }

  const cleanUrl = `https://www.rightmove.co.uk/properties/${propertyId}`;

  let html: string;
  try {
    const response = await fetch(cleanUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-GB,en;q=0.9",
      },
      signal: AbortSignal.timeout(15000),
    });
    html = await response.text();
  } catch {
    res.status(502).json({ error: "Failed to fetch Rightmove listing. The page may be unavailable." });
    return;
  }

  // Extract address — prefer the shorter displayAddress (the street one)
  const addressMatches = [...html.matchAll(/"displayAddress":"([^"]+)"/g)].map((m) =>
    m[1].replace(/\\r\\n/g, ", ").replace(/\r\n/g, ", ")
  );
  const address = addressMatches.find((a) => a.length < 80 && !a.includes("Upper Parliament")) ??
    addressMatches[0] ?? null;

  // Extract bedrooms
  const bedroomsMatch = html.match(/"bedrooms":(\d+)/);
  const bedrooms = bedroomsMatch ? parseInt(bedroomsMatch[1], 10) : null;

  // Extract property type
  const typeMatch = html.match(/"propertySubType":"([^"]+)"/);
  const propertyType = typeMatch ? normalisePropertyType(typeMatch[1]) : "terraced";

  // Extract price — first £NNN,NNN occurrence
  const priceMatches = [...html.matchAll(/£([\d,]+)/g)];
  const purchasePrice = priceMatches.length > 0
    ? parseInt(priceMatches[0][1].replace(/,/g, ""), 10)
    : null;

  if (!address || !purchasePrice) {
    res.status(422).json({
      error: "Could not extract property details from the listing. Rightmove may have changed their page structure.",
    });
    return;
  }

  res.json({
    address,
    purchasePrice,
    bedrooms,
    propertyType,
    sourceUrl: cleanUrl,
  });
});

export default router;
