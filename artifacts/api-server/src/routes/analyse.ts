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

function monthlyInterestOnly(principal: number, annualRatePercent: number): number {
  if (principal <= 0) return 0;
  return (principal * (annualRatePercent / 100)) / 12;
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
    mortgageType = "repayment",
    mortgageTerm = 25,
    exitStrategy = "rental",
    gdv,
    refinanceLtv = 75,
    buyingCosts = 0,
    sellingCosts = 0,
    bridgingRate = 0.75,
    bridgingTermMonths = 6,
  } = parsed.data;

  // ── Core yield metrics ────────────────────────────────────────────────────
  const annualRent = rentalIncome * 12;
  const grossYield = (annualRent / purchasePrice) * 100;

  // ── Initial purchase mortgage ─────────────────────────────────────────────
  const depositAmount = (depositPercent / 100) * purchasePrice;
  const initialLoan = purchasePrice - depositAmount;

  const monthlyMortgage = mortgageType === "interest-only"
    ? monthlyInterestOnly(initialLoan, mortgageRate)
    : monthlyRepayment(initialLoan, mortgageRate, mortgageTerm);

  const voidMaintenanceBuffer = rentalIncome * 0.15;
  const monthlyExpenses = monthlyMortgage + voidMaintenanceBuffer;
  const monthlyCashflow = rentalIncome - monthlyExpenses;
  const totalInvested = depositAmount + renovationCost + buyingCosts;
  const roi = totalInvested > 0 ? ((monthlyCashflow * 12) / totalInvested) * 100 : 0;

  // ── Flip metrics ─────────────────────────────────────────────────────────
  let flipMetrics = undefined;

  const isFlip = exitStrategy === "flip" && gdv;
  if (isFlip && gdv) {
    const bridgingLoan = purchasePrice + renovationCost;
    const bridgingCost = (bridgingRate / 100) * bridgingLoan * bridgingTermMonths;
    const totalCosts = purchasePrice + renovationCost + buyingCosts + sellingCosts + bridgingCost;
    const grossProfit = gdv - (purchasePrice + renovationCost + buyingCosts + sellingCosts);
    const netProfit = gdv - totalCosts;
    const flipRoi = totalInvested > 0 ? (netProfit / totalInvested) * 100 : 0;

    let dealVerdict = "Poor";
    if (netProfit > 0 && flipRoi >= 20) dealVerdict = "Excellent";
    else if (netProfit > 0 && flipRoi >= 10) dealVerdict = "Good";
    else if (netProfit > 0) dealVerdict = "Marginal";

    flipMetrics = {
      gdv,
      totalCosts: parseFloat(totalCosts.toFixed(2)),
      grossProfit: parseFloat(grossProfit.toFixed(2)),
      netProfit: parseFloat(netProfit.toFixed(2)),
      roi: parseFloat(flipRoi.toFixed(2)),
      bridgingCost: parseFloat(bridgingCost.toFixed(2)),
      sellingCosts: parseFloat(sellingCosts.toFixed(2)),
      dealVerdict,
    };
  }

  // ── Strategy label ───────────────────────────────────────────────────────
  let strategy: string;
  if (isFlip) {
    strategy = "Flip";
  } else if (exitStrategy === "residential") {
    strategy = "Residential";
  } else if (exitStrategy === "brrr" || (gdv && renovationCost > 5000 && grossYield > 6)) {
    strategy = "BRRR";
  } else if (exitStrategy === "hmo" || grossYield > 9) {
    strategy = "HMO";
  } else if (grossYield > 6) {
    strategy = "Buy-to-Let";
  } else {
    strategy = "Capital Growth";
  }

  // ── Score ────────────────────────────────────────────────────────────────
  let score = 0;
  if (isFlip && flipMetrics) {
    score += Math.min(flipMetrics.roi * 2, 40);
    score += flipMetrics.netProfit > 0 ? 30 : 0;
    score += flipMetrics.netProfit > 20000 ? 20 : flipMetrics.netProfit > 10000 ? 10 : 0;
    score += renovationCost < purchasePrice * 0.15 ? 10 : 5;
  } else {
    score += Math.min(grossYield * 5, 35);
    score += Math.min(Math.max(roi * 2, 0), 25);
    score += monthlyCashflow > 0 ? 20 : 0;
    score += grossYield > 7 ? 10 : grossYield > 5 ? 5 : 0;
    score += renovationCost < purchasePrice * 0.1 ? 10 : 5;
  }
  score = Math.min(Math.round(score), 100);

  // ── BRRR metrics ─────────────────────────────────────────────────────────
  let brrrMetrics = undefined;

  const isBrrr = !isFlip && gdv && (exitStrategy === "brrr" || (renovationCost > 5000 && grossYield > 6));
  if (isBrrr && gdv) {
    const refinanceAmount = (refinanceLtv / 100) * gdv;
    const equityCreated = gdv - purchasePrice - renovationCost;
    const totalMoneyIn = purchasePrice + renovationCost + buyingCosts;
    const moneyLeftIn = totalMoneyIn - refinanceAmount;
    const moneyPulledOut = Math.max(0, -moneyLeftIn);

    const newMortgagePayment = mortgageType === "interest-only"
      ? monthlyInterestOnly(refinanceAmount, mortgageRate)
      : monthlyRepayment(refinanceAmount, mortgageRate, mortgageTerm);

    const expensesAfterRefinance = newMortgagePayment + rentalIncome * 0.15;
    const cashflowAfterRefinance = rentalIncome - expensesAfterRefinance;

    const effectiveMoneyIn = Math.max(moneyLeftIn, 0);
    const roiOnMoneyLeftIn = effectiveMoneyIn > 0
      ? (cashflowAfterRefinance * 12) / effectiveMoneyIn * 100
      : null;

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

    strategy = "BRRR";
  }

  // ── AI summary ───────────────────────────────────────────────────────────
  const mortgageLabel = mortgageType === "interest-only" ? "interest-only" : "repayment";

  let ai: string;

  if (isFlip && flipMetrics) {
    const { netProfit, roi: flipRoi, bridgingCost, dealVerdict } = flipMetrics;
    ai = `${dealVerdict} flip. Projected net profit of £${netProfit.toLocaleString("en-GB", { maximumFractionDigits: 0 })} (${flipRoi.toFixed(1)}% ROI) after all costs${bridgingCost > 0 ? `, including £${bridgingCost.toLocaleString("en-GB", { maximumFractionDigits: 0 })} in bridging finance` : ""}. ${dealVerdict === "Excellent" ? "Strong margin — ensure your refurb cost estimates are solid." : dealVerdict === "Good" ? "Decent margin. Monitor refurb costs closely to protect your profit." : dealVerdict === "Marginal" ? "Thin margin. Small overruns could wipe the profit — negotiate harder on purchase price." : "This deal needs significant price reduction or value uplift to stack up."}`;
  } else if (brrrMetrics) {
    const { moneyPulledOut, moneyLeftIn, cashflowAfterRefinance, equityCreated, dealVerdict } = brrrMetrics;
    if (moneyPulledOut > 0) {
      ai = `${dealVerdict} BRRR deal (${mortgageLabel} mortgage). You would pull out £${moneyPulledOut.toLocaleString("en-GB", { maximumFractionDigits: 0 })} on refinance while generating £${Math.round(cashflowAfterRefinance)}/mo cashflow — recycling your capital fully and then some. Equity created: £${equityCreated.toLocaleString("en-GB", { maximumFractionDigits: 0 })}.`;
    } else if (moneyLeftIn < brrrMetrics.totalMoneyIn * 0.25) {
      ai = `${dealVerdict} BRRR (${mortgageLabel}). You'd leave approximately £${moneyLeftIn.toLocaleString("en-GB", { maximumFractionDigits: 0 })} in the deal after refinancing at ${refinanceLtv}% LTV. Monthly cashflow post-refinance: £${Math.round(cashflowAfterRefinance)}. Equity created on refurb: £${equityCreated.toLocaleString("en-GB", { maximumFractionDigits: 0 })}.`;
    } else {
      ai = `${dealVerdict} BRRR (${mortgageLabel}). Capital recycling is limited — £${moneyLeftIn.toLocaleString("en-GB", { maximumFractionDigits: 0 })} remains tied up after refinance. Consider whether the ${grossYield.toFixed(1)}% gross yield and £${Math.round(cashflowAfterRefinance)}/mo post-refinance cashflow justify the locked-in capital.`;
    }
  } else if (exitStrategy === "residential") {
    ai = `Residential purchase with a ${mortgageLabel} mortgage at ${mortgageRate}% over ${mortgageTerm} years. Monthly mortgage payment: £${Math.round(monthlyMortgage)}. Total cash required: £${totalInvested.toLocaleString("en-GB", { maximumFractionDigits: 0 })} including deposit and buying costs.`;
  } else {
    const aiSummaries: Record<string, string> = {
      "Buy-to-Let": `A solid buy-to-let with a ${grossYield.toFixed(1)}% gross yield and estimated monthly cashflow of £${Math.round(monthlyCashflow)} (${mortgageLabel} mortgage). ${score >= 70 ? "Strong fundamentals." : "Consider negotiating on purchase price to improve margins."}`,
      HMO: `Strong HMO candidate at ${grossYield.toFixed(1)}% gross yield (${mortgageLabel} mortgage). Room-by-room lettings could boost returns significantly. Ensure HMO licensing compliance before proceeding.`,
      "Capital Growth": `Yield is below typical rental thresholds at ${grossYield.toFixed(1)}%. This is a capital appreciation play — only suitable if you forecast strong local house price growth and can absorb neutral or negative cashflow.`,
    };
    ai = aiSummaries[strategy] ?? `Investment score: ${score}/100. Gross yield: ${grossYield.toFixed(1)}%.`;
  }

  const result = AnalysePropertyResponse.parse({
    score,
    yield: parseFloat(grossYield.toFixed(2)),
    strategy,
    ai,
    cashflow: isFlip ? undefined : parseFloat(monthlyCashflow.toFixed(2)),
    roi: isFlip ? flipMetrics?.roi : parseFloat(roi.toFixed(2)),
    monthlyMortgage: parseFloat(monthlyMortgage.toFixed(2)),
    brrr: brrrMetrics ?? undefined,
    flip: flipMetrics ?? undefined,
  });

  res.json(result);
});

export default router;
