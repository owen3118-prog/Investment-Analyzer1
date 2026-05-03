import { Router, type IRouter } from "express";
import { AnalysePropertyBody, AnalysePropertyResponse } from "@workspace/api-zod";

const router: IRouter = Router();

function monthlyRepayment(principal: number, annualRatePercent: number, termYears = 25): number {
  if (principal <= 0) return 0;
  const monthlyRate = annualRatePercent / 100 / 12;
  const termMonths = termYears * 12;
  if (monthlyRate === 0) return principal / termMonths;
  return (principal * monthlyRate * Math.pow(1 + monthlyRate, termMonths)) /
    (Math.pow(1 + monthlyRate, termMonths) - 1);
}

router.post("/analyse", (req, res) => {
  const parsed = AnalysePropertyBody.safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.issues });
    return;
  }

  const {
    purchasePrice,
    rentalIncome,
    renovationCost = 0,
    mortgageRate = 5.5,
    depositPercent = 25,
    gdv,
    refinanceLtv = 75,
    buyingCosts = 0,
  } = parsed.data;

  // ── Core yield metrics ────────────────────────────────────────────────────
  const annualRent = rentalIncome * 12;
  const grossYield = (annualRent / purchasePrice) * 100;

  // ── Initial purchase mortgage ─────────────────────────────────────────────
  const depositAmount = (depositPercent / 100) * purchasePrice;
  const initialLoan = purchasePrice - depositAmount;
  const initialMortgage = monthlyRepayment(initialLoan, mortgageRate);
  const monthlyExpenses = initialMortgage + rentalIncome * 0.15; // 15% for voids/maintenance
  const monthlyCashflow = rentalIncome - monthlyExpenses;
  const totalInvested = depositAmount + renovationCost + buyingCosts;
  const roi = totalInvested > 0 ? ((monthlyCashflow * 12) / totalInvested) * 100 : 0;

  // ── Strategy ─────────────────────────────────────────────────────────────
  let strategy = "Buy-to-Let";
  if (gdv && renovationCost > 5000 && grossYield > 6) strategy = "BRRR";
  else if (grossYield > 9) strategy = "HMO";
  else if (grossYield > 6) strategy = "Buy-to-Let";
  else strategy = "Capital Growth";

  // ── Score ────────────────────────────────────────────────────────────────
  let score = 0;
  score += Math.min(grossYield * 5, 35);
  score += Math.min(Math.max(roi * 2, 0), 25);
  score += monthlyCashflow > 0 ? 20 : 0;
  score += grossYield > 7 ? 10 : grossYield > 5 ? 5 : 0;
  score += renovationCost < purchasePrice * 0.1 ? 10 : 5;
  score = Math.min(Math.round(score), 100);

  // ── BRRR metrics ─────────────────────────────────────────────────────────
  let brrrMetrics = undefined;

  if (gdv) {
    const refinanceAmount = (refinanceLtv / 100) * gdv;
    const equityCreated = gdv - purchasePrice - renovationCost;
    const totalMoneyIn = purchasePrice + renovationCost + buyingCosts;
    const moneyLeftIn = totalMoneyIn - refinanceAmount;
    const moneyPulledOut = Math.max(0, -moneyLeftIn);

    const newMortgagePayment = monthlyRepayment(refinanceAmount, mortgageRate);
    const expensesAfterRefinance = newMortgagePayment + rentalIncome * 0.15;
    const cashflowAfterRefinance = rentalIncome - expensesAfterRefinance;

    const effectiveMoneyIn = Math.max(moneyLeftIn, 0);
    const roiOnMoneyLeftIn = effectiveMoneyIn > 0
      ? (cashflowAfterRefinance * 12) / effectiveMoneyIn * 100
      : null;

    // Boost score for strong BRRR
    if (moneyPulledOut > 0) score = Math.min(score + 15, 100);
    else if (moneyLeftIn < totalMoneyIn * 0.2) score = Math.min(score + 8, 100);

    let dealVerdict = "Poor";
    if (moneyPulledOut > 0 && cashflowAfterRefinance > 0) dealVerdict = "Excellent";
    else if (moneyLeftIn < totalMoneyIn * 0.25 && cashflowAfterRefinance > 0) dealVerdict = "Good";
    else if (cashflowAfterRefinance > 0) dealVerdict = "Marginal";

    brrrMetrics = {
      gdv,
      equityCreated: parseFloat(equityCreated.toFixed(2)),
      refinanceAmount: parseFloat(refinanceAmount.toFixed(2)),
      refinanceLtv,
      totalMoneyIn: parseFloat(totalMoneyIn.toFixed(2)),
      moneyLeftIn: parseFloat(moneyLeftIn.toFixed(2)),
      moneyPulledOut: parseFloat(moneyPulledOut.toFixed(2)),
      newMortgagePayment: parseFloat(newMortgagePayment.toFixed(2)),
      cashflowAfterRefinance: parseFloat(cashflowAfterRefinance.toFixed(2)),
      roiOnMoneyLeftIn: roiOnMoneyLeftIn !== null ? parseFloat(roiOnMoneyLeftIn.toFixed(2)) : null,
      dealVerdict,
    };

    // Override strategy if GDV provided
    strategy = "BRRR";
  }

  // ── AI summary ───────────────────────────────────────────────────────────
  let ai: string;

  if (brrrMetrics) {
    const { moneyPulledOut, moneyLeftIn, cashflowAfterRefinance, equityCreated, dealVerdict } = brrrMetrics;
    if (moneyPulledOut > 0) {
      ai = `${dealVerdict} BRRR deal. You would pull out £${moneyPulledOut.toLocaleString("en-GB", { maximumFractionDigits: 0 })} on refinance while generating £${Math.round(cashflowAfterRefinance)}/mo cashflow — recycling your capital fully and then some. Equity created: £${equityCreated.toLocaleString("en-GB", { maximumFractionDigits: 0 })}.`;
    } else if (moneyLeftIn < brrrMetrics.totalMoneyIn * 0.25) {
      ai = `${dealVerdict} BRRR. You'd leave approximately £${moneyLeftIn.toLocaleString("en-GB", { maximumFractionDigits: 0 })} in the deal after refinancing at ${refinanceLtv}% LTV. Monthly cashflow post-refinance: £${Math.round(cashflowAfterRefinance)}. Equity created on refurb: £${equityCreated.toLocaleString("en-GB", { maximumFractionDigits: 0 })}.`;
    } else {
      ai = `${dealVerdict} BRRR. Capital recycling is limited — £${moneyLeftIn.toLocaleString("en-GB", { maximumFractionDigits: 0 })} remains tied up after refinance. Consider whether the ${grossYield.toFixed(1)}% gross yield and £${Math.round(cashflowAfterRefinance)}/mo post-refinance cashflow justify the locked-in capital.`;
    }
  } else {
    const aiSummaries: Record<string, string> = {
      "Buy-to-Let": `A solid buy-to-let with a ${grossYield.toFixed(1)}% gross yield and estimated monthly cashflow of £${Math.round(monthlyCashflow)}. ${score >= 70 ? "Strong fundamentals." : "Consider negotiating on purchase price to improve margins."}`,
      HMO: `Strong HMO candidate at ${grossYield.toFixed(1)}% gross yield. Room-by-room lettings could boost returns significantly. Ensure HMO licensing compliance before proceeding.`,
      "Capital Growth": `Yield is below typical rental thresholds at ${grossYield.toFixed(1)}%. This is a capital appreciation play — only suitable if you forecast strong local house price growth and can absorb neutral or negative cashflow.`,
    };
    ai = aiSummaries[strategy] ?? `Investment score: ${score}/100. Gross yield: ${grossYield.toFixed(1)}%.`;
  }

  const result = AnalysePropertyResponse.parse({
    score,
    yield: parseFloat(grossYield.toFixed(2)),
    strategy,
    ai,
    cashflow: parseFloat(monthlyCashflow.toFixed(2)),
    roi: parseFloat(roi.toFixed(2)),
    brrr: brrrMetrics ?? undefined,
  });

  res.json(result);
});

export default router;
