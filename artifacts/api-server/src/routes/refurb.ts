import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();

router.post("/refurb", async (req, res) => {
  const { address, propertyType, bedrooms, floorAreaSqm, scope, rooms } = req.body as {
    address?: string;
    propertyType?: string;
    bedrooms?: number;
    floorAreaSqm?: number;
    scope?: string;
    rooms?: Array<{ name: string; trades: Array<{ trade: string; quantity: number; unit: string }> }>;
  };

  if (!address) {
    res.status(400).json({ error: "address is required" });
    return;
  }

  const postcode = address.match(/[A-Z]{1,2}[0-9][0-9A-Z]?\s*[0-9][A-Z]{2}/i)?.[0] ?? address;
  const bedsCtx = bedrooms ? `${bedrooms}-bedroom ` : "";
  const typeCtx = propertyType ? `${propertyType} ` : "";
  const areaCtx = floorAreaSqm ? `Floor area: ${floorAreaSqm} m². ` : "";
  const scopeCtx = scope ? `Refurb scope: ${scope}. ` : "";

  const roomsCtx = rooms && rooms.length > 0
    ? `\n\nRooms and works specified:\n${rooms.map(r => `- ${r.name}: ${r.trades.map(t => `${t.quantity} ${t.unit} ${t.trade}`).join(", ")}`).join("\n")}`
    : "";

  const systemPrompt = `You are an expert UK quantity surveyor and project manager specialising in residential property refurbishment. You provide accurate, localised trade cost estimates based on current market rates. You know that trade costs vary significantly by region — London and South East are typically 25-40% above national average, while North East, Wales and Northern Ireland are 10-20% below. You always account for materials, labour, waste disposal, VAT where applicable, and contractor profit margin.`;

  const userPrompt = `Provide a detailed refurbishment cost estimate for the following property:

Location: ${address} (postcode: ${postcode})
Property: ${bedsCtx}${typeCtx}
${areaCtx}${scopeCtx}${roomsCtx}

Please generate a realistic, localised refurb cost breakdown. Return ONLY a valid JSON object with this exact structure:

{
  "totalCost": <number: total labour + materials GBP>,
  "contingency": <number: recommended 10-15% contingency GBP>,
  "totalWithContingency": <number: total + contingency GBP>,
  "durationWeeks": <number: estimated weeks to complete>,
  "labourCost": <number: total labour only GBP>,
  "materialsCost": <number: total materials only GBP>,
  "areaCostContext": "<string: 2-3 sentences on local trade rates vs national average, what drives costs in this area>",
  "tradeRates": [
    {
      "trade": "<trade name>",
      "ratePerUnit": <number: GBP per unit>,
      "unit": "<unit e.g. per day, per m2, per point, per room, per metre>",
      "localMultiplier": <number: e.g. 1.2 means 20% above national average>,
      "notes": "<string: brief note on what affects this rate locally>"
    }
  ],
  "roomBreakdown": [
    {
      "room": "<room name>",
      "labourCost": <number>,
      "materialsCost": <number>,
      "totalCost": <number>,
      "items": [
        {
          "description": "<item description>",
          "quantity": <number>,
          "unit": "<unit>",
          "unitCost": <number>,
          "totalCost": <number>
        }
      ]
    }
  ],
  "tips": ["<array of 4-6 cost-saving tips, compliance reminders, and local planning notes>"]
}

Include tradeRates for at least: Plasterer, Electrician, Plumber, Kitchen Fitter, Bathroom Fitter, Decorator, Flooring Installer, Tiler, Roofer, Builder/Labourer.

If no rooms are specified, generate a typical full-property refurb breakdown based on the property type and size. Include realistic room-by-room costs.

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
      res.status(400).json({ error: "Failed to parse refurb cost estimate" });
      return;
    }

    res.json(parsed);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: `Refurb estimate failed: ${msg}` });
  }
});

export default router;
