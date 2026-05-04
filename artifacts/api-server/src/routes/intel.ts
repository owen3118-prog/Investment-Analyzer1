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
      headers: { Accept: "application/json", Authorization: `Basic ${credentials}` },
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

  const extractedPostcode = postcode ?? (address.match(/[A-Z]{1,2}[0-9][0-9A-Z]?\s*[0-9][A-Z]{2}/i)?.[0] ?? null);

  const epcPromise = extractedPostcode
    ? fetchEpcWithApiKey(extractedPostcode, process.env.EPC_API_KEY).then(d => d ?? fetchEpcData(extractedPostcode))
    : Promise.resolve(null);

  const priceContext = purchasePrice ? `Purchase price: £${purchasePrice.toLocaleString("en-GB")}. ` : "";
  const rentContext = rentalIncome ? `Monthly rent: £${rentalIncome.toLocaleString("en-GB")}. ` : "";
  const bedsContext = bedrooms ? `${bedrooms} bedrooms. ` : "";
  const typeContext = propertyType ? `Property type: ${propertyType}. ` : "";

  const systemPrompt = `You are a senior UK property investment analyst, town planner, and market researcher. You provide comprehensive, data-driven intelligence reports for property investors covering: local area character, market history, capital appreciation, tenant demand, demographics, crime statistics, planning constraints, local development projects, and investment outlook. Always be specific to the exact UK location, realistic, and actionable. Use your knowledge of UK ONS data, Land Registry, Police UK crime stats, and local authority planning portals.`;

  const userPrompt = `Provide a comprehensive property investment intelligence report for:

Address: ${address}
${priceContext}${rentContext}${bedsContext}${typeContext}

Return ONLY a valid JSON object with EXACTLY these keys:

{
  "areaOverview": "<2-3 paragraphs: street and neighbourhood character, housing stock quality, socioeconomic profile, what the area is known for. Be specific to this postcode/ward.>",

  "capitalAppreciation": "<2-3 paragraphs: historic house price growth for this specific area using Land Registry context, key appreciation drivers (transport, employment, regeneration), price per sq ft benchmarks, realistic 5-year and 10-year outlook with percentage estimates.>",

  "tenantDemand": "<2-3 paragraphs: who rents here (young professionals, families, students, LHA/DSS), typical void periods (aim for specific figures like '2-3 weeks' not vague), average occupancy rates as a percentage, seasonal demand patterns, HMO demand if relevant, competition from new build rental stock.>",

  "localAmenities": "<2 paragraphs: transport links (stations, motorways, journey times to major centres), schools (name key primaries/secondaries with Ofsted rating context), retail, leisure, green spaces, hospitals. Mention upcoming infrastructure projects.>",

  "planningAndDevelopment": "<2 paragraphs: local council's approach to development and planning policy, major nearby development schemes or regeneration areas, Article 4 directions and their impact on HMOs, permitted development rights context, flood risk zone if applicable.>",

  "planningConstraints": "<2 paragraphs: specific planning constraints for this area — conservation areas, listed building status probability, Article 4 HMO restrictions, permitted development rights (can you convert loft/garage/add extension without full planning?), building regulations compliance notes for investors, EPC minimum standards and upcoming 2025/2028 changes that affect this area, any known enforcement activity.>",

  "demographics": "<2 paragraphs: demographic profile using ONS census data context — age profile (median age, % under 35, % families), owner-occupier vs rental split, employment sectors dominant in the area, average household income estimate, educational attainment, population growth trend, ethnic diversity index. Explain what this means for rental demand and property values.>",

  "crimeAnalysis": "<2 paragraphs: crime levels for this area using Police UK data context — overall crime rate vs national and regional average (use phrases like 'above/below average'), dominant crime types (ASB, vehicle crime, burglary, violent crime), any recent trends (improving/worsening), impact on property values, void rates, and insurance premiums. Note any known hotspot streets or estates if relevant.>",

  "marketHistory": "<2-3 paragraphs: postcode-level market history — what prices were 5, 10, 20 years ago and the CAGR, how the area has responded to economic cycles (2008 crash, COVID, 2022 rate rises), how quickly properties sell (average time on market), price reduction frequency, current buyer/seller balance (buyer's or seller's market), and forward-looking indicators for the next 2-3 years.>",

  "localProjects": "<2-3 paragraphs: specific local regeneration, infrastructure, or development projects that could materially affect property values and capital appreciation — name actual or plausible schemes (HS2, new train stations, housing estate regeneration, enterprise zones, university expansion, retail development, road improvements). Distinguish between confirmed projects and planning applications. Assess each project's likely impact (positive/negative/neutral) and timeline.>",

  "investmentVerdict": "<1-2 paragraphs: overall verdict on this area as an investment location. Start with: 'Verdict: [Excellent/Strong/Good/Moderate/Weak]'. Explain the rating with specific reasons.>",

  "riskFactors": ["<3-6 specific risk factors as strings — be specific, not generic>"],

  "positiveFactors": ["<3-6 specific positive factors as strings — be specific, not generic>"]
}

Return ONLY valid JSON. No markdown, no code blocks, no explanation outside the JSON.`;

  try {
    const [epcData, aiResponse] = await Promise.all([
      epcPromise,
      openai.chat.completions.create({
        model: "gpt-5.1",
        max_completion_tokens: 10000,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    ]);

    const rawContent = aiResponse.choices[0]?.message?.content ?? "{}";
    const cleaned = rawContent.replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "").trim();

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(cleaned) as Record<string, unknown>;
    } catch {
      parsed = {
        areaOverview: rawContent,
        capitalAppreciation: "Analysis unavailable.",
        tenantDemand: "Analysis unavailable.",
        localAmenities: "Analysis unavailable.",
        planningAndDevelopment: "Analysis unavailable.",
        planningConstraints: "Analysis unavailable.",
        demographics: "Analysis unavailable.",
        crimeAnalysis: "Analysis unavailable.",
        marketHistory: "Analysis unavailable.",
        localProjects: "Analysis unavailable.",
        investmentVerdict: "Analysis unavailable.",
        riskFactors: [],
        positiveFactors: [],
      };
    }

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
      planningConstraints: parsed.planningConstraints ?? "",
      demographics: parsed.demographics ?? "",
      crimeAnalysis: parsed.crimeAnalysis ?? "",
      marketHistory: parsed.marketHistory ?? "",
      localProjects: parsed.localProjects ?? "",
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
