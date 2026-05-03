import { Router, type IRouter } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();

interface EpcRecord {
  "floor-area"?: string;
  "current-energy-rating"?: string;
  "potential-energy-rating"?: string;
  "construction-age-band"?: string;
  "property-type"?: string;
  address?: string;
  "address1"?: string;
  "address2"?: string;
  "address3"?: string;
  "posttown"?: string;
}

async function fetchEpcData(postcode: string): Promise<EpcRecord | null> {
  try {
    const cleanPostcode = postcode.replace(/\s+/g, "").toUpperCase();
    const url = `https://epc.opendatacommunities.org/api/v1/domestic/search?postcode=${encodeURIComponent(cleanPostcode)}&size=1`;

    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${Buffer.from("").toString("base64")}`,
      },
    });

    if (!response.ok) return null;

    const data = await response.json() as { rows?: EpcRecord[] };
    if (!data.rows || data.rows.length === 0) return null;
    return data.rows[0] ?? null;
  } catch {
    return null;
  }
}

async function fetchEpcWithApiKey(postcode: string, apiKey?: string): Promise<EpcRecord | null> {
  if (!apiKey) return null;
  try {
    const cleanPostcode = postcode.replace(/\s+/g, "").toUpperCase();
    const url = `https://epc.opendatacommunities.org/api/v1/domestic/search?postcode=${encodeURIComponent(cleanPostcode)}&size=1`;
    const credentials = Buffer.from(`${process.env.EPC_EMAIL ?? ""}:${apiKey}`).toString("base64");

    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${credentials}`,
      },
    });

    if (!response.ok) return null;
    const data = await response.json() as { rows?: EpcRecord[] };
    if (!data.rows || data.rows.length === 0) return null;
    return data.rows[0] ?? null;
  } catch {
    return null;
  }
}

router.post("/intel", async (req, res) => {
  const { address, postcode, purchasePrice, rentalIncome, propertyType, bedrooms } = req.body as {
    address?: string;
    postcode?: string;
    purchasePrice?: number;
    rentalIncome?: number;
    propertyType?: string;
    bedrooms?: number;
  };

  if (!address) {
    res.status(400).json({ error: "address is required" });
    return;
  }

  // Extract postcode from address if not provided
  const extractedPostcode = postcode ?? (address.match(/[A-Z]{1,2}[0-9][0-9A-Z]?\s*[0-9][A-Z]{2}/i)?.[0] ?? null);

  // Fetch EPC data in parallel with AI generation
  const epcPromise = extractedPostcode
    ? fetchEpcWithApiKey(extractedPostcode, process.env.EPC_API_KEY).then(d => d ?? fetchEpcData(extractedPostcode))
    : Promise.resolve(null);

  // Context string for AI
  const priceContext = purchasePrice ? `Purchase price: £${purchasePrice.toLocaleString("en-GB")}. ` : "";
  const rentContext = rentalIncome ? `Monthly rent: £${rentalIncome.toLocaleString("en-GB")}. ` : "";
  const bedsContext = bedrooms ? `${bedrooms} bedrooms. ` : "";
  const typeContext = propertyType ? `Property type: ${propertyType}. ` : "";

  const systemPrompt = `You are a UK property investment analyst with deep expertise in local area research, capital appreciation trends, tenant demand analysis, and planning policy. You provide data-driven, realistic assessments for property investors in the UK. Always be specific, actionable, and honest — include both risks and opportunities. Format your responses as concise paragraphs, not bullet points, unless specifically asked for lists.`;

  const userPrompt = `Provide a comprehensive property investment intelligence report for the following property:

Address: ${address}
${priceContext}${rentContext}${bedsContext}${typeContext}

Please analyse this in detail and return a JSON object with exactly these keys:

{
  "areaOverview": "2-3 paragraph overview of the street, neighbourhood character, housing stock quality, socioeconomic profile, and what the area is known for. Be specific about the postcode/area.",
  "capitalAppreciation": "2-3 paragraphs covering historic house price growth for this area, drivers of future appreciation (regeneration, transport links, employment hubs), price per sq ft benchmarks for the area, and realistic 5-year appreciation outlook.",
  "tenantDemand": "2-3 paragraphs covering the local tenant market: who rents here (young professionals, families, students, DSS/LHA tenants), typical void periods for this area, average occupancy rates (aim for 90-98% range if demand is strong), competition from other landlords, and any seasonality in demand.",
  "localAmenities": "2 paragraphs covering transport links (stations, motorways, bus routes), schools (primary and secondary with Ofsted context), shops and retail, green spaces, hospitals, and any upcoming infrastructure projects.",
  "planningAndDevelopment": "2 paragraphs covering local authority planning approach (is this council pro-development or restrictive?), any major nearby development schemes or regeneration areas, flood risk context, Article 4 directions affecting HMOs, and permitted development rights.",
  "investmentVerdict": "1-2 paragraphs with an overall verdict on this area as an investment location. Rate it as: Excellent, Strong, Good, Moderate, or Weak and explain why.",
  "riskFactors": ["array of 3-5 specific risk factors as strings"],
  "positiveFactors": ["array of 3-5 specific positive factors as strings"]
}

Return ONLY valid JSON. No markdown, no code blocks, no explanation outside the JSON.`;

  try {
    const [epcData, aiResponse] = await Promise.all([
      epcPromise,
      openai.chat.completions.create({
        model: "gpt-5.1",
        max_completion_tokens: 8192,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    ]);

    const rawContent = aiResponse.choices[0]?.message?.content ?? "{}";

    let parsed: Record<string, unknown>;
    try {
      // Strip markdown code fences if present
      const cleaned = rawContent.replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();
      parsed = JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      parsed = {
        areaOverview: rawContent,
        capitalAppreciation: "Analysis unavailable.",
        tenantDemand: "Analysis unavailable.",
        localAmenities: "Analysis unavailable.",
        planningAndDevelopment: "Analysis unavailable.",
        investmentVerdict: "Analysis unavailable.",
        riskFactors: [],
        positiveFactors: [],
      };
    }

    // Build EPC section
    let epcSection = undefined;
    if (epcData) {
      const addressParts = [epcData["address1"], epcData["address2"], epcData["address3"], epcData["posttown"]]
        .filter(Boolean)
        .join(", ");

      epcSection = {
        floorArea: epcData["floor-area"] ? parseFloat(epcData["floor-area"]) : undefined,
        epcRating: epcData["current-energy-rating"],
        potentialRating: epcData["potential-energy-rating"],
        constructionAge: epcData["construction-age-band"],
        propertyType: epcData["property-type"],
        address: addressParts || epcData.address,
      };
    }

    res.json({
      areaOverview: parsed.areaOverview ?? "",
      capitalAppreciation: parsed.capitalAppreciation ?? "",
      tenantDemand: parsed.tenantDemand ?? "",
      localAmenities: parsed.localAmenities ?? "",
      planningAndDevelopment: parsed.planningAndDevelopment ?? "",
      investmentVerdict: parsed.investmentVerdict ?? "",
      riskFactors: Array.isArray(parsed.riskFactors) ? parsed.riskFactors : [],
      positiveFactors: Array.isArray(parsed.positiveFactors) ? parsed.positiveFactors : [],
      epc: epcSection,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(400).json({ error: `Intelligence report failed: ${msg}` });
  }
});

export default router;
