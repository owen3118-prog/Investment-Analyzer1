import { Router, type IRouter } from "express";
import { AnalysePropertyBody, AnalysePropertyResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/analyse", (req, res) => {
  const parsed = AnalysePropertyBody.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const { purchasePrice, rentalIncome, renovationCost = 0, mortgageRate = 5.5, depositPercent = 25 } = parsed.data;

  const annualRent = rentalIncome * 12;
  const grossYield = (annualRent / purchasePrice) * 100;

  const depositAmount = (depositPercent / 100) * purchasePrice;
  const loanAmount = purchasePrice - depositAmount;
  const monthlyRate = mortgageRate / 100 / 12;
  const termMonths = 25 * 12;
  const monthlyMortgage =
    loanAmount > 0
      ? (loanAmount * monthlyRate * Math.pow(1 + monthlyRate, termMonths)) /
        (Math.pow(1 + monthlyRate, termMonths) - 1)
      : 0;

  const monthlyExpenses = monthlyMortgage + rentalIncome * 0.15;
  const monthlyCashflow = rentalIncome - monthlyExpenses;
  const totalInvested = depositAmount + renovationCost;
  const roi = totalInvested > 0 ? ((monthlyCashflow * 12) / totalInvested) * 100 : 0;

  let strategy = "Buy-to-Let";
  if (renovationCost > 10000 && grossYield > 7) strategy = "BRRR";
  else if (grossYield > 9) strategy = "HMO";
  else if (grossYield > 6) strategy = "Buy-to-Let";
  else strategy = "Capital Growth";

  let score = 0;
  score += Math.min(grossYield * 5, 35);
  score += Math.min(Math.max(roi * 2, 0), 25);
  score += monthlyCashflow > 0 ? 20 : 0;
  score += grossYield > 7 ? 10 : grossYield > 5 ? 5 : 0;
  score += renovationCost < purchasePrice * 0.1 ? 10 : 5;
  score = Math.min(Math.round(score), 100);

  const aiSummaries: Record<string, string> = {
    BRRR: `This property shows strong BRRR potential with a ${grossYield.toFixed(1)}% gross yield. The renovation investment of £${renovationCost.toLocaleString()} positions it well for refinancing. Monthly cashflow of £${Math.round(monthlyCashflow)} supports the strategy if the refurbishment is managed tightly.`,
    HMO: `An attractive HMO candidate with an exceptional ${grossYield.toFixed(1)}% gross yield. The rental income suggests room-by-room lettings could significantly boost returns. Ensure compliance with local HMO licensing requirements before proceeding.`,
    "Buy-to-Let": `A solid buy-to-let investment with a ${grossYield.toFixed(1)}% gross yield and estimated monthly cashflow of £${Math.round(monthlyCashflow)}. ${score >= 70 ? "Strong fundamentals across yield, cashflow, and ROI." : "Consider negotiating on purchase price to improve margins."}`,
    "Capital Growth": `Yield is below typical rental thresholds at ${grossYield.toFixed(1)}%, suggesting this is more of a capital appreciation play. Only suitable if you anticipate strong local house price growth and can absorb neutral or negative cashflow.`,
  };

  const result = AnalysePropertyResponse.parse({
    score,
    yield: parseFloat(grossYield.toFixed(2)),
    strategy,
    ai: aiSummaries[strategy] ?? `Investment score: ${score}/100 with a gross yield of ${grossYield.toFixed(1)}%.`,
    cashflow: parseFloat(monthlyCashflow.toFixed(2)),
    roi: parseFloat(roi.toFixed(2)),
  });

  res.json(result);
});

export default router;
