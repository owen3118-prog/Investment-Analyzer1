import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import {
  useAnalyseProperty, useScrapeProperty, useGetPropertyIntel, useGetComparables,
} from "@workspace/api-client-react";
import type { AnalyseRequest, IntelResponse, ComparablesResponse } from "@workspace/api-client-react";
import {
  Loader2, Building, MapPin, Calculator, PiggyBank, Target, RefreshCw,
  TrendingUp, ArrowDownToLine, Wallet, BarChart2, Link, X, Hammer, Home,
  Brain, Zap, AlertTriangle, CheckCircle, TreePine, Train, FileText,
  Thermometer, TrendingDown, Users, ShieldAlert, Clock, Layers, Star,
  SlidersHorizontal, CalendarDays, ChevronRight, DollarSign, Activity,
} from "lucide-react";
import AppHeader from "@/components/AppHeader";
import { formatGBP, formatPercent, getScoreColor } from "@/lib/format";

/* ── Form schema ──────────────────────────────────────────────────────────── */
const formSchema = z.object({
  address: z.string().min(5, "Address is required"),
  purchasePrice: z.coerce.number().min(1),
  rentalIncome: z.coerce.number().min(0).optional(),
  propertyType: z.string().optional(),
  bedrooms: z.coerce.number().min(0).optional(),
  renovationCost: z.coerce.number().min(0).optional(),
  mortgageRate: z.coerce.number().min(0).optional(),
  depositPercent: z.coerce.number().min(0).max(100).optional(),
  mortgageType: z.enum(["repayment", "interest-only"]).optional(),
  mortgageTerm: z.coerce.number().min(1).max(40).optional(),
  exitStrategy: z.enum(["rental", "flip", "brrr", "hmo", "residential"]).optional(),
  gdv: z.coerce.number().min(0).optional(),
  refinanceLtv: z.coerce.number().min(0).max(100).optional(),
  buyingCosts: z.coerce.number().min(0).optional(),
  sellingCosts: z.coerce.number().min(0).optional(),
  bridgingRate: z.coerce.number().min(0).optional(),
  bridgingTermMonths: z.coerce.number().min(1).optional(),
});
type FormValues = z.infer<typeof formSchema>;

/* ── Static maps ──────────────────────────────────────────────────────────── */
const VERDICT_STYLES: Record<string, string> = {
  Excellent: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  Good: "bg-secondary/10 text-secondary border-secondary/30",
  Marginal: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  Poor: "bg-red-500/10 text-red-600 border-red-500/30",
};

const EPC_COLOURS: Record<string, string> = {
  A: "bg-emerald-600 text-white", B: "bg-emerald-500 text-white",
  C: "bg-lime-500 text-white", D: "bg-yellow-500 text-white",
  E: "bg-orange-500 text-white", F: "bg-red-500 text-white", G: "bg-red-700 text-white",
};

const SCENARIO_COLOURS = {
  optimistic: "text-emerald-600",
  base: "text-secondary",
  pessimistic: "text-red-500",
};

const SCENARIOS = {
  optimistic: { appreciation: 0.06, voidRate: 0.02, rentGrowth: 0.03, label: "Optimistic" },
  base: { appreciation: 0.03, voidRate: 0.05, rentGrowth: 0.02, label: "Base Case" },
  pessimistic: { appreciation: 0.01, voidRate: 0.10, rentGrowth: 0.00, label: "Pessimistic" },
};

/* ── Long-term projection helper ─────────────────────────────────────────── */
function projectLongTerm(
  purchasePrice: number, deposit: number, monthlyRent: number, mortgageRate: number,
  mortgageTerm: number, mortgageType: "repayment" | "interest-only",
  renovationCost: number, buyingCosts: number, years: number,
  scenario: keyof typeof SCENARIOS,
) {
  const s = SCENARIOS[scenario];
  const loanAmount = purchasePrice - deposit;
  const monthlyRate = mortgageRate / 100 / 12;
  const totalMonths = mortgageTerm * 12;

  const monthlyMortgage = mortgageType === "interest-only"
    ? loanAmount * monthlyRate
    : monthlyRate > 0
      ? loanAmount * (monthlyRate * Math.pow(1 + monthlyRate, totalMonths)) / (Math.pow(1 + monthlyRate, totalMonths) - 1)
      : loanAmount / totalMonths;

  let cumulativeCashflow = 0;
  let outstanding = loanAmount;
  const yearData = [];

  for (let y = 1; y <= years; y++) {
    const rent = monthlyRent * Math.pow(1 + s.rentGrowth, y - 1);
    const effectiveRent = rent * 12 * (1 - s.voidRate);
    const annualMortgage = monthlyMortgage * 12;
    const mgmtFee = effectiveRent * 0.10;
    const maintenance = purchasePrice * 0.01;
    const netIncome = effectiveRent - annualMortgage - mgmtFee - maintenance;
    cumulativeCashflow += netIncome;

    // Reduce outstanding for repayment
    if (mortgageType === "repayment") {
      for (let m = 0; m < 12; m++) {
        const interest = outstanding * monthlyRate;
        const principal = monthlyMortgage - interest;
        outstanding = Math.max(0, outstanding - principal);
      }
    }

    const propertyValue = purchasePrice * Math.pow(1 + s.appreciation, y);
    const equity = propertyValue - outstanding;
    const totalCapitalDeployed = deposit + renovationCost + (buyingCosts ?? 0);
    const totalReturn = cumulativeCashflow + equity - totalCapitalDeployed;
    const totalROI = totalCapitalDeployed > 0 ? (totalReturn / totalCapitalDeployed) * 100 : 0;

    yearData.push({ year: y, propertyValue, equity, cumulativeCashflow, netIncome, outstanding, totalReturn, totalROI });
  }
  return yearData;
}

/* ── Page ─────────────────────────────────────────────────────────────────── */
export default function HomePage() {
  const { mutate, isPending, data: responseData } = useAnalyseProperty();
  const { mutate: scrape, isPending: isScraping } = useScrapeProperty();
  const { mutate: getIntel, isPending: isGettingIntel, data: intelData } = useGetPropertyIntel();
  const { mutate: getComps, isPending: isGettingComps, data: compsData } = useGetComparables();

  const [rightmoveUrl, setRightmoveUrl] = useState("");
  const [scrapeError, setScrapeError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"financials" | "intelligence" | "comparables">("financials");

  // Long-term analysis controls
  const [viewingYears, setViewingYears] = useState(10);
  const [activeScenario, setActiveScenario] = useState<keyof typeof SCENARIOS>("base");

  // Adjusted parameter sliders (decoupled from form after analysis)
  const [adjustedPrice, setAdjustedPrice] = useState<number | null>(null);
  const [adjustedRent, setAdjustedRent] = useState<number | null>(null);
  const [adjustedDeposit, setAdjustedDeposit] = useState<number | null>(null);
  const [adjustedRate, setAdjustedRate] = useState<number | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      address: "", purchasePrice: 0, rentalIncome: 0, propertyType: "terraced",
      bedrooms: 3, renovationCost: 0, mortgageRate: 5.5, depositPercent: 25,
      mortgageType: "repayment", mortgageTerm: 25, exitStrategy: "rental",
      gdv: 0, refinanceLtv: 75, buyingCosts: 0, sellingCosts: 0,
      bridgingRate: 0.75, bridgingTermMonths: 6,
    },
  });

  const exitStrategy = form.watch("exitStrategy");
  const isFlip = exitStrategy === "flip";
  const isBrrr = exitStrategy === "brrr";
  const isResidential = exitStrategy === "residential";
  const showRentalIncome = !isFlip && !isResidential;

  function handleScrape() {
    if (!rightmoveUrl.trim()) return;
    setScrapeError(null);
    scrape({ data: { url: rightmoveUrl.trim() } }, {
      onSuccess(data) {
        if (data.address) form.setValue("address", data.address);
        if (data.price) form.setValue("purchasePrice", data.price);
        if (data.bedrooms !== undefined && data.bedrooms !== null) form.setValue("bedrooms", data.bedrooms);
        if (data.propertyType) form.setValue("propertyType", data.propertyType);
        if (data.monthlyRent) form.setValue("rentalIncome", data.monthlyRent);
      },
      onError(err: unknown) { setScrapeError(err instanceof Error ? err.message : "Import failed"); },
    });
  }

  function onSubmit(values: FormValues) {
    setAdjustedPrice(values.purchasePrice);
    setAdjustedRent(values.rentalIncome ?? 0);
    setAdjustedDeposit(values.depositPercent ?? 25);
    setAdjustedRate(values.mortgageRate ?? 5.5);
    mutate({ data: values as AnalyseRequest });
    setActiveTab("financials");
  }

  function handleGetIntel() {
    const v = form.getValues();
    if (!v.address || v.address.length < 5) return;
    getIntel({ data: { address: v.address, purchasePrice: v.purchasePrice, rentalIncome: v.rentalIncome, propertyType: v.propertyType, bedrooms: v.bedrooms } });
    setActiveTab("intelligence");
  }

  function handleGetComps() {
    const v = form.getValues();
    if (!v.address || v.address.length < 5) return;
    getComps({ data: { address: v.address, propertyType: v.propertyType, bedrooms: v.bedrooms, purchasePrice: v.purchasePrice, rentalIncome: v.rentalIncome } });
    setActiveTab("comparables");
  }

  // Long-term projection (computed when financials are available)
  const projectionData = useMemo(() => {
    if (!responseData) return null;
    const pp = adjustedPrice ?? form.getValues("purchasePrice");
    const dep = (adjustedDeposit ?? form.getValues("depositPercent") ?? 25) / 100 * pp;
    const rent = adjustedRent ?? form.getValues("rentalIncome") ?? 0;
    const rate = adjustedRate ?? form.getValues("mortgageRate") ?? 5.5;
    const term = form.getValues("mortgageTerm") ?? 25;
    const mType = (form.getValues("mortgageType") ?? "repayment") as "repayment" | "interest-only";
    const reno = form.getValues("renovationCost") ?? 0;
    const buyCosts = form.getValues("buyingCosts") ?? 0;
    return projectLongTerm(pp, dep, rent, rate, term, mType, reno, buyCosts, 30, activeScenario);
  }, [responseData, adjustedPrice, adjustedRent, adjustedDeposit, adjustedRate, activeScenario, form]);

  const yearProjection = projectionData?.[viewingYears - 1];

  const brrr = responseData?.brrr;
  const flip = responseData?.flip;

  const hasData = !!(responseData || intelData || compsData);

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container mx-auto max-w-7xl px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

          {/* ── LEFT: Form ──────────────────────────────────────────────── */}
          <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-5">

            {/* URL import */}
            <Card className="border-border shadow-sm">
              <CardHeader className="bg-muted/30 border-b border-border pb-4">
                <CardTitle className="flex items-center gap-2 text-base"><Link className="h-4 w-4 text-secondary" />Import from Rightmove / Zoopla</CardTitle>
                <CardDescription>Paste a listing URL to auto-fill</CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-2">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input placeholder="https://www.rightmove.co.uk/properties/..." value={rightmoveUrl}
                      onChange={e => { setRightmoveUrl(e.target.value); setScrapeError(null); }}
                      className="pr-8 text-sm font-mono" />
                    {rightmoveUrl && (
                      <button type="button" onClick={() => { setRightmoveUrl(""); setScrapeError(null); }}
                        className="absolute right-2 top-2.5 text-muted-foreground hover:text-foreground">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <Button type="button" variant="outline" onClick={handleScrape} disabled={isScraping || !rightmoveUrl.trim()} className="shrink-0">
                    {isScraping ? <Loader2 className="h-4 w-4 animate-spin" /> : "Import"}
                  </Button>
                </div>
                {scrapeError && <p className="text-xs text-red-500">{scrapeError}</p>}
              </CardContent>
            </Card>

            {/* Deal Parameters */}
            <Card className="border-border shadow-sm">
              <CardHeader className="bg-muted/30 border-b border-border pb-4">
                <CardTitle className="flex items-center gap-2 text-lg"><Calculator className="h-5 w-5 text-secondary" />Deal Parameters</CardTitle>
              </CardHeader>
              <CardContent className="pt-5">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

                    {/* Exit Strategy */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2"><Target className="h-3.5 w-3.5" />Exit Strategy</h3>
                      <FormField control={form.control} name="exitStrategy" render={({ field }) => (
                        <FormItem>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent>
                              <SelectItem value="rental">Rental (Buy-to-Let)</SelectItem>
                              <SelectItem value="hmo">HMO (House in Multiple Occupation)</SelectItem>
                              <SelectItem value="brrr">BRRR (Buy, Refurb, Refinance, Rent)</SelectItem>
                              <SelectItem value="flip">Flip (Buy, Refurb, Sell)</SelectItem>
                              <SelectItem value="residential">Residential (Owner Occupied)</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormItem>
                      )} />
                    </div>

                    <Separator />

                    {/* Property Details */}
                    <div className="space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2"><MapPin className="h-3.5 w-3.5" />Property Details</h3>
                      <FormField control={form.control} name="address" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Address</FormLabel>
                          <FormControl><Input placeholder="123 High Street, M1 1AA" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <div className="grid grid-cols-2 gap-3">
                        <FormField control={form.control} name="propertyType" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Type</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                              <SelectContent>
                                <SelectItem value="terraced">Terraced</SelectItem>
                                <SelectItem value="semi-detached">Semi-Detached</SelectItem>
                                <SelectItem value="detached">Detached</SelectItem>
                                <SelectItem value="flat">Flat</SelectItem>
                                <SelectItem value="hmo">HMO</SelectItem>
                                <SelectItem value="bungalow">Bungalow</SelectItem>
                              </SelectContent>
                            </Select>
                          </FormItem>
                        )} />
                        <FormField control={form.control} name="bedrooms" render={({ field }) => (
                          <FormItem><FormLabel>Beds</FormLabel><FormControl><Input type="number" min={0} {...field} /></FormControl></FormItem>
                        )} />
                      </div>
                    </div>

                    <Separator />

                    {/* Key Parameters */}
                    <div className="space-y-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2"><PiggyBank className="h-3.5 w-3.5" />Key Parameters</h3>
                      <FormField control={form.control} name="purchasePrice" render={({ field }) => (
                        <FormItem>
                          <div className="flex justify-between items-center">
                            <FormLabel>Purchase Price</FormLabel>
                            <span className="text-sm font-mono font-bold text-foreground">{formatGBP(field.value || 0)}</span>
                          </div>
                          <FormControl>
                            <div className="relative">
                              <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                              <Input type="number" className="pl-8 font-mono" min={0} {...field} />
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <div className="grid grid-cols-2 gap-3">
                        {showRentalIncome && (
                          <FormField control={form.control} name="rentalIncome" render={({ field }) => (
                            <FormItem>
                              <FormLabel>Monthly Rent</FormLabel>
                              <FormControl>
                                <div className="relative"><span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                  <Input type="number" className="pl-8 font-mono" min={0} {...field} /></div>
                              </FormControl>
                            </FormItem>
                          )} />
                        )}
                        <FormField control={form.control} name="renovationCost" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Refurb Cost</FormLabel>
                            <FormControl>
                              <div className="relative"><span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                <Input type="number" className="pl-8 font-mono" min={0} {...field} /></div>
                            </FormControl>
                          </FormItem>
                        )} />
                      </div>
                      <FormField control={form.control} name="buyingCosts" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Buying Costs <span className="text-muted-foreground text-xs">(stamp duty, legal)</span></FormLabel>
                          <FormControl>
                            <div className="relative"><span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                              <Input type="number" className="pl-8 font-mono" min={0} {...field} /></div>
                          </FormControl>
                        </FormItem>
                      )} />
                      {(isFlip || isBrrr) && (
                        <FormField control={form.control} name="gdv" render={({ field }) => (
                          <FormItem>
                            <FormLabel>{isFlip ? "Sale Price (GDV)" : "Post-Refurb Value"}</FormLabel>
                            <FormControl>
                              <div className="relative"><span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                <Input type="number" className="pl-8 font-mono" min={0} {...field} /></div>
                            </FormControl>
                          </FormItem>
                        )} />
                      )}
                    </div>

                    {/* Flip costs */}
                    {isFlip && (
                      <>
                        <Separator />
                        <div className="space-y-3">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2"><Hammer className="h-3.5 w-3.5" />Flip Finance</h3>
                          <FormField control={form.control} name="sellingCosts" render={({ field }) => (
                            <FormItem>
                              <FormLabel>Selling Costs</FormLabel>
                              <FormControl>
                                <div className="relative"><span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                  <Input type="number" className="pl-8 font-mono" min={0} {...field} /></div>
                              </FormControl>
                            </FormItem>
                          )} />
                          <div className="grid grid-cols-2 gap-3">
                            <FormField control={form.control} name="bridgingRate" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Bridging Rate</FormLabel>
                                <FormControl>
                                  <div className="relative">
                                    <Input type="number" className="pr-12 font-mono" step={0.05} {...field} />
                                    <span className="absolute right-3 top-2.5 text-muted-foreground text-xs">%/mo</span>
                                  </div>
                                </FormControl>
                              </FormItem>
                            )} />
                            <FormField control={form.control} name="bridgingTermMonths" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Bridge Term</FormLabel>
                                <FormControl>
                                  <div className="relative">
                                    <Input type="number" className="pr-8 font-mono" min={1} {...field} />
                                    <span className="absolute right-3 top-2.5 text-muted-foreground text-xs">mo</span>
                                  </div>
                                </FormControl>
                              </FormItem>
                            )} />
                          </div>
                        </div>
                      </>
                    )}

                    {/* Financing */}
                    {!isFlip && (
                      <>
                        <Separator />
                        <div className="space-y-3">
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2"><Building className="h-3.5 w-3.5" />Financing</h3>
                          <div className="grid grid-cols-2 gap-3">
                            <FormField control={form.control} name="depositPercent" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Deposit %</FormLabel>
                                <FormControl>
                                  <div className="relative">
                                    <Input type="number" className="pr-8 font-mono" max={100} step={0.1} {...field} />
                                    <span className="absolute right-3 top-2.5 text-muted-foreground text-xs">%</span>
                                  </div>
                                </FormControl>
                              </FormItem>
                            )} />
                            <FormField control={form.control} name="mortgageRate" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Rate %</FormLabel>
                                <FormControl>
                                  <div className="relative">
                                    <Input type="number" className="pr-8 font-mono" step={0.01} {...field} />
                                    <span className="absolute right-3 top-2.5 text-muted-foreground text-xs">%</span>
                                  </div>
                                </FormControl>
                              </FormItem>
                            )} />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <FormField control={form.control} name="mortgageType" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Mortgage Type</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                  <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                                  <SelectContent>
                                    <SelectItem value="repayment">Repayment</SelectItem>
                                    <SelectItem value="interest-only">Interest Only</SelectItem>
                                  </SelectContent>
                                </Select>
                              </FormItem>
                            )} />
                            <FormField control={form.control} name="mortgageTerm" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Term (yrs)</FormLabel>
                                <FormControl><Input type="number" className="font-mono" min={1} max={40} {...field} /></FormControl>
                              </FormItem>
                            )} />
                          </div>
                        </div>
                      </>
                    )}

                    {/* BRRR */}
                    {isBrrr && (
                      <>
                        <Separator />
                        <FormField control={form.control} name="refinanceLtv" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Refinance LTV</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <Input type="number" className="pr-8 font-mono" step={0.5} {...field} />
                                <span className="absolute right-3 top-2.5 text-muted-foreground text-xs">%</span>
                              </div>
                            </FormControl>
                          </FormItem>
                        )} />
                      </>
                    )}

                    <div className="flex flex-col gap-2 pt-1">
                      <Button type="submit" className="w-full font-semibold h-12" disabled={isPending}>
                        {isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Analysing...</> : "Run Financial Analysis"}
                      </Button>
                      <div className="grid grid-cols-2 gap-2">
                        <Button type="button" variant="outline" className="font-medium border-secondary/40 text-secondary hover:bg-secondary/5"
                          onClick={handleGetIntel} disabled={isGettingIntel || form.watch("address").length < 5}>
                          {isGettingIntel ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Brain className="mr-1.5 h-4 w-4" />AI Intel</>}
                        </Button>
                        <Button type="button" variant="outline" className="font-medium"
                          onClick={handleGetComps} disabled={isGettingComps || form.watch("address").length < 5}>
                          {isGettingComps ? <Loader2 className="h-4 w-4 animate-spin" /> : <><BarChart2 className="mr-1.5 h-4 w-4" />Comps</>}
                        </Button>
                      </div>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>

          {/* ── RIGHT: Results ───────────────────────────────────────────── */}
          <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-5">

            {/* Tab bar */}
            {hasData && (
              <div className="flex gap-1 bg-muted/30 p-1 rounded-lg border border-border w-fit">
                {([
                  { key: "financials", label: "Financials", icon: <BarChart2 className="h-4 w-4" /> },
                  { key: "intelligence", label: "AI Intelligence", icon: <Brain className="h-4 w-4" /> },
                  { key: "comparables", label: "Comparables", icon: <MapPin className="h-4 w-4" /> },
                ] as const).map(t => (
                  <button key={t.key} onClick={() => setActiveTab(t.key)}
                    className={`px-3 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-1.5 ${activeTab === t.key ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                    {t.icon}{t.label}
                  </button>
                ))}
              </div>
            )}

            {/* Empty state */}
            {!hasData && !isPending && !isGettingIntel && !isGettingComps && (
              <div className="min-h-[400px] flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl bg-muted/10 text-center p-8">
                <div className="bg-muted p-4 rounded-full mb-4"><Target className="h-8 w-8 text-muted-foreground" /></div>
                <h2 className="text-xl font-bold mb-2">Ready to analyse</h2>
                <p className="text-muted-foreground max-w-md text-sm">
                  Run a financial analysis, get an AI property intelligence report with demographics, crime, planning constraints, and local projects, or pull comparable sold, on-market, and rented properties.
                </p>
              </div>
            )}

            {/* Loading */}
            {(isPending || isGettingIntel || isGettingComps) && (
              <LoadingCard
                message={isPending ? "Crunching numbers..." : isGettingIntel ? "Generating AI intelligence report..." : "Searching for comparables..."}
                sub={isPending ? "Running yield, cashflow and strategy calculations" : isGettingIntel ? "Researching area, EPC, demographics, crime, planning & market data" : "Finding sold, on-market and rented comparables within 0.5 miles"}
                icon={isGettingIntel ? <Brain className="h-12 w-12 text-secondary animate-pulse" /> : undefined}
              />
            )}

            {/* ── Financials tab ────────────────────────────────────────── */}
            {responseData && !isPending && activeTab === "financials" && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-5">

                {/* Score + headline */}
                <Card className="border-border shadow-md overflow-hidden relative">
                  <div className="absolute top-0 left-0 w-1 h-full bg-secondary" />
                  <CardContent className="p-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                      <div className="flex justify-center md:border-r border-border md:pr-8">{renderGauge(responseData.score)}</div>
                      <div className="space-y-4">
                        <div><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Strategy</p>
                          <Badge variant="outline" className="text-base py-1 px-3 bg-secondary/10 text-secondary border-secondary/20">{responseData.strategy}</Badge></div>
                        <div className="grid grid-cols-2 gap-4">
                          <div><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Gross Yield</p>
                            <p className="text-3xl font-mono font-bold">{formatPercent(responseData.yield)}</p></div>
                          <div><p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">ROI</p>
                            <p className="text-3xl font-mono font-bold">{responseData.roi ? formatPercent(responseData.roi) : "N/A"}</p></div>
                        </div>
                        {responseData.cashflow !== undefined && !isFlip && (
                          <div className="bg-muted/50 p-3 rounded-lg border border-border">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Monthly Cashflow</p>
                            <p className={`text-2xl font-mono font-bold ${responseData.cashflow >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                              {responseData.cashflow >= 0 ? "+" : ""}{formatGBP(responseData.cashflow)}/mo
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Key Parameters Sliders */}
                {!isFlip && (
                  <Card className="border-border shadow-sm">
                    <CardHeader className="bg-muted/30 border-b border-border pb-3">
                      <CardTitle className="text-base flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-secondary" />Key Parameters — Optimise with Sliders</CardTitle>
                      <CardDescription>Adjust parameters to see their impact on returns</CardDescription>
                    </CardHeader>
                    <CardContent className="pt-5 space-y-6">
                      <SliderParam label="Purchase Price" value={adjustedPrice ?? form.getValues("purchasePrice")} min={50000} max={2000000} step={5000}
                        format={v => formatGBP(v)} onChange={v => setAdjustedPrice(v)} />
                      {showRentalIncome && (
                        <SliderParam label="Monthly Rental Income" value={adjustedRent ?? form.getValues("rentalIncome") ?? 0} min={200} max={5000} step={25}
                          format={v => `${formatGBP(v)}/mo`} onChange={v => setAdjustedRent(v)} />
                      )}
                      <SliderParam label="Deposit" value={adjustedDeposit ?? form.getValues("depositPercent") ?? 25} min={5} max={100} step={1}
                        format={v => `${v}% (${formatGBP(((adjustedPrice ?? form.getValues("purchasePrice")) * v) / 100)})`} onChange={v => setAdjustedDeposit(v)} />
                      <SliderParam label="Mortgage Rate" value={adjustedRate ?? form.getValues("mortgageRate") ?? 5.5} min={1} max={15} step={0.1}
                        format={v => `${v.toFixed(1)}%`} onChange={v => setAdjustedRate(v)} />
                    </CardContent>
                  </Card>
                )}

                {/* Refurb Project Metrics */}
                {(form.getValues("renovationCost") ?? 0) > 0 && (
                  <Card className="border-border shadow-sm">
                    <CardHeader className="bg-muted/30 border-b border-border pb-3">
                      <CardTitle className="text-base flex items-center gap-2"><Hammer className="h-4 w-4 text-secondary" />Refurb Project Metrics</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-4">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <MetricCell label="Refurb Budget" value={formatGBP(form.getValues("renovationCost") ?? 0)} />
                        <MetricCell label="Contingency (15%)" value={formatGBP((form.getValues("renovationCost") ?? 0) * 0.15)} />
                        <MetricCell label="Total All-In" value={formatGBP((form.getValues("purchasePrice")) + (form.getValues("renovationCost") ?? 0) + (form.getValues("buyingCosts") ?? 0))} />
                        <MetricCell label="Cost per Bedroom" value={form.getValues("bedrooms") ? formatGBP((form.getValues("renovationCost") ?? 0) / (form.getValues("bedrooms") ?? 1)) : "N/A"} />
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Short-term let period metrics */}
                {showRentalIncome && responseData.monthlyMortgage !== undefined && (
                  <Card className="border-border shadow-sm">
                    <CardHeader className="bg-muted/30 border-b border-border pb-3">
                      <CardTitle className="text-base flex items-center gap-2"><CalendarDays className="h-4 w-4 text-secondary" />Let Period — Year 1 Metrics</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-4">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {(() => {
                          const rent = adjustedRent ?? form.getValues("rentalIncome") ?? 0;
                          const grossAnnual = rent * 12;
                          const voidAllowance = grossAnnual * 0.05;
                          const mgmtFee = grossAnnual * 0.10;
                          const maintenance = (adjustedPrice ?? form.getValues("purchasePrice")) * 0.01;
                          const annualMortgage = (responseData.monthlyMortgage ?? 0) * 12;
                          const netIncome = grossAnnual - voidAllowance - mgmtFee - maintenance - annualMortgage;
                          return (<>
                            <MetricCell label="Gross Annual Rent" value={formatGBP(grossAnnual)} />
                            <MetricCell label="Void Allowance (5%)" value={`-${formatGBP(voidAllowance)}`} />
                            <MetricCell label="Management (10%)" value={`-${formatGBP(mgmtFee)}`} />
                            <MetricCell label="Maintenance (1%)" value={`-${formatGBP(maintenance)}`} />
                            <MetricCell label="Annual Mortgage" value={`-${formatGBP(annualMortgage)}`} />
                            <MetricCell label="Net Annual Income" value={formatGBP(netIncome)} highlight={netIncome >= 0 ? "positive" : "negative"} large />
                          </>);
                        })()}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Long-term investment analysis */}
                {showRentalIncome && projectionData && yearProjection && (
                  <Card className="border-border shadow-md">
                    <CardHeader className="bg-muted/30 border-b border-border pb-4">
                      <CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4 text-secondary" />Investment Analysis — Long Term</CardTitle>
                      <CardDescription>Adjust viewing period and scenario to model your investment</CardDescription>
                    </CardHeader>
                    <CardContent className="pt-5 space-y-6">
                      {/* Controls */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div className="space-y-2">
                          <div className="flex justify-between items-center">
                            <label className="text-sm font-medium">Viewing Period</label>
                            <Badge variant="outline" className="font-mono">{viewingYears} years</Badge>
                          </div>
                          <Slider value={[viewingYears]} onValueChange={([v]) => setViewingYears(v)} min={1} max={30} step={1} className="py-1" />
                          <div className="flex justify-between text-xs text-muted-foreground"><span>1 yr</span><span>30 yrs</span></div>
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium">Scenario</label>
                          <div className="flex gap-2">
                            {(Object.keys(SCENARIOS) as (keyof typeof SCENARIOS)[]).map(s => (
                              <button key={s} onClick={() => setActiveScenario(s)}
                                className={`flex-1 px-2 py-1.5 rounded-md text-xs font-medium border transition-all ${activeScenario === s ? "bg-foreground text-background border-foreground" : "border-border text-muted-foreground hover:border-foreground/50"}`}>
                                {SCENARIOS[s].label}
                              </button>
                            ))}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {SCENARIOS[activeScenario].appreciation * 100}% appreciation · {SCENARIOS[activeScenario].voidRate * 100}% void · {SCENARIOS[activeScenario].rentGrowth * 100}% rent growth/yr
                          </p>
                        </div>
                      </div>

                      {/* Projection summary */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <MetricCell label={`Value (yr ${viewingYears})`} value={formatGBP(yearProjection.propertyValue)} />
                        <MetricCell label="Equity" value={formatGBP(yearProjection.equity)} highlight="positive" />
                        <MetricCell label="Cumulative Cashflow" value={`${yearProjection.cumulativeCashflow >= 0 ? "+" : ""}${formatGBP(yearProjection.cumulativeCashflow)}`} highlight={yearProjection.cumulativeCashflow >= 0 ? "positive" : "negative"} />
                        <MetricCell label={`Total ROI (yr ${viewingYears})`} value={`${yearProjection.totalROI >= 0 ? "+" : ""}${yearProjection.totalROI.toFixed(1)}%`} highlight={yearProjection.totalROI >= 0 ? "positive" : "negative"} large />
                      </div>

                      {/* Scenario comparison for year N */}
                      <div className="rounded-lg border border-border overflow-hidden">
                        <div className="grid grid-cols-4 bg-muted/50 text-xs font-semibold uppercase tracking-wider text-muted-foreground px-4 py-2">
                          <span>Scenario</span><span className="text-right">Property Value</span><span className="text-right">Equity</span><span className="text-right">Total ROI</span>
                        </div>
                        {(Object.keys(SCENARIOS) as (keyof typeof SCENARIOS)[]).map(s => {
                          const d = projectLongTerm(
                            adjustedPrice ?? form.getValues("purchasePrice"),
                            ((adjustedDeposit ?? form.getValues("depositPercent") ?? 25) / 100) * (adjustedPrice ?? form.getValues("purchasePrice")),
                            adjustedRent ?? form.getValues("rentalIncome") ?? 0,
                            adjustedRate ?? form.getValues("mortgageRate") ?? 5.5,
                            form.getValues("mortgageTerm") ?? 25,
                            (form.getValues("mortgageType") ?? "repayment") as "repayment" | "interest-only",
                            form.getValues("renovationCost") ?? 0,
                            form.getValues("buyingCosts") ?? 0,
                            viewingYears, s
                          );
                          const yr = d[viewingYears - 1];
                          return (
                            <div key={s} className={`grid grid-cols-4 px-4 py-3 text-sm border-t border-border ${activeScenario === s ? "bg-muted/30" : ""}`}>
                              <span className={`font-medium ${SCENARIO_COLOURS[s]}`}>{SCENARIOS[s].label}</span>
                              <span className="text-right font-mono">{formatGBP(yr.propertyValue)}</span>
                              <span className="text-right font-mono">{formatGBP(yr.equity)}</span>
                              <span className={`text-right font-mono font-bold ${yr.totalROI >= 0 ? "text-emerald-600" : "text-red-500"}`}>{yr.totalROI >= 0 ? "+" : ""}{yr.totalROI.toFixed(0)}%</span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Mini bar chart */}
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Annual Net Income Projection ({SCENARIOS[activeScenario].label})</p>
                        <div className="flex items-end gap-1 h-24">
                          {projectionData.filter((_, i) => i % Math.max(1, Math.floor(30 / 15)) === 0 || i === viewingYears - 1).slice(0, 15).map((d, i) => {
                            const maxIncome = Math.max(...projectionData.map(d => Math.abs(d.netIncome)));
                            const pct = maxIncome > 0 ? Math.abs(d.netIncome) / maxIncome : 0;
                            const isActive = d.year === viewingYears;
                            return (
                              <div key={i} className="flex-1 flex flex-col items-center gap-1 relative group">
                                <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-foreground text-background text-xs rounded px-1 py-0.5 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-10">
                                  Yr {d.year}: {formatGBP(d.netIncome)}
                                </div>
                                <div className={`w-full rounded-sm transition-all ${d.netIncome >= 0 ? (isActive ? "bg-secondary" : "bg-secondary/40") : "bg-red-400/50"}`}
                                  style={{ height: `${pct * 100}%`, minHeight: "2px" }} />
                                <span className="text-xs text-muted-foreground">{d.year}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* BRRR panel */}
                {brrr && <BrrrPanel brrr={brrr} />}

                {/* Flip panel */}
                {flip && <FlipPanel flip={flip} />}

                {/* AI summary */}
                <Card className="border-border shadow-sm">
                  <CardHeader className="bg-muted/30 border-b border-border pb-3">
                    <CardTitle className="text-base flex items-center gap-2"><Zap className="h-4 w-4 text-secondary" />AI Deal Summary</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4"><p className="text-muted-foreground leading-relaxed text-sm">{responseData.ai}</p></CardContent>
                </Card>
              </div>
            )}

            {/* ── AI Intelligence tab ──────────────────────────────────── */}
            {intelData && !isGettingIntel && activeTab === "intelligence" && (
              <IntelligencePanel intel={intelData} />
            )}

            {/* ── Comparables tab ──────────────────────────────────────── */}
            {activeTab === "comparables" && (
              <ComparablesPanel data={compsData ?? null} isLoading={isGettingComps} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

/* ── Gauge ─────────────────────────────────────────────────────────────────── */
function renderGauge(score: number) {
  const pct = Math.min(Math.max(score, 0), 100);
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative w-40 h-20 overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full border-b-0 border-[14px] border-muted rounded-t-full" />
        <div className="absolute top-0 left-0 w-full h-full border-b-0 border-[14px] rounded-t-full origin-bottom"
          style={{ borderColor: "transparent", borderTopColor: score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444", borderLeftColor: score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444", transform: `rotate(${pct * 1.8 - 180}deg)`, transition: "transform 1s cubic-bezier(0.22,1,0.36,1)" }} />
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-6 h-6 bg-background rounded-full border-4 border-muted" />
      </div>
      <div className="text-center">
        <span className={`text-4xl font-mono font-black tracking-tighter ${getScoreColor(score)}`}>{score}</span>
        <span className="text-muted-foreground ml-1 text-sm">/100</span>
      </div>
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-widest">Deal Score</p>
    </div>
  );
}

/* ── Slider parameter ─────────────────────────────────────────────────────── */
function SliderParam({ label, value, min, max, step, format, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  format: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <label className="text-sm font-medium text-muted-foreground">{label}</label>
        <span className="text-sm font-mono font-bold text-foreground">{format(value)}</span>
      </div>
      <Slider value={[value]} onValueChange={([v]) => onChange(v)} min={min} max={max} step={step} className="py-1" />
      <div className="flex justify-between text-xs text-muted-foreground"><span>{format(min)}</span><span>{format(max)}</span></div>
    </div>
  );
}

/* ── BRRR Panel ───────────────────────────────────────────────────────────── */
function BrrrPanel({ brrr }: { brrr: NonNullable<ReturnType<typeof useAnalyseProperty>["data"]>["brrr"] }) {
  if (!brrr) return null;
  return (
    <Card className="border-border shadow-md">
      <CardHeader className="bg-muted/30 border-b border-border pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base"><RefreshCw className="h-4 w-4 text-secondary" />BRRR Calculator</CardTitle>
          <Badge variant="outline" className={VERDICT_STYLES[brrr.dealVerdict] ?? ""}>{brrr.dealVerdict} Deal</Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <MetricCell label="GDV" value={formatGBP(brrr.gdv)} />
          <MetricCell label="Total Money In" value={formatGBP(brrr.totalMoneyIn)} />
          <MetricCell label="Equity Created" value={formatGBP(brrr.equityCreated)} highlight={brrr.equityCreated > 0 ? "positive" : "negative"} />
          <MetricCell label="Refinance Amount" value={formatGBP(brrr.refinanceAmount)} />
          {brrr.moneyPulledOut > 0
            ? <MetricCell label="Money Pulled Out" value={`+${formatGBP(brrr.moneyPulledOut)}`} highlight="positive" large />
            : <MetricCell label="Money Left In" value={formatGBP(Math.max(brrr.moneyLeftIn, 0))} large />}
          <MetricCell label="Post-Refi Cashflow" value={`${brrr.cashflowAfterRefinance >= 0 ? "+" : ""}${formatGBP(brrr.cashflowAfterRefinance)}/mo`} highlight={brrr.cashflowAfterRefinance >= 0 ? "positive" : "negative"} large />
        </div>
      </CardContent>
    </Card>
  );
}

/* ── Flip Panel ───────────────────────────────────────────────────────────── */
function FlipPanel({ flip }: { flip: NonNullable<ReturnType<typeof useAnalyseProperty>["data"]>["flip"] }) {
  if (!flip) return null;
  return (
    <Card className="border-border shadow-md">
      <CardHeader className="bg-muted/30 border-b border-border pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base"><Hammer className="h-4 w-4 text-secondary" />Flip Analysis</CardTitle>
          <Badge variant="outline" className={VERDICT_STYLES[flip.dealVerdict] ?? ""}>{flip.dealVerdict} Deal</Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <MetricCell label="GDV (Sale Price)" value={formatGBP(flip.gdv)} />
          <MetricCell label="Total Costs" value={formatGBP(flip.totalCosts)} />
          <MetricCell label="Bridging Cost" value={formatGBP(flip.bridgingCost)} />
          <MetricCell label="Gross Profit" value={formatGBP(flip.grossProfit)} highlight={flip.grossProfit > 0 ? "positive" : "negative"} />
          <MetricCell label="Net Profit" value={formatGBP(flip.netProfit)} highlight={flip.netProfit > 0 ? "positive" : "negative"} large />
          <MetricCell label="ROI" value={formatPercent(flip.roi)} highlight={flip.roi >= 15 ? "positive" : flip.roi >= 8 ? "neutral" : "negative"} large />
        </div>
      </CardContent>
    </Card>
  );
}

/* ── Intelligence Panel ───────────────────────────────────────────────────── */
function IntelligencePanel({ intel }: { intel: IntelResponse }) {
  const verdictMatch = intel.investmentVerdict.match(/\b(Excellent|Strong|Good|Moderate|Weak)\b/i);
  const verdictWord = verdictMatch?.[1] ?? "";
  const verdictStyle = { Excellent: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30", Strong: "bg-emerald-400/10 text-emerald-500 border-emerald-400/30", Good: "bg-secondary/10 text-secondary border-secondary/30", Moderate: "bg-amber-500/10 text-amber-600 border-amber-500/30", Weak: "bg-red-500/10 text-red-600 border-red-500/30" }[verdictWord] ?? "bg-muted/10 text-muted-foreground border-border";

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-5">
      {/* Verdict */}
      <Card className="border-border shadow-md relative overflow-hidden">
        <div className="absolute top-0 left-0 w-1 h-full bg-secondary" />
        <CardContent className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5"><Brain className="h-3.5 w-3.5" />AI Investment Verdict</p>
          {verdictWord && <Badge variant="outline" className={`mb-3 ${verdictStyle}`}>{verdictWord} Location</Badge>}
          <p className="text-muted-foreground text-sm leading-relaxed">{intel.investmentVerdict}</p>
        </CardContent>
      </Card>

      {/* EPC */}
      {intel.epc && (
        <Card className="border-border shadow-sm">
          <CardHeader className="bg-muted/30 border-b border-border pb-3">
            <CardTitle className="text-sm flex items-center gap-2"><Thermometer className="h-4 w-4 text-secondary" />EPC Record</CardTitle>
            {intel.epc.address && <CardDescription className="text-xs">{intel.epc.address}</CardDescription>}
          </CardHeader>
          <CardContent className="pt-4">
            <div className="flex flex-wrap gap-4 items-start">
              {intel.epc.epcRating && (
                <div className="flex flex-col items-center gap-1">
                  <p className="text-xs text-muted-foreground font-medium">Current</p>
                  <div className={`w-12 h-12 rounded-lg flex items-center justify-center text-2xl font-black ${EPC_COLOURS[intel.epc.epcRating] ?? "bg-muted"}`}>{intel.epc.epcRating}</div>
                </div>
              )}
              {intel.epc.potentialRating && (
                <div className="flex flex-col items-center gap-1">
                  <p className="text-xs text-muted-foreground font-medium">Potential</p>
                  <div className={`w-12 h-12 rounded-lg border-2 border-dashed flex items-center justify-center text-2xl font-black ${EPC_COLOURS[intel.epc.potentialRating] ?? "bg-muted"}`}>{intel.epc.potentialRating}</div>
                </div>
              )}
              <div className="flex gap-3 flex-wrap">
                {intel.epc.floorArea && <div className="bg-muted/30 rounded-lg p-3 border border-border text-center"><p className="text-xs text-muted-foreground mb-1">Floor Area</p><p className="font-mono font-bold">{intel.epc.floorArea} m²</p></div>}
                {intel.epc.constructionAge && <div className="bg-muted/30 rounded-lg p-3 border border-border text-center"><p className="text-xs text-muted-foreground mb-1">Built</p><p className="font-semibold text-sm">{intel.epc.constructionAge}</p></div>}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Positives & Risks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {intel.positiveFactors.length > 0 && (
          <Card className="border-emerald-500/20 shadow-sm">
            <CardHeader className="bg-emerald-500/5 border-b border-emerald-500/20 pb-3">
              <CardTitle className="text-sm text-emerald-700 flex items-center gap-2"><CheckCircle className="h-4 w-4" />Positive Factors</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <ul className="space-y-2">{intel.positiveFactors.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground"><Zap className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />{f}</li>
              ))}</ul>
            </CardContent>
          </Card>
        )}
        {intel.riskFactors.length > 0 && (
          <Card className="border-amber-500/20 shadow-sm">
            <CardHeader className="bg-amber-500/5 border-b border-amber-500/20 pb-3">
              <CardTitle className="text-sm text-amber-700 flex items-center gap-2"><AlertTriangle className="h-4 w-4" />Risk Factors</CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <ul className="space-y-2">{intel.riskFactors.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground"><TrendingDown className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />{f}</li>
              ))}</ul>
            </CardContent>
          </Card>
        )}
      </div>

      <IntelSection icon={<MapPin className="h-4 w-4 text-secondary" />} title="Area & Neighbourhood" content={intel.areaOverview} />
      <IntelSection icon={<Users className="h-4 w-4 text-secondary" />} title="Demographic Overview" content={intel.demographics} />
      <IntelSection icon={<ShieldAlert className="h-4 w-4 text-secondary" />} title="Crime & Safety Analysis" content={intel.crimeAnalysis} />
      <IntelSection icon={<Clock className="h-4 w-4 text-secondary" />} title="Market History & Potential" content={intel.marketHistory} />
      <IntelSection icon={<TrendingUp className="h-4 w-4 text-secondary" />} title="Capital Appreciation" content={intel.capitalAppreciation} />
      <IntelSection icon={<Building className="h-4 w-4 text-secondary" />} title="Tenant Demand & Occupancy" content={intel.tenantDemand} />
      <IntelSection icon={<TreePine className="h-4 w-4 text-secondary" />} title="Local Amenities & Transport" content={intel.localAmenities} icon2={<Train className="h-4 w-4 text-secondary" />} />
      <IntelSection icon={<Layers className="h-4 w-4 text-secondary" />} title="Local Projects & Regeneration" content={intel.localProjects} />
      <IntelSection icon={<FileText className="h-4 w-4 text-secondary" />} title="Planning Constraints & Compliance" content={intel.planningConstraints} />
      <IntelSection icon={<Home className="h-4 w-4 text-secondary" />} title="Planning & Development Context" content={intel.planningAndDevelopment} />

      <p className="text-xs text-muted-foreground text-center pb-2">AI analysis is indicative only. Always conduct your own due diligence before investing.</p>
    </div>
  );
}

/* ── Comparables Panel ───────────────────────────────────────────────────── */
function ComparablesPanel({ data, isLoading }: { data: ComparablesResponse | null; isLoading: boolean }) {
  if (isLoading) return <LoadingCard message="Searching for comparables..." sub="Finding sold, on-market and rented properties within 0.5 miles" />;
  if (!data) return (
    <div className="min-h-[300px] flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl bg-muted/10 text-center p-8">
      <MapPin className="h-10 w-10 text-muted-foreground mb-3" />
      <p className="text-muted-foreground text-sm">Click <strong>Comps</strong> to find comparable properties</p>
    </div>
  );

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-5">
      {/* Avg metrics */}
      <div className="grid grid-cols-3 gap-3">
        {data.averageSoldPrice != null && <MetricCell label="Avg Sold Price" value={formatGBP(data.averageSoldPrice)} />}
        {data.averageAskingPrice != null && <MetricCell label="Avg Asking Price" value={formatGBP(data.averageAskingPrice)} />}
        {data.averageRent != null && <MetricCell label="Avg Monthly Rent" value={`${formatGBP(data.averageRent)}/mo`} />}
        {data.pricePerSqftArea != null && <MetricCell label="Price / sq ft" value={`${formatGBP(data.pricePerSqftArea)}/sqft`} />}
      </div>

      {/* Market summary */}
      {data.marketSummary && (
        <Card className="border-border shadow-sm">
          <CardHeader className="bg-muted/30 border-b border-border pb-3">
            <CardTitle className="text-sm flex items-center gap-2"><BarChart2 className="h-4 w-4 text-secondary" />Comparable Market Summary</CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="space-y-3">{data.marketSummary.split(/\n\n+/).map((p, i) => <p key={i} className="text-sm text-muted-foreground leading-relaxed">{p.trim()}</p>)}</div>
          </CardContent>
        </Card>
      )}

      {/* Sold */}
      {data.soldComparables.length > 0 && (
        <CompsTable title="Sold Comparables — Last 12 Months" items={data.soldComparables} statusColour="bg-blue-500/10 text-blue-700 border-blue-200" />
      )}

      {/* On market */}
      {data.onMarketComparables.length > 0 && (
        <CompsTable title="On the Market Now" items={data.onMarketComparables} statusColour="bg-emerald-500/10 text-emerald-700 border-emerald-200" />
      )}

      {/* Rented */}
      {data.rentalComparables.length > 0 && (
        <CompsTable title="Rental Comparables" items={data.rentalComparables} statusColour="bg-amber-500/10 text-amber-700 border-amber-200" />
      )}

      <p className="text-xs text-muted-foreground text-center pb-2">Comparable data is AI-estimated based on area knowledge. Always verify on Rightmove / Zoopla / Land Registry before acting.</p>
    </div>
  );
}

function CompsTable({ title, items, statusColour }: {
  title: string;
  items: ComparablesResponse["soldComparables"];
  statusColour: string;
}) {
  return (
    <Card className="border-border shadow-sm">
      <CardHeader className="bg-muted/30 border-b border-border pb-3">
        <CardTitle className="text-sm flex items-center gap-2"><MapPin className="h-4 w-4 text-secondary" />{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-0 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left py-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Address</th>
              <th className="text-right py-3 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Price</th>
              <th className="text-right py-3 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground hidden sm:table-cell">Beds</th>
              <th className="text-right py-3 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground hidden sm:table-cell">Dist</th>
              <th className="text-right py-3 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c, i) => (
              <tr key={i} className="border-b border-border/50 last:border-0 hover:bg-muted/20">
                <td className="py-2.5 px-3">
                  <div>
                    <p className="font-medium text-xs leading-snug">{c.address}</p>
                    <p className="text-xs text-muted-foreground">{c.propertyType}</p>
                    {c.notes && <p className="text-xs text-muted-foreground/70 mt-0.5 line-clamp-1">{c.notes}</p>}
                  </div>
                </td>
                <td className="py-2.5 px-2 text-right font-mono font-bold text-xs">{formatGBP(c.price)}</td>
                <td className="py-2.5 px-2 text-right text-xs text-muted-foreground hidden sm:table-cell">{c.bedrooms}bd</td>
                <td className="py-2.5 px-2 text-right text-xs text-muted-foreground hidden sm:table-cell">{c.distanceMiles.toFixed(2)}mi</td>
                <td className="py-2.5 px-2 text-right text-xs text-muted-foreground">{c.date ?? "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

/* ── Shared helpers ──────────────────────────────────────────────────────── */
function IntelSection({ icon, title, content, icon2 }: { icon: React.ReactNode; title: string; content: string; icon2?: React.ReactNode }) {
  return (
    <Card className="border-border shadow-sm">
      <CardHeader className="bg-muted/30 border-b border-border pb-3">
        <CardTitle className="text-sm flex items-center gap-2">{icon}{icon2}{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-4">
        <div className="space-y-3">{content.split(/\n\n+/).map((p, i) => <p key={i} className="text-sm text-muted-foreground leading-relaxed">{p.trim()}</p>)}</div>
      </CardContent>
    </Card>
  );
}

function LoadingCard({ message, sub, icon }: { message: string; sub: string; icon?: React.ReactNode }) {
  return (
    <div className="min-h-[360px] flex flex-col items-center justify-center border border-border rounded-xl bg-card shadow-sm text-center p-8 space-y-5">
      {icon ?? <Loader2 className="h-12 w-12 text-secondary animate-spin" />}
      <div><h2 className="text-xl font-bold">{message}</h2><p className="text-muted-foreground font-mono text-sm animate-pulse mt-1">{sub}</p></div>
    </div>
  );
}

function MetricCell({ label, value, sub, highlight = "neutral", large = false }: {
  label: string; value: string; sub?: string; highlight?: "positive" | "negative" | "neutral"; large?: boolean;
}) {
  const colour = highlight === "positive" ? "text-emerald-600" : highlight === "negative" ? "text-red-500" : "text-foreground";
  return (
    <div className="bg-muted/30 rounded-lg p-3 border border-border">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">{label}</p>
      <p className={`font-mono font-bold ${large ? "text-xl" : "text-lg"} ${colour}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}
