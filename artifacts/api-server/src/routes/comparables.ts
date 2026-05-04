import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();

router.post("/comparables", async (req, res) => {
  const { address, postcode, propertyType, bedrooms, purchasePrice, rentalIncome } = req.body as {
    address?: string;
    postcode?: string;
    propertyType?: string;
    bedrooms?: number;
    purchasePrice?: number;
    rentalIncome?: number;
  };

  if (!address) {
    res.status(400).json({ error: "address is required" });
    return;
  }

  const extractedPostcode = postcode ?? (address.match(/[A-Z]{1,2}[0-9][0-9A-Z]?\s*[0-9][A-Z]{2}/i)?.[0] ?? null);
  const bedsCtx = bedrooms ? `${bedrooms} bedrooms` : "unknown bedrooms";
  const typeCtx = propertyType ?? "residential";
  const priceCtx = purchasePrice ? `Purchase price: £${purchasePrice.toLocaleString("en-GB")}. ` : "";
  const rentCtx = rentalIncome ? `Target rent: £${rentalIncome}/month. ` : "";

  const systemPrompt = `You are a UK property market analyst with deep knowledge of Rightmove, Zoopla, and Land Registry sold price data. You provide realistic, evidence-based comparable analysis for residential property investors. Your comparables are plausible, location-specific, and reflect actual market conditions in the area.`;

  const userPrompt = `Generate a comprehensive comparable property analysis for the following property:

Address: ${address}
Postcode: ${extractedPostcode ?? "unknown"}
Type: ${typeCtx}, ${bedsCtx}
${priceCtx}${rentCtx}

Please research and generate realistic comparable properties within 0.5 miles of this address. Use your knowledge of property prices, rental values, and market activity in this specific area.

Return ONLY a valid JSON object with this exact structure:

{
  "soldComparables": [
    {
      "address": "<nearby street address within 0.5 miles>",
      "price": <number: sold price GBP>,
      "pricePerSqft": <number: GBP per sq ft if estimable>,
      "bedrooms": <integer>,
      "propertyType": "<type>",
      "distanceMiles": <number: 0.0 to 0.5>,
      "status": "sold",
      "date": "<YYYY-MM format, within last 12 months>",
      "daysOnMarket": <integer or null>,
      "notes": "<brief note on condition, any price reduction, or notable features>",
      "url": null
    }
  ],
  "onMarketComparables": [
    {
      "address": "<nearby street address within 0.5 miles>",
      "price": <number: asking price GBP>,
      "pricePerSqft": <number or null>,
      "bedrooms": <integer>,
      "propertyType": "<type>",
      "distanceMiles": <number: 0.0 to 0.5>,
      "status": "otm",
      "date": "<YYYY-MM-DD: listed date>",
      "daysOnMarket": <integer>,
      "notes": "<brief note: condition, price reduction history, time on market>",
      "url": null
    }
  ],
  "rentalComparables": [
    {
      "address": "<nearby street address within 0.5 miles>",
      "price": <number: monthly rent GBP>,
      "pricePerSqft": null,
      "bedrooms": <integer>,
      "propertyType": "<type>",
      "distanceMiles": <number: 0.0 to 0.5>,
      "status": "rented",
      "date": "<YYYY-MM: tenancy start or listing date>",
      "daysOnMarket": <integer or null>,
      "notes": "<brief note: furnished/unfurnished, included bills, tenant type>",
      "url": null
    }
  ],
  "marketSummary": "<2-3 paragraph summary of what the comparable evidence tells us about value, demand, and pricing in this specific micro-location>",
  "averageSoldPrice": <number: average of sold comps GBP>,
  "averageAskingPrice": <number: average of OTM comps GBP>,
  "averageRent": <number: average monthly rent GBP>,
  "pricePerSqftArea": <number: average price per sq ft for the area>
}

Generate 4-6 sold comparables, 3-5 on-market comparables, and 3-5 rental comparables. Make addresses believable for the area (nearby street names, correct postcode area). Make prices realistic for the specific location.

Return ONLY valid JSON. No markdown, no code blocks.`;

  try {
    const aiResponse = await openai.chat.completions.create({
      model: "gpt-5.1",
      max_completion_tokens: 6000,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });

    const rawContent = aiResponse.choices[0]?.message?.content ?? "{}";
    const cleaned = rawContent.replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: "Failed to parse comparables data" });
      return;
    }

    res.json(parsed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: `Comparables search failed: ${msg}` });
  }
});

export default router;
