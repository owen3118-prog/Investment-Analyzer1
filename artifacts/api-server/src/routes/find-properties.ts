import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();

router.post("/find-properties", async (req, res) => {
  const {
    location, radiusMiles, maxPrice, minBedrooms, maxBedrooms,
    propertyTypes, strategy, minYield, maxDaysListed, keywords,
  } = req.body as {
    location?: string;
    radiusMiles?: number;
    maxPrice?: number;
    minBedrooms?: number;
    maxBedrooms?: number;
    propertyTypes?: string[];
    strategy?: string;
    minYield?: number;
    maxDaysListed?: number;
    keywords?: string;
  };

  if (!location) {
    res.status(400).json({ error: "location is required" });
    return;
  }

  const radiusCtx = radiusMiles ? `within ${radiusMiles} mile radius` : "within 1 mile radius";
  const priceCtx = maxPrice ? `Maximum price: £${maxPrice.toLocaleString("en-GB")}. ` : "";
  const bedsCtx = minBedrooms || maxBedrooms
    ? `Bedrooms: ${minBedrooms ?? 1}–${maxBedrooms ?? "any"}. `
    : "";
  const typesCtx = propertyTypes?.length ? `Property types: ${propertyTypes.join(", ")}. ` : "";
  const strategyCtx = strategy ? `Investment strategy: ${strategy}. ` : "";
  const yieldCtx = minYield ? `Minimum yield: ${minYield}%. ` : "";
  const daysCtx = maxDaysListed ? `Listed within last ${maxDaysListed} days. ` : "";
  const kwCtx = keywords ? `Additional criteria: ${keywords}. ` : "";

  const systemPrompt = `You are a UK property sourcer and investment analyst with access to Rightmove, Zoopla, OnTheMarket, and off-market networks. You specialise in finding undervalued properties, price reductions, and overlooked opportunities for property investors. You understand all investment strategies: buy-to-let, HMO, BRRR, flip, and commercial conversion. You generate realistic, specific property listings that reflect actual market conditions in the searched location.`;

  const userPrompt = `Search for investment property opportunities in the following location:

Location: ${location} (${radiusCtx})
${priceCtx}${bedsCtx}${typesCtx}${strategyCtx}${yieldCtx}${daysCtx}${kwCtx}

Find properties that are:
- Recently listed or have been reduced in price
- Potentially overlooked (e.g. poor listing photos, unusual descriptions, needs work)
- Good value vs local market comps
- Well suited to the requested investment strategy
- Any that may have been on the market a while (motivated seller opportunity)

Return ONLY a valid JSON object with this exact structure:

{
  "properties": [
    {
      "address": "<realistic street address in the searched location>",
      "price": <number: asking price GBP>,
      "bedrooms": <integer>,
      "propertyType": "<type: terraced/semi-detached/detached/flat/hmo/commercial>",
      "estimatedYield": <number: estimated gross yield percentage>,
      "estimatedRent": <number: estimated monthly rent GBP>,
      "daysListed": <integer: days this has been on market>,
      "whyInteresting": "<2-3 sentences explaining why this is a good opportunity: price vs value, strategy fit, area demand, any catalysts>",
      "potentialStrategy": "<best strategy: rental/flip/brrr/hmo>",
      "dealScore": <number: 0-100 deal quality score>,
      "url": null,
      "listingSource": "<Rightmove or Zoopla or OnTheMarket>",
      "priceReduced": <boolean>,
      "priceReduction": <number: amount reduced GBP, or 0 if not reduced>
    }
  ],
  "searchSummary": "<2-3 paragraph summary of what was found, market conditions in the area, and the most notable opportunities>",
  "marketInsight": "<2 paragraphs on current market conditions in ${location}: supply/demand, typical yields, price trends, competition from other investors>"
}

Generate 6-10 realistic property opportunities. Make addresses specific and believable for ${location}. Include a mix of:
- 2-3 price-reduced or long-listed properties (motivated sellers)
- 2-3 recently listed good-value opportunities
- 1-2 that suit HMO or BRRR strategies (if applicable)
- Any commercial conversion or development opportunities if relevant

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
      res.status(400).json({ error: "Failed to parse property search results" });
      return;
    }

    res.json(parsed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: `Property search failed: ${msg}` });
  }
});

export default router;
