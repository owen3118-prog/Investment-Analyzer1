import { useState } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useAnalyseProperty } from "@workspace/api-client-react";
import type { AnalyseRequest } from "@workspace/api-client-react";
import { formatGBP, formatPercent, getScoreColor, getScoreBg } from "@/lib/format";
import AppHeader from "@/components/AppHeader";
import {
  Loader2,
  Plus,
  X,
  Trophy,
  TrendingUp,
  PiggyBank,
  Building,
  Calculator,
  MapPin,
  BarChart3,
  ArrowUpDown,
} from "lucide-react";

const formSchema = z.object({
  address: z.string().min(5, "Address is required"),
  purchasePrice: z.coerce.number().min(1, "Required"),
  rentalIncome: z.coerce.number().min(1, "Required"),
  propertyType: z.string().optional(),
  bedrooms: z.coerce.number().min(0).optional(),
  renovationCost: z.coerce.number().min(0).optional(),
  mortgageRate: z.coerce.number().min(0).optional(),
  depositPercent: z.coerce.number().min(0).max(100).optional(),
});

type FormValues = z.infer<typeof formSchema>;

type AnalysedProperty = {
  id: string;
  request: AnalyseRequest;
  result: {
    score: number;
    yield: number;
    strategy: string;
    ai: string;
    cashflow?: number;
    roi?: number;
  };
};

type SortKey = "score" | "yield" | "cashflow" | "roi";

const RANK_STYLES = [
  "bg-amber-400 text-amber-900",
  "bg-slate-300 text-slate-800",
  "bg-orange-300 text-orange-900",
];

const STRATEGY_COLORS: Record<string, string> = {
  BRRR: "bg-violet-500/10 text-violet-600 border-violet-500/20",
  "Buy-to-Let": "bg-secondary/10 text-secondary border-secondary/20",
  HMO: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  "Capital Growth": "bg-blue-500/10 text-blue-600 border-blue-500/20",
};

export default function Compare() {
  const [properties, setProperties] = useState<AnalysedProperty[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>("score");
  const { mutate, isPending } = useAnalyseProperty();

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
    },
  });

  function onSubmit(values: FormValues) {
    const data: AnalyseRequest = {
      address: values.address,
      purchasePrice: values.purchasePrice,
      rentalIncome: values.rentalIncome,
      propertyType: values.propertyType,
      bedrooms: values.bedrooms,
      renovationCost: values.renovationCost,
      mortgageRate: values.mortgageRate,
      depositPercent: values.depositPercent,
    };

    mutate(
      { data },
      {
        onSuccess: (result) => {
          setProperties((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              request: data,
              result,
            },
          ]);
          form.reset({
            address: "",
            purchasePrice: 0,
            rentalIncome: 0,
            propertyType: "terraced",
            bedrooms: 3,
            renovationCost: 0,
            mortgageRate: 5.5,
            depositPercent: 25,
          });
        },
      }
    );
  }

  function removeProperty(id: string) {
    setProperties((prev) => prev.filter((p) => p.id !== id));
  }

  const sorted = [...properties].sort((a, b) => {
    const av = sortKey === "cashflow" || sortKey === "roi" ? (a.result[sortKey] ?? -Infinity) : a.result[sortKey];
    const bv = sortKey === "cashflow" || sortKey === "roi" ? (b.result[sortKey] ?? -Infinity) : b.result[sortKey];
    return bv - av;
  });

  const bestScore = sorted.length > 0 ? Math.max(...properties.map((p) => p.result.score)) : null;
  const bestYield = sorted.length > 0 ? Math.max(...properties.map((p) => p.result.yield)) : null;
  const bestCashflow = sorted.length > 0 ? Math.max(...properties.map((p) => p.result.cashflow ?? -Infinity)) : null;
  const bestRoi = sorted.length > 0 ? Math.max(...properties.map((p) => p.result.roi ?? -Infinity)) : null;

  const isBest = (p: AnalysedProperty, key: SortKey) => {
    if (key === "score") return p.result.score === bestScore;
    if (key === "yield") return p.result.yield === bestYield;
    if (key === "cashflow") return (p.result.cashflow ?? -Infinity) === bestCashflow;
    if (key === "roi") return (p.result.roi ?? -Infinity) === bestRoi;
    return false;
  };

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />

      <main className="container mx-auto max-w-7xl px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

          {/* Form panel */}
          <div className="lg:col-span-4 xl:col-span-3">
            <Card className="border-border shadow-sm sticky top-24">
              <CardHeader className="bg-muted/30 border-b border-border pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Plus className="h-4 w-4 text-secondary" />
                  Add Property
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-5">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">

                    <div className="space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <MapPin className="h-3 w-3" /> Property
                      </p>
                      <FormField
                        control={form.control}
                        name="address"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">Address</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. 14 Chapel St, M3 5DQ" {...field} className="text-sm" />
                            </FormControl>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <FormField
                          control={form.control}
                          name="propertyType"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Type</FormLabel>
                              <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                  <SelectTrigger className="text-sm">
                                    <SelectValue />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="terraced">Terraced</SelectItem>
                                  <SelectItem value="semi-detached">Semi-Det.</SelectItem>
                                  <SelectItem value="detached">Detached</SelectItem>
                                  <SelectItem value="flat">Flat</SelectItem>
                                  <SelectItem value="hmo">HMO</SelectItem>
                                </SelectContent>
                              </Select>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="bedrooms"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Beds</FormLabel>
                              <FormControl>
                                <Input type="number" min={0} {...field} className="text-sm" />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <PiggyBank className="h-3 w-3" /> Financials
                      </p>
                      <FormField
                        control={form.control}
                        name="purchasePrice"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs">Purchase Price</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <span className="absolute left-3 top-2 text-muted-foreground text-sm">£</span>
                                <Input type="number" className="pl-7 font-mono text-sm" min={0} {...field} />
                              </div>
                            </FormControl>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />
                      <div className="grid grid-cols-2 gap-3">
                        <FormField
                          control={form.control}
                          name="rentalIncome"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Monthly Rent</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <span className="absolute left-3 top-2 text-muted-foreground text-sm">£</span>
                                  <Input type="number" className="pl-7 font-mono text-sm" min={0} {...field} />
                                </div>
                              </FormControl>
                              <FormMessage className="text-xs" />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="renovationCost"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Refurb</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <span className="absolute left-3 top-2 text-muted-foreground text-sm">£</span>
                                  <Input type="number" className="pl-7 font-mono text-sm" min={0} {...field} />
                                </div>
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                        <Building className="h-3 w-3" /> Financing
                      </p>
                      <div className="grid grid-cols-2 gap-3">
                        <FormField
                          control={form.control}
                          name="depositPercent"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Deposit %</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <Input type="number" className="pr-7 font-mono text-sm" min={0} max={100} step={0.1} {...field} />
                                  <span className="absolute right-3 top-2 text-muted-foreground text-sm">%</span>
                                </div>
                              </FormControl>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="mortgageRate"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Rate %</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <Input type="number" className="pr-7 font-mono text-sm" min={0} step={0.01} {...field} />
                                  <span className="absolute right-3 top-2 text-muted-foreground text-sm">%</span>
                                </div>
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      className="w-full font-semibold h-10 mt-2"
                      disabled={isPending || properties.length >= 6}
                    >
                      {isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Analysing...
                        </>
                      ) : properties.length >= 6 ? (
                        "Max 6 properties"
                      ) : (
                        <>
                          <Plus className="mr-2 h-4 w-4" />
                          Add to Comparison
                        </>
                      )}
                    </Button>

                    {properties.length > 0 && (
                      <p className="text-center text-xs text-muted-foreground">
                        {properties.length} / 6 properties added
                      </p>
                    )}
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>

          {/* Results panel */}
          <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-6">

            {properties.length === 0 && !isPending && (
              <div className="flex-1 min-h-[400px] flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl bg-muted/10 text-center p-8">
                <div className="bg-muted p-4 rounded-full mb-4">
                  <BarChart3 className="h-8 w-8 text-muted-foreground" />
                </div>
                <h2 className="text-xl font-bold text-foreground mb-2">No properties yet</h2>
                <p className="text-muted-foreground max-w-md">
                  Add up to 6 properties using the form. They will be ranked side-by-side so you can instantly spot the best deal.
                </p>
              </div>
            )}

            {properties.length > 0 && (
              <>
                {/* Sort controls */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <ArrowUpDown className="h-3.5 w-3.5" /> Sort by
                  </span>
                  {(["score", "yield", "cashflow", "roi"] as SortKey[]).map((key) => (
                    <button
                      key={key}
                      onClick={() => setSortKey(key)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors capitalize ${
                        sortKey === key
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-card text-muted-foreground border-border hover:text-foreground"
                      }`}
                    >
                      {key === "roi" ? "ROI" : key === "cashflow" ? "Cashflow" : key.charAt(0).toUpperCase() + key.slice(1)}
                    </button>
                  ))}
                </div>

                {/* Property cards ranked */}
                <div className="space-y-4">
                  {sorted.map((property, rank) => {
                    const r = property.result;
                    const req = property.request;
                    const rankStyle = RANK_STYLES[rank] ?? "bg-muted text-muted-foreground";
                    const strategyStyle = STRATEGY_COLORS[r.strategy] ?? "bg-muted text-muted-foreground border-muted";

                    return (
                      <div
                        key={property.id}
                        className="animate-in fade-in slide-in-from-bottom-2 duration-300"
                      >
                        <Card className="border-border shadow-sm overflow-hidden">
                          <div className="flex items-stretch">
                            {/* Rank badge */}
                            <div className={`flex items-center justify-center w-12 shrink-0 ${rankStyle}`}>
                              <span className="font-bold text-lg">#{rank + 1}</span>
                            </div>

                            <CardContent className="flex-1 p-5">
                              <div className="flex items-start justify-between gap-4 mb-4">
                                <div className="min-w-0">
                                  <p className="font-semibold text-foreground truncate">{req.address}</p>
                                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                                    <span className="text-xs text-muted-foreground font-mono">
                                      {formatGBP(req.purchasePrice)} purchase
                                    </span>
                                    <span className="text-muted-foreground text-xs">·</span>
                                    <span className="text-xs text-muted-foreground font-mono">
                                      {formatGBP(req.rentalIncome)}/mo rent
                                    </span>
                                    {req.bedrooms && (
                                      <>
                                        <span className="text-muted-foreground text-xs">·</span>
                                        <span className="text-xs text-muted-foreground">{req.bedrooms} bed</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <Badge variant="outline" className={`text-xs ${strategyStyle}`}>
                                    {r.strategy}
                                  </Badge>
                                  <button
                                    onClick={() => removeProperty(property.id)}
                                    className="text-muted-foreground hover:text-destructive transition-colors p-1 rounded"
                                    title="Remove property"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                {/* Score */}
                                <div className={`p-3 rounded-lg border ${isBest(property, "score") ? "bg-primary/5 border-primary/20" : "bg-muted/30 border-border"}`}>
                                  <div className="flex items-center gap-1 mb-1">
                                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Score</p>
                                    {isBest(property, "score") && <Trophy className="h-3 w-3 text-amber-500" />}
                                  </div>
                                  <div className="flex items-end gap-1">
                                    <span className={`text-2xl font-mono font-bold ${getScoreColor(r.score)}`}>{r.score}</span>
                                    <span className="text-muted-foreground text-sm mb-0.5">/100</span>
                                  </div>
                                  <div className="mt-2 h-1.5 bg-muted rounded-full overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${getScoreBg(r.score)} transition-all duration-700`}
                                      style={{ width: `${r.score}%` }}
                                    />
                                  </div>
                                </div>

                                {/* Yield */}
                                <div className={`p-3 rounded-lg border ${isBest(property, "yield") ? "bg-primary/5 border-primary/20" : "bg-muted/30 border-border"}`}>
                                  <div className="flex items-center gap-1 mb-1">
                                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Yield</p>
                                    {isBest(property, "yield") && <Trophy className="h-3 w-3 text-amber-500" />}
                                  </div>
                                  <span className="text-2xl font-mono font-bold text-foreground">{formatPercent(r.yield)}</span>
                                </div>

                                {/* Cashflow */}
                                <div className={`p-3 rounded-lg border ${isBest(property, "cashflow") ? "bg-primary/5 border-primary/20" : "bg-muted/30 border-border"}`}>
                                  <div className="flex items-center gap-1 mb-1">
                                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Cashflow</p>
                                    {isBest(property, "cashflow") && <Trophy className="h-3 w-3 text-amber-500" />}
                                  </div>
                                  {r.cashflow !== undefined ? (
                                    <span className={`text-2xl font-mono font-bold ${r.cashflow >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                                      {r.cashflow >= 0 ? "+" : ""}{formatGBP(r.cashflow)}/mo
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">N/A</span>
                                  )}
                                </div>

                                {/* ROI */}
                                <div className={`p-3 rounded-lg border ${isBest(property, "roi") ? "bg-primary/5 border-primary/20" : "bg-muted/30 border-border"}`}>
                                  <div className="flex items-center gap-1 mb-1">
                                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">ROI</p>
                                    {isBest(property, "roi") && <Trophy className="h-3 w-3 text-amber-500" />}
                                  </div>
                                  {r.roi !== undefined ? (
                                    <span className="text-2xl font-mono font-bold text-foreground">{formatPercent(r.roi)}</span>
                                  ) : (
                                    <span className="text-muted-foreground">N/A</span>
                                  )}
                                </div>
                              </div>

                              {/* AI summary */}
                              <p className="mt-4 text-sm text-muted-foreground leading-relaxed border-t border-border pt-3">
                                {r.ai}
                              </p>
                            </CardContent>
                          </div>
                        </Card>
                      </div>
                    );
                  })}
                </div>

                {/* Summary row when 2+ properties */}
                {properties.length >= 2 && (
                  <Card className="border-border shadow-sm bg-muted/20">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-secondary" />
                        Best-in-Class Summary
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                        {[
                          { key: "score" as SortKey, label: "Highest Score", format: (p: AnalysedProperty) => `${p.result.score}/100` },
                          { key: "yield" as SortKey, label: "Best Yield", format: (p: AnalysedProperty) => formatPercent(p.result.yield) },
                          { key: "cashflow" as SortKey, label: "Best Cashflow", format: (p: AnalysedProperty) => p.result.cashflow !== undefined ? `${p.result.cashflow >= 0 ? "+" : ""}${formatGBP(p.result.cashflow)}/mo` : "N/A" },
                          { key: "roi" as SortKey, label: "Best ROI", format: (p: AnalysedProperty) => p.result.roi !== undefined ? formatPercent(p.result.roi) : "N/A" },
                        ].map(({ key, label, format }) => {
                          const winner = [...properties].sort((a, b) => {
                            const av = key === "cashflow" || key === "roi" ? (a.result[key] ?? -Infinity) : a.result[key];
                            const bv = key === "cashflow" || key === "roi" ? (b.result[key] ?? -Infinity) : b.result[key];
                            return bv - av;
                          })[0];
                          return (
                            <div key={key} className="space-y-0.5">
                              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
                              <p className="font-mono font-bold text-foreground">{format(winner)}</p>
                              <p className="text-xs text-muted-foreground truncate">{winner.request.address}</p>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
