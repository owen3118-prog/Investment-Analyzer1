import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useAnalyseProperty, useScrapeProperty, useGetPropertyIntel } from "@workspace/api-client-react";
import type { AnalyseRequest, IntelResponse } from "@workspace/api-client-react";
import {
  Loader2, Building, MapPin, Calculator, PiggyBank, Target, RefreshCw,
  TrendingUp, ArrowDownToLine, Wallet, BarChart2, Link, X, Hammer, Home,
  Brain, Zap, AlertTriangle, CheckCircle, TreePine, Train, Lightbulb,
  ShieldCheck, TrendingDown, FileText, Thermometer,
} from "lucide-react";
import AppHeader from "@/components/AppHeader";
import { formatGBP, formatPercent, getScoreColor } from "@/lib/format";

const formSchema = z.object({
  address: z.string().min(5, "Address is required"),
  purchasePrice: z.coerce.number().min(1, "Purchase price must be greater than 0"),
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

const VERDICT_STYLES: Record<string, string> = {
  Excellent: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  Good: "bg-secondary/10 text-secondary border-secondary/30",
  Marginal: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  Poor: "bg-red-500/10 text-red-600 border-red-500/30",
};

const STRATEGY_INFO: Record<string, { icon: React.ReactNode; description: string }> = {
  rental: { icon: <Building className="h-4 w-4" />, description: "Buy-to-let rental income" },
  flip: { icon: <Hammer className="h-4 w-4" />, description: "Buy, refurb and sell for profit" },
  brrr: { icon: <RefreshCw className="h-4 w-4" />, description: "Buy, Refurb, Refinance, Rent" },
  hmo: { icon: <Building className="h-4 w-4" />, description: "House in Multiple Occupation" },
  residential: { icon: <Home className="h-4 w-4" />, description: "Residential purchase to live in" },
};

export default function HomePage() {
  const { mutate, isPending, data: responseData } = useAnalyseProperty();
  const { mutate: scrape, isPending: isScraping } = useScrapeProperty();
  const { mutate: getIntel, isPending: isGettingIntel, data: intelData } = useGetPropertyIntel();
  const [rightmoveUrl, setRightmoveUrl] = useState("");
  const [scrapeError, setScrapeError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"financials" | "intelligence">("financials");

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      address: "",
      purchasePrice: 0,
      rentalIncome: 0,
      propertyType: "terraced",
      bedrooms: 3,
      renovationCost: 0,
      mortgageRate: 5.5,
      depositPercent: 25,
      mortgageType: "repayment",
      mortgageTerm: 25,
      exitStrategy: "rental",
      gdv: 0,
      refinanceLtv: 75,
      buyingCosts: 0,
      sellingCosts: 0,
      bridgingRate: 0.75,
      bridgingTermMonths: 6,
    },
  });

  const exitStrategy = form.watch("exitStrategy");
  const isFlip = exitStrategy === "flip";
  const isBrrr = exitStrategy === "brrr";
  const isResidential = exitStrategy === "residential";
  const showRentalIncome = !isFlip && !isResidential;
  const showBrrrSection = isBrrr;
  const showFlipSection = isFlip;

  function handleScrape() {
    if (!rightmoveUrl.trim()) return;
    setScrapeError(null);
    scrape(
      { data: { url: rightmoveUrl.trim() } },
      {
        onSuccess(data) {
          if (data.address) form.setValue("address", data.address);
          if (data.price) form.setValue("purchasePrice", data.price);
          if (data.bedrooms !== undefined && data.bedrooms !== null) form.setValue("bedrooms", data.bedrooms);
          if (data.propertyType) form.setValue("propertyType", data.propertyType);
          if (data.monthlyRent) form.setValue("rentalIncome", data.monthlyRent);
          setScrapeError(null);
        },
        onError(err: unknown) {
          const msg = err instanceof Error ? err.message : "Failed to import listing";
          setScrapeError(msg);
        },
      },
    );
  }

  function onSubmit(values: FormValues) {
    const data: AnalyseRequest = {
      address: values.address,
      purchasePrice: values.purchasePrice,
      rentalIncome: values.rentalIncome ?? 0,
      propertyType: values.propertyType,
      bedrooms: values.bedrooms,
      renovationCost: values.renovationCost,
      mortgageRate: values.mortgageRate,
      depositPercent: values.depositPercent,
      mortgageType: values.mortgageType as AnalyseRequest["mortgageType"],
      mortgageTerm: values.mortgageTerm,
      exitStrategy: values.exitStrategy as AnalyseRequest["exitStrategy"],
      gdv: values.gdv && values.gdv > 0 ? values.gdv : undefined,
      refinanceLtv: values.refinanceLtv,
      buyingCosts: values.buyingCosts,
      sellingCosts: values.sellingCosts,
      bridgingRate: values.bridgingRate,
      bridgingTermMonths: values.bridgingTermMonths,
    };
    mutate({ data });
    setActiveTab("financials");
  }

  function handleGetIntel() {
    const values = form.getValues();
    if (!values.address || values.address.length < 5) return;
    getIntel({
      data: {
        address: values.address,
        purchasePrice: values.purchasePrice,
        rentalIncome: values.rentalIncome,
        propertyType: values.propertyType,
        bedrooms: values.bedrooms,
      },
    });
    setActiveTab("intelligence");
  }

  const renderGauge = (score: number) => {
    const percentage = Math.min(Math.max(score, 0), 100);
    return (
      <div className="w-full flex flex-col items-center gap-2">
        <div className="relative w-48 h-24 overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-full border-b-0 border-[16px] border-muted rounded-t-full" />
          <div
            className="absolute top-0 left-0 w-full h-full border-b-0 border-[16px] rounded-t-full origin-bottom"
            style={{
              borderColor: "transparent",
              borderTopColor: score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444",
              borderLeftColor: score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : "#ef4444",
              transform: `rotate(${percentage * 1.8 - 180}deg)`,
              transition: "transform 1s cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-8 bg-background rounded-full border-4 border-muted" />
        </div>
        <div className="text-center">
          <span className={`text-5xl font-mono font-bold tracking-tighter ${getScoreColor(score)}`}>{score}</span>
          <span className="text-muted-foreground ml-1">/100</span>
        </div>
        <p className="text-sm font-medium text-muted-foreground uppercase tracking-widest">Deal Score</p>
      </div>
    );
  };

  const brrr = responseData?.brrr;
  const flip = responseData?.flip;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />

      <main className="container mx-auto max-w-7xl px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

          {/* ── Form ─────────────────────────────────────────────────────── */}
          <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-6">

            {/* Rightmove / Zoopla Import */}
            <Card className="border-border shadow-sm">
              <CardHeader className="bg-muted/30 border-b border-border pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Link className="h-4 w-4 text-secondary" />
                  Import from Rightmove / Zoopla
                </CardTitle>
                <CardDescription>Paste a listing URL to auto-fill property details</CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      placeholder="https://www.rightmove.co.uk/properties/..."
                      value={rightmoveUrl}
                      onChange={(e) => {
                        setRightmoveUrl(e.target.value);
                        setScrapeError(null);
                      }}
                      className="pr-8 text-sm font-mono"
                    />
                    {rightmoveUrl && (
                      <button
                        type="button"
                        onClick={() => { setRightmoveUrl(""); setScrapeError(null); }}
                        className="absolute right-2 top-2.5 text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleScrape}
                    disabled={isScraping || !rightmoveUrl.trim()}
                    className="shrink-0"
                  >
                    {isScraping ? <Loader2 className="h-4 w-4 animate-spin" /> : "Import"}
                  </Button>
                </div>
                {scrapeError && (
                  <p className="text-xs text-red-500 leading-relaxed">{scrapeError}</p>
                )}
              </CardContent>
            </Card>

            <Card className="border-border shadow-sm">
              <CardHeader className="bg-muted/30 border-b border-border pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Calculator className="h-5 w-5 text-secondary" />
                  Deal Parameters
                </CardTitle>
                <CardDescription>Configure your investment analysis</CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

                    {/* Exit Strategy */}
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <Target className="h-4 w-4" /> Exit Strategy
                      </h3>
                      <FormField control={form.control} name="exitStrategy" render={({ field }) => (
                        <FormItem>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select strategy" />
                              </SelectTrigger>
                            </FormControl>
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
                      {exitStrategy && STRATEGY_INFO[exitStrategy] && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                          {STRATEGY_INFO[exitStrategy].icon}
                          {STRATEGY_INFO[exitStrategy].description}
                        </p>
                      )}
                    </div>

                    <Separator />

                    {/* Core Info */}
                    <div className="space-y-4">
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <MapPin className="h-4 w-4" /> Property Details
                      </h3>
                      <FormField control={form.control} name="address" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Address</FormLabel>
                          <FormControl><Input placeholder="e.g. 123 High Street, M1 1AA" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <div className="grid grid-cols-2 gap-4">
                        <FormField control={form.control} name="propertyType" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Type</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                              <FormControl>
                                <SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                <SelectItem value="terraced">Terraced</SelectItem>
                                <SelectItem value="semi-detached">Semi-Detached</SelectItem>
                                <SelectItem value="detached">Detached</SelectItem>
                                <SelectItem value="flat">Flat / Apartment</SelectItem>
                                <SelectItem value="hmo">HMO</SelectItem>
                                <SelectItem value="bungalow">Bungalow</SelectItem>
                                <SelectItem value="cottage">Cottage</SelectItem>
                              </SelectContent>
                            </Select>
                          </FormItem>
                        )} />
                        <FormField control={form.control} name="bedrooms" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Bedrooms</FormLabel>
                            <FormControl><Input type="number" min={0} {...field} /></FormControl>
                          </FormItem>
                        )} />
                      </div>
                    </div>

                    <Separator />

                    {/* Financials */}
                    <div className="space-y-4">
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <PiggyBank className="h-4 w-4" /> Financials
                      </h3>
                      <FormField control={form.control} name="purchasePrice" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Purchase Price</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                              <Input type="number" className="pl-8 font-mono" min={0} {...field} />
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <div className="grid grid-cols-2 gap-4">
                        {showRentalIncome && (
                          <FormField control={form.control} name="rentalIncome" render={({ field }) => (
                            <FormItem>
                              <FormLabel>Monthly Rent</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                  <Input type="number" className="pl-8 font-mono" min={0} {...field} />
                                </div>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )} />
                        )}
                        <FormField control={form.control} name="renovationCost" render={({ field }) => (
                          <FormItem>
                            <FormLabel>Refurb Cost</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                <Input type="number" className="pl-8 font-mono" min={0} {...field} />
                              </div>
                            </FormControl>
                          </FormItem>
                        )} />
                      </div>
                      <FormField control={form.control} name="buyingCosts" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Buying Costs <span className="text-muted-foreground font-normal">(stamp duty, legal, survey)</span></FormLabel>
                          <FormControl>
                            <div className="relative">
                              <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                              <Input type="number" className="pl-8 font-mono" min={0} {...field} />
                            </div>
                          </FormControl>
                        </FormItem>
                      )} />

                      {(isFlip || showBrrrSection) && (
                        <FormField control={form.control} name="gdv" render={({ field }) => (
                          <FormItem>
                            <FormLabel>
                              {isFlip ? "Sale Price (GDV)" : "Post-Refurb Value (GDV)"}
                            </FormLabel>
                            <FormControl>
                              <div className="relative">
                                <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                <Input type="number" className="pl-8 font-mono" min={0} placeholder="0" {...field} />
                              </div>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )} />
                      )}
                    </div>

                    {/* Flip-specific */}
                    {showFlipSection && (
                      <>
                        <Separator />
                        <div className="space-y-4">
                          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                            <Hammer className="h-4 w-4" /> Flip Costs
                          </h3>
                          <FormField control={form.control} name="sellingCosts" render={({ field }) => (
                            <FormItem>
                              <FormLabel>Selling Costs <span className="text-muted-foreground font-normal">(agent, legal)</span></FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                  <Input type="number" className="pl-8 font-mono" min={0} {...field} />
                                </div>
                              </FormControl>
                            </FormItem>
                          )} />
                          <div className="grid grid-cols-2 gap-4">
                            <FormField control={form.control} name="bridgingRate" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Bridging Rate</FormLabel>
                                <FormControl>
                                  <div className="relative">
                                    <Input type="number" className="pr-12 font-mono" min={0} step={0.05} {...field} />
                                    <span className="absolute right-3 top-2.5 text-muted-foreground">%/mo</span>
                                  </div>
                                </FormControl>
                              </FormItem>
                            )} />
                            <FormField control={form.control} name="bridgingTermMonths" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Bridge Term</FormLabel>
                                <FormControl>
                                  <div className="relative">
                                    <Input type="number" className="pr-10 font-mono" min={1} {...field} />
                                    <span className="absolute right-3 top-2.5 text-muted-foreground">mo</span>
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
                        <div className="space-y-4">
                          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                            <Building className="h-4 w-4" /> Financing
                          </h3>
                          <div className="grid grid-cols-2 gap-4">
                            <FormField control={form.control} name="depositPercent" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Deposit %</FormLabel>
                                <FormControl>
                                  <div className="relative">
                                    <Input type="number" className="pr-8 font-mono" min={0} max={100} step={0.1} {...field} />
                                    <span className="absolute right-3 top-2.5 text-muted-foreground">%</span>
                                  </div>
                                </FormControl>
                              </FormItem>
                            )} />
                            <FormField control={form.control} name="mortgageRate" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Interest Rate</FormLabel>
                                <FormControl>
                                  <div className="relative">
                                    <Input type="number" className="pr-8 font-mono" min={0} step={0.01} {...field} />
                                    <span className="absolute right-3 top-2.5 text-muted-foreground">%</span>
                                  </div>
                                </FormControl>
                              </FormItem>
                            )} />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <FormField control={form.control} name="mortgageType" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Mortgage Type</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                  <FormControl>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    <SelectItem value="repayment">Repayment</SelectItem>
                                    <SelectItem value="interest-only">Interest Only</SelectItem>
                                  </SelectContent>
                                </Select>
                              </FormItem>
                            )} />
                            <FormField control={form.control} name="mortgageTerm" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Term (years)</FormLabel>
                                <FormControl>
                                  <Input type="number" className="font-mono" min={1} max={40} {...field} />
                                </FormControl>
                              </FormItem>
                            )} />
                          </div>
                        </div>
                      </>
                    )}

                    {/* BRRR refinance */}
                    {showBrrrSection && (
                      <>
                        <Separator />
                        <div className="space-y-4">
                          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                            <RefreshCw className="h-4 w-4" /> Refinance
                          </h3>
                          <FormField control={form.control} name="refinanceLtv" render={({ field }) => (
                            <FormItem>
                              <FormLabel>Refinance LTV</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <Input type="number" className="pr-8 font-mono" min={0} max={100} step={0.5} {...field} />
                                  <span className="absolute right-3 top-2.5 text-muted-foreground">%</span>
                                </div>
                              </FormControl>
                            </FormItem>
                          )} />
                        </div>
                      </>
                    )}

                    <div className="flex flex-col gap-2 mt-2">
                      <Button type="submit" className="w-full font-semibold text-md h-12" disabled={isPending}>
                        {isPending ? (
                          <><Loader2 className="mr-2 h-5 w-5 animate-spin" />Analysing Deal...</>
                        ) : "Run Financial Analysis"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full font-semibold h-11 border-secondary/40 text-secondary hover:bg-secondary/5"
                        onClick={handleGetIntel}
                        disabled={isGettingIntel || form.watch("address").length < 5}
                      >
                        {isGettingIntel ? (
                          <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Generating AI Report...</>
                        ) : (
                          <><Brain className="mr-2 h-4 w-4" />AI Property Intelligence</>
                        )}
                      </Button>
                    </div>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>

          {/* ── Results ───────────────────────────────────────────────────── */}
          <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-6">

            {/* Tab switcher when there's data */}
            {(responseData || intelData) && (
              <div className="flex gap-1 bg-muted/30 p-1 rounded-lg border border-border w-fit">
                <button
                  onClick={() => setActiveTab("financials")}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === "financials"
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                    }`}
                >
                  <span className="flex items-center gap-2"><BarChart2 className="h-4 w-4" />Financials</span>
                </button>
                <button
                  onClick={() => setActiveTab("intelligence")}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === "intelligence"
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                    }`}
                >
                  <span className="flex items-center gap-2"><Brain className="h-4 w-4" />AI Intelligence</span>
                </button>
              </div>
            )}

            {/* ── Empty state ── */}
            {!responseData && !intelData && !isPending && !isGettingIntel && (
              <div className="h-full min-h-[400px] flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl bg-muted/10 text-center p-8">
                <div className="bg-muted p-4 rounded-full mb-4">
                  <Target className="h-8 w-8 text-muted-foreground" />
                </div>
                <h2 className="text-xl font-bold text-foreground mb-2">Ready to analyse</h2>
                <p className="text-muted-foreground max-w-md">
                  Choose your exit strategy and run the financial analysis, or click <strong>AI Property Intelligence</strong> to get a comprehensive AI report on the area, EPC data, capital appreciation, tenant demand and amenities.
                </p>
              </div>
            )}

            {/* ── Loading states ── */}
            {isPending && activeTab === "financials" && (
              <LoadingCard message="Crunching numbers..." sub="Running yield calculations and strategy projections" />
            )}
            {isGettingIntel && activeTab === "intelligence" && (
              <LoadingCard message="Generating AI intelligence report..." sub="Researching area, EPC records, tenant demand and capital growth trends" icon={<Brain className="h-12 w-12 text-secondary animate-pulse" />} />
            )}

            {/* ── Financial results ── */}
            {responseData && !isPending && activeTab === "financials" && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-5">

                {/* Score + headline metrics */}
                <Card className="border-border shadow-md overflow-hidden relative">
                  <div className="absolute top-0 left-0 w-1 h-full bg-secondary" />
                  <CardContent className="p-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                      <div className="flex justify-center md:border-r border-border md:pr-8">
                        {renderGauge(responseData.score)}
                      </div>
                      <div className="space-y-5">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Strategy</p>
                          <Badge variant="outline" className="text-base py-1 px-3 bg-secondary/10 text-secondary border-secondary/20">
                            {responseData.strategy}
                          </Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-5">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Gross Yield</p>
                            <p className="text-3xl font-mono font-bold text-foreground">{formatPercent(responseData.yield)}</p>
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                              {flip ? "Flip ROI" : "Initial ROI"}
                            </p>
                            <p className="text-3xl font-mono font-bold text-foreground">
                              {responseData.roi ? formatPercent(responseData.roi) : "N/A"}
                            </p>
                          </div>
                        </div>
                        {responseData.monthlyMortgage !== undefined && !flip && (
                          <div className="bg-muted/50 p-3 rounded-lg border border-border">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Monthly Mortgage</p>
                            <p className="text-2xl font-mono font-bold text-foreground">
                              {formatGBP(responseData.monthlyMortgage)}/mo
                            </p>
                          </div>
                        )}
                        {responseData.cashflow !== undefined && !flip && (
                          <div className="bg-muted/50 p-3 rounded-lg border border-border">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                              {brrr ? "Cashflow (pre-refinance)" : "Monthly Cashflow"}
                            </p>
                            <p className={`text-2xl font-mono font-bold ${responseData.cashflow >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                              {responseData.cashflow >= 0 ? "+" : ""}{formatGBP(responseData.cashflow)}/mo
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Flip Panel */}
                {flip && (
                  <Card className="border-border shadow-md overflow-hidden">
                    <CardHeader className="bg-muted/30 border-b border-border pb-4">
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-lg">
                          <Hammer className="h-5 w-5 text-secondary" />
                          Flip Analysis
                        </CardTitle>
                        <Badge variant="outline" className={VERDICT_STYLES[flip.dealVerdict] ?? ""}>
                          {flip.dealVerdict} Deal
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-5 space-y-5">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
                          <Wallet className="h-3.5 w-3.5" /> Profit Breakdown
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <MetricCell label="Sale Price (GDV)" value={formatGBP(flip.gdv)} sub="Target exit price" />
                          <MetricCell label="Total All-In Costs" value={formatGBP(flip.totalCosts)} sub="Buy + refurb + all fees" />
                          <MetricCell label="Gross Profit" value={formatGBP(flip.grossProfit)} sub="Before finance costs" highlight={flip.grossProfit > 0 ? "positive" : "negative"} />
                        </div>
                      </div>
                      <Separator />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5">
                          <TrendingUp className="h-3.5 w-3.5" /> Net Returns
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <MetricCell label="Net Profit" value={formatGBP(flip.netProfit)} sub="After all costs incl. bridging" highlight={flip.netProfit > 0 ? "positive" : "negative"} large />
                          <MetricCell label="ROI" value={formatPercent(flip.roi)} sub="Return on capital deployed" highlight={flip.roi >= 15 ? "positive" : flip.roi >= 8 ? "neutral" : "negative"} large />
                          <MetricCell label="Bridging Cost" value={formatGBP(flip.bridgingCost)} sub="Finance cost during project" />
                        </div>
                      </div>
                      <div className="bg-muted/30 rounded-lg p-4 border border-border">
                        <div className="flex justify-between text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wider">
                          <span>Profit Margin</span>
                          <span>{flip.gdv > 0 ? ((flip.netProfit / flip.gdv) * 100).toFixed(1) : 0}% of sale price</span>
                        </div>
                        <div className="h-3 bg-muted rounded-full overflow-hidden">
                          <div className={`h-full rounded-full transition-all duration-700 ${flip.netProfit > 0 ? "bg-emerald-500" : "bg-red-500"}`}
                            style={{ width: `${Math.min(Math.abs(flip.netProfit / flip.gdv) * 100, 100)}%` }} />
                        </div>
                        <div className="flex justify-between text-xs text-muted-foreground mt-1.5">
                          <span>£0 profit</span>
                          <span className="font-mono font-medium">{formatGBP(flip.netProfit)} net</span>
                          <span>{formatGBP(flip.gdv)} GDV</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* BRRR Panel */}
                {brrr && (
                  <Card className="border-border shadow-md overflow-hidden">
                    <CardHeader className="bg-muted/30 border-b border-border pb-4">
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-lg">
                          <RefreshCw className="h-5 w-5 text-secondary" />
                          BRRR Calculator
                        </CardTitle>
                        <Badge variant="outline" className={VERDICT_STYLES[brrr.dealVerdict] ?? ""}>{brrr.dealVerdict} Deal</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-5 space-y-5">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5"><Wallet className="h-3.5 w-3.5" /> Capital Stack</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <MetricCell label="GDV" value={formatGBP(brrr.gdv)} sub="Post-refurb value" />
                          <MetricCell label="Total Money In" value={formatGBP(brrr.totalMoneyIn)} sub="Purchase + refurb + costs" />
                          <MetricCell label="Equity Created" value={formatGBP(brrr.equityCreated)} sub="GDV − buy − refurb" highlight={brrr.equityCreated > 0 ? "positive" : "negative"} />
                        </div>
                      </div>
                      <Separator />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5"><ArrowDownToLine className="h-3.5 w-3.5" /> Refinance at {brrr.refinanceLtv}% LTV</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <MetricCell label="Refinance Amount" value={formatGBP(brrr.refinanceAmount)} sub={`${brrr.refinanceLtv}% of GDV`} />
                          {brrr.moneyPulledOut > 0 ? (
                            <MetricCell label="Money Pulled Out" value={`+${formatGBP(brrr.moneyPulledOut)}`} sub="Capital recycled" highlight="positive" large />
                          ) : (
                            <MetricCell label="Money Left In" value={formatGBP(Math.max(brrr.moneyLeftIn, 0))} sub="Capital still tied up" highlight={brrr.moneyLeftIn < brrr.totalMoneyIn * 0.25 ? "positive" : "neutral"} large />
                          )}
                          <MetricCell label="New Mortgage" value={`${formatGBP(brrr.newMortgagePayment)}/mo`} sub="Payment on refinanced loan" />
                        </div>
                      </div>
                      <Separator />
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3 flex items-center gap-1.5"><TrendingUp className="h-3.5 w-3.5" /> Post-Refinance Returns</p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          <MetricCell label="Monthly Cashflow" value={`${brrr.cashflowAfterRefinance >= 0 ? "+" : ""}${formatGBP(brrr.cashflowAfterRefinance)}/mo`} sub="After refinanced mortgage" highlight={brrr.cashflowAfterRefinance >= 0 ? "positive" : "negative"} large />
                          <MetricCell label="Annual Cashflow" value={`${brrr.cashflowAfterRefinance >= 0 ? "+" : ""}${formatGBP(brrr.cashflowAfterRefinance * 12)}/yr`} sub="Gross annual return" highlight={brrr.cashflowAfterRefinance >= 0 ? "positive" : "negative"} />
                          <MetricCell label="ROI on Money Left In" value={brrr.roiOnMoneyLeftIn !== null && brrr.roiOnMoneyLeftIn !== undefined ? formatPercent(brrr.roiOnMoneyLeftIn) : brrr.moneyPulledOut > 0 ? "∞" : "N/A"} sub={brrr.moneyPulledOut > 0 ? "Infinite — nothing left in" : "Annual / money left in"} highlight={brrr.roiOnMoneyLeftIn !== null && brrr.roiOnMoneyLeftIn !== undefined && brrr.roiOnMoneyLeftIn > 8 ? "positive" : "neutral"} />
                        </div>
                      </div>
                      <div className="bg-muted/30 rounded-lg p-4 border border-border">
                        <div className="flex justify-between text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wider">
                          <span>Capital Recycled</span>
                          <span>{brrr.moneyPulledOut > 0 ? `${formatGBP(brrr.moneyPulledOut)} pulled out` : `${formatGBP(Math.max(brrr.moneyLeftIn, 0))} left in`}</span>
                        </div>
                        <div className="h-3 bg-muted rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-secondary transition-all duration-700" style={{ width: `${Math.min((brrr.refinanceAmount / brrr.totalMoneyIn) * 100, 100)}%` }} />
                        </div>
                        <div className="flex justify-between text-xs text-muted-foreground mt-1.5">
                          <span>£0</span>
                          <span className="text-secondary font-mono font-medium">{formatGBP(brrr.refinanceAmount)} refinanced</span>
                          <span>{formatGBP(brrr.totalMoneyIn)}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* AI Summary */}
                <Card className="border-border shadow-sm">
                  <CardHeader className="bg-muted/30 border-b border-border pb-4">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <BarChart2 className="h-5 w-5 text-secondary" />
                      Investment Summary
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-5">
                    <p className="text-muted-foreground leading-relaxed">{responseData.ai}</p>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* ── AI Intelligence panel ── */}
            {intelData && !isGettingIntel && activeTab === "intelligence" && (
              <IntelligencePanel intel={intelData} />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

/* ── Intelligence Panel ───────────────────────────────────────────────────── */
function IntelligencePanel({ intel }: { intel: IntelResponse }) {
  const verdictMatch = intel.investmentVerdict.match(/\b(Excellent|Strong|Good|Moderate|Weak)\b/i);
  const verdictWord = verdictMatch?.[1] ?? "";
  const verdictStyle = {
    Excellent: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
    Strong: "bg-emerald-400/10 text-emerald-500 border-emerald-400/30",
    Good: "bg-secondary/10 text-secondary border-secondary/30",
    Moderate: "bg-amber-500/10 text-amber-600 border-amber-500/30",
    Weak: "bg-red-500/10 text-red-600 border-red-500/30",
  }[verdictWord] ?? "bg-muted/10 text-muted-foreground border-border";

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-5">

      {/* Verdict header */}
      <Card className="border-border shadow-md overflow-hidden relative">
        <div className="absolute top-0 left-0 w-1 h-full bg-secondary" />
        <CardContent className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5" /> AI Area Verdict
              </p>
              {verdictWord && (
                <Badge variant="outline" className={`text-sm py-1 px-3 mb-3 ${verdictStyle}`}>{verdictWord} Location</Badge>
              )}
              <p className="text-muted-foreground leading-relaxed text-sm">{intel.investmentVerdict}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* EPC Data */}
      {intel.epc && (
        <Card className="border-border shadow-sm overflow-hidden">
          <CardHeader className="bg-muted/30 border-b border-border pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Thermometer className="h-4 w-4 text-secondary" /> EPC Record
            </CardTitle>
            {intel.epc.address && <CardDescription>{intel.epc.address}</CardDescription>}
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {intel.epc.epcRating && (
                <div className="flex flex-col items-center gap-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Current EPC</p>
                  <div className={`w-12 h-12 rounded-lg flex items-center justify-center text-2xl font-black ${EPC_COLOURS[intel.epc.epcRating] ?? "bg-muted text-foreground"}`}>
                    {intel.epc.epcRating}
                  </div>
                </div>
              )}
              {intel.epc.potentialRating && (
                <div className="flex flex-col items-center gap-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Potential</p>
                  <div className={`w-12 h-12 rounded-lg flex items-center justify-center text-2xl font-black border-2 border-dashed ${EPC_COLOURS[intel.epc.potentialRating] ?? "bg-muted text-foreground"}`}>
                    {intel.epc.potentialRating}
                  </div>
                </div>
              )}
              {intel.epc.floorArea && (
                <div className="bg-muted/30 rounded-lg p-3 border border-border text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Floor Area</p>
                  <p className="text-xl font-mono font-bold text-foreground">{intel.epc.floorArea} m²</p>
                </div>
              )}
              {intel.epc.constructionAge && (
                <div className="bg-muted/30 rounded-lg p-3 border border-border text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Built</p>
                  <p className="text-sm font-semibold text-foreground">{intel.epc.constructionAge}</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Positives & Risks */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {intel.positiveFactors.length > 0 && (
          <Card className="border-emerald-500/20 shadow-sm">
            <CardHeader className="bg-emerald-500/5 border-b border-emerald-500/20 pb-3">
              <CardTitle className="flex items-center gap-2 text-sm text-emerald-600">
                <CheckCircle className="h-4 w-4" /> Positive Factors
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <ul className="space-y-2">
                {intel.positiveFactors.map((f, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Zap className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        {intel.riskFactors.length > 0 && (
          <Card className="border-amber-500/20 shadow-sm">
            <CardHeader className="bg-amber-500/5 border-b border-amber-500/20 pb-3">
              <CardTitle className="flex items-center gap-2 text-sm text-amber-600">
                <AlertTriangle className="h-4 w-4" /> Risk Factors
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <ul className="space-y-2">
                {intel.riskFactors.map((f, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <TrendingDown className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Area overview */}
      <IntelSection icon={<MapPin className="h-4 w-4 text-secondary" />} title="Area & Neighbourhood" content={intel.areaOverview} />

      {/* Capital appreciation */}
      <IntelSection icon={<TrendingUp className="h-4 w-4 text-secondary" />} title="Capital Appreciation" content={intel.capitalAppreciation} />

      {/* Tenant demand */}
      <IntelSection icon={<Building className="h-4 w-4 text-secondary" />} title="Tenant Demand & Occupancy" content={intel.tenantDemand} />

      {/* Amenities */}
      <IntelSection icon={<TreePine className="h-4 w-4 text-secondary" />} title="Local Amenities & Transport" content={intel.localAmenities} icon2={<Train className="h-4 w-4 text-secondary" />} />

      {/* Planning */}
      <IntelSection icon={<FileText className="h-4 w-4 text-secondary" />} title="Planning & Development" content={intel.planningAndDevelopment} />

      <p className="text-xs text-muted-foreground text-center pb-2">
        AI analysis is indicative only. Always conduct your own due diligence before investing.
      </p>
    </div>
  );
}

function IntelSection({
  icon, title, content, icon2,
}: {
  icon: React.ReactNode;
  title: string;
  content: string;
  icon2?: React.ReactNode;
}) {
  return (
    <Card className="border-border shadow-sm">
      <CardHeader className="bg-muted/30 border-b border-border pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}{icon2}{title}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4">
        <div className="space-y-3">
          {content.split(/\n\n+/).map((para, i) => (
            <p key={i} className="text-muted-foreground leading-relaxed text-sm">{para.trim()}</p>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function LoadingCard({ message, sub, icon }: { message: string; sub: string; icon?: React.ReactNode }) {
  return (
    <div className="h-full min-h-[400px] flex flex-col items-center justify-center border border-border rounded-xl bg-card shadow-sm text-center p-8 space-y-6">
      {icon ?? <Loader2 className="h-12 w-12 text-secondary animate-spin" />}
      <div className="space-y-2">
        <h2 className="text-xl font-bold text-foreground">{message}</h2>
        <p className="text-muted-foreground font-mono text-sm animate-pulse">{sub}</p>
      </div>
    </div>
  );
}

/* ── Shared metric cell ────────────────────────────────────────────────────── */
function MetricCell({
  label, value, sub, highlight = "neutral", large = false,
}: {
  label: string;
  value: string;
  sub?: string;
  highlight?: "positive" | "negative" | "neutral";
  large?: boolean;
}) {
  const valueColour =
    highlight === "positive" ? "text-emerald-600" :
    highlight === "negative" ? "text-red-500" :
    "text-foreground";

  return (
    <div className="bg-muted/30 rounded-lg p-3 border border-border">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">{label}</p>
      <p className={`font-mono font-bold ${large ? "text-xl" : "text-lg"} ${valueColour}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

const EPC_COLOURS: Record<string, string> = {
  A: "bg-emerald-600 text-white",
  B: "bg-emerald-500 text-white",
  C: "bg-lime-500 text-white",
  D: "bg-yellow-500 text-white",
  E: "bg-orange-500 text-white",
  F: "bg-red-500 text-white",
  G: "bg-red-700 text-white",
};
