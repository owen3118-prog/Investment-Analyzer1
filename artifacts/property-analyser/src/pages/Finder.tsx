import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useFindProperties } from "@workspace/api-client-react";
import type { FoundProperty } from "@workspace/api-client-react";
import AppHeader from "@/components/AppHeader";
import { formatGBP, formatPercent, getScoreColor } from "@/lib/format";
import {
  Loader2, Search, MapPin, TrendingDown, Zap, Building, Home,
  Hammer, RefreshCw, Star, ArrowDown, Clock, BarChart2, Lightbulb,
} from "lucide-react";

const formSchema = z.object({
  location: z.string().min(2, "Location is required"),
  radiusMiles: z.coerce.number().min(0.25).max(20).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  minBedrooms: z.coerce.number().min(0).optional(),
  maxBedrooms: z.coerce.number().min(0).optional(),
  strategy: z.enum(["rental", "flip", "brrr", "hmo", "residential"]).optional(),
  minYield: z.coerce.number().min(0).optional(),
  maxDaysListed: z.coerce.number().min(0).optional(),
  keywords: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

const STRATEGY_LABELS: Record<string, string> = {
  rental: "Buy-to-Let",
  flip: "Flip",
  brrr: "BRRR",
  hmo: "HMO",
  residential: "Residential",
};

const STRATEGY_ICONS: Record<string, React.ReactNode> = {
  rental: <Building className="h-3 w-3" />,
  flip: <Hammer className="h-3 w-3" />,
  brrr: <RefreshCw className="h-3 w-3" />,
  hmo: <Building className="h-3 w-3" />,
  residential: <Home className="h-3 w-3" />,
};

function DealScoreRing({ score }: { score: number }) {
  const colour = score >= 75 ? "text-emerald-500" : score >= 55 ? "text-amber-500" : "text-red-500";
  return (
    <div className={`text-center ${colour}`}>
      <div className="text-2xl font-mono font-black leading-none">{score}</div>
      <div className="text-xs text-muted-foreground font-medium">score</div>
    </div>
  );
}

function PropertyCard({ prop }: { prop: FoundProperty }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Card className="border-border shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-start gap-2 flex-wrap mb-1">
              <MapPin className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
              <p className="text-sm font-semibold text-foreground leading-snug">{prop.address}</p>
            </div>
            <div className="flex items-center gap-2 flex-wrap mt-1.5">
              <span className="text-lg font-mono font-bold text-foreground">{formatGBP(prop.price)}</span>
              <Badge variant="outline" className="text-xs">{prop.bedrooms}bd {prop.propertyType}</Badge>
              <Badge variant="outline" className={`text-xs flex items-center gap-1 ${prop.priceReduced ? "bg-emerald-50 text-emerald-700 border-emerald-200" : ""}`}>
                {prop.priceReduced && <ArrowDown className="h-3 w-3" />}
                {prop.priceReduced ? `Reduced ${formatGBP(prop.priceReduction ?? 0)}` : prop.listingSource}
              </Badge>
              {prop.daysListed !== undefined && (
                <Badge variant="outline" className={`text-xs flex items-center gap-1 ${prop.daysListed > 60 ? "bg-amber-50 text-amber-700 border-amber-200" : ""}`}>
                  <Clock className="h-3 w-3" />{prop.daysListed}d listed
                </Badge>
              )}
            </div>
          </div>
          <div className="flex flex-col items-center gap-2 shrink-0">
            <DealScoreRing score={prop.dealScore} />
            <Badge variant="outline" className="text-xs flex items-center gap-1">
              {STRATEGY_ICONS[prop.potentialStrategy]}
              {STRATEGY_LABELS[prop.potentialStrategy] ?? prop.potentialStrategy}
            </Badge>
          </div>
        </div>

        {prop.estimatedRent && prop.estimatedYield && (
          <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-border/50">
            <div>
              <p className="text-xs text-muted-foreground">Est. Monthly Rent</p>
              <p className="text-sm font-mono font-bold text-emerald-600">{formatGBP(prop.estimatedRent)}/mo</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Est. Gross Yield</p>
              <p className={`text-sm font-mono font-bold ${getScoreColor(prop.estimatedYield * 10)}`}>{formatPercent(prop.estimatedYield)}</p>
            </div>
          </div>
        )}

        <button
          onClick={() => setExpanded(!expanded)}
          className="w-full text-left mt-3 pt-3 border-t border-border/50 flex items-center gap-1.5 text-xs text-secondary font-medium hover:text-secondary/80"
        >
          <Zap className="h-3.5 w-3.5" />
          {expanded ? "Hide" : "Show"} opportunity analysis
        </button>

        {expanded && (
          <div className="mt-2 p-3 bg-muted/30 rounded-lg border border-border/50">
            <p className="text-xs text-muted-foreground leading-relaxed">{prop.whyInteresting}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function FinderPage() {
  const { mutate, isPending, data } = useFindProperties();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      location: "", radiusMiles: 1, maxPrice: 0, minBedrooms: 2,
      maxBedrooms: 5, strategy: "rental", minYield: 0, maxDaysListed: 0, keywords: "",
    },
  });

  function onSubmit(values: FormValues) {
    mutate({
      data: {
        location: values.location,
        radiusMiles: values.radiusMiles,
        maxPrice: values.maxPrice && values.maxPrice > 0 ? values.maxPrice : undefined,
        minBedrooms: values.minBedrooms && values.minBedrooms > 0 ? values.minBedrooms : undefined,
        maxBedrooms: values.maxBedrooms && values.maxBedrooms > 0 ? values.maxBedrooms : undefined,
        strategy: values.strategy as "rental" | "flip" | "brrr" | "hmo" | "residential" | undefined,
        minYield: values.minYield && values.minYield > 0 ? values.minYield : undefined,
        maxDaysListed: values.maxDaysListed && values.maxDaysListed > 0 ? values.maxDaysListed : undefined,
        keywords: values.keywords || undefined,
      },
    });
  }

  const sorted = data?.properties?.slice().sort((a, b) => b.dealScore - a.dealScore) ?? [];

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container mx-auto max-w-7xl px-4 py-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Search className="h-6 w-6 text-secondary" /> AI Property Finder
          </h2>
          <p className="text-muted-foreground mt-1">AI searches all online listings for investment opportunities matching your criteria</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Search form */}
          <div className="lg:col-span-4">
            <Card className="border-border shadow-sm sticky top-24">
              <CardHeader className="bg-muted/30 border-b border-border pb-4">
                <CardTitle className="text-base flex items-center gap-2"><Search className="h-4 w-4 text-secondary" />Search Criteria</CardTitle>
                <CardDescription>AI will find properties matching these parameters</CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField control={form.control} name="location" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Location / Postcode Area <span className="text-red-500">*</span></FormLabel>
                        <FormControl><Input placeholder="e.g. Manchester, M14, Leeds LS6..." {...field} /></FormControl>
                      </FormItem>
                    )} />

                    <div className="grid grid-cols-2 gap-3">
                      <FormField control={form.control} name="radiusMiles" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Radius (mi)</FormLabel>
                          <FormControl><Input type="number" step={0.25} min={0.25} max={20} {...field} /></FormControl>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="strategy" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Strategy</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent>
                              <SelectItem value="rental">Buy-to-Let</SelectItem>
                              <SelectItem value="hmo">HMO</SelectItem>
                              <SelectItem value="brrr">BRRR</SelectItem>
                              <SelectItem value="flip">Flip</SelectItem>
                              <SelectItem value="residential">Residential</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormItem>
                      )} />
                    </div>

                    <FormField control={form.control} name="maxPrice" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Max Price</FormLabel>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                          <FormControl><Input type="number" className="pl-8 font-mono" placeholder="No limit" min={0} {...field} /></FormControl>
                        </div>
                      </FormItem>
                    )} />

                    <div className="grid grid-cols-2 gap-3">
                      <FormField control={form.control} name="minBedrooms" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Min Beds</FormLabel>
                          <FormControl><Input type="number" min={0} {...field} /></FormControl>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="maxBedrooms" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Max Beds</FormLabel>
                          <FormControl><Input type="number" min={0} {...field} /></FormControl>
                        </FormItem>
                      )} />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <FormField control={form.control} name="minYield" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Min Yield %</FormLabel>
                          <div className="relative">
                            <FormControl><Input type="number" step={0.1} min={0} className="pr-7" {...field} /></FormControl>
                            <span className="absolute right-3 top-2.5 text-muted-foreground text-sm">%</span>
                          </div>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="maxDaysListed" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Listed within</FormLabel>
                          <div className="relative">
                            <FormControl><Input type="number" min={0} className="pr-8" placeholder="Any" {...field} /></FormControl>
                            <span className="absolute right-3 top-2.5 text-muted-foreground text-sm">d</span>
                          </div>
                        </FormItem>
                      )} />
                    </div>

                    <FormField control={form.control} name="keywords" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Keywords / Notes</FormLabel>
                        <FormControl><Input placeholder="e.g. needs work, motivated seller, corner plot..." {...field} /></FormControl>
                      </FormItem>
                    )} />

                    <Button type="submit" className="w-full font-semibold h-11" disabled={isPending}>
                      {isPending
                        ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Searching listings...</>
                        : <><Search className="mr-2 h-4 w-4" />Find Properties</>}
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>

          {/* Results */}
          <div className="lg:col-span-8 space-y-5">
            {!data && !isPending && (
              <div className="min-h-[400px] flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl bg-muted/10 text-center p-8">
                <div className="bg-muted p-4 rounded-full mb-4"><Search className="h-8 w-8 text-muted-foreground" /></div>
                <h2 className="text-xl font-bold mb-2">Find overlooked opportunities</h2>
                <p className="text-muted-foreground max-w-sm text-sm">Enter a location and criteria. The AI will search Rightmove, Zoopla, and OnTheMarket to surface properties that are newly listed, price-reduced, or may have been overlooked by other investors.</p>
              </div>
            )}

            {isPending && (
              <div className="min-h-[400px] flex flex-col items-center justify-center border border-border rounded-xl bg-card shadow-sm p-8 text-center space-y-4">
                <Search className="h-12 w-12 text-secondary animate-pulse" />
                <div>
                  <h2 className="text-xl font-bold">Searching listings...</h2>
                  <p className="text-muted-foreground font-mono text-sm animate-pulse mt-1">Analysing {form.watch("location")} for investment opportunities</p>
                </div>
              </div>
            )}

            {data && !isPending && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-5">
                {/* Summary cards */}
                <div className="grid grid-cols-3 gap-3">
                  <Card className="border-border shadow-sm">
                    <CardContent className="p-3 text-center">
                      <p className="text-2xl font-mono font-bold text-foreground">{sorted.length}</p>
                      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Properties Found</p>
                    </CardContent>
                  </Card>
                  <Card className="border-border shadow-sm">
                    <CardContent className="p-3 text-center">
                      <p className="text-2xl font-mono font-bold text-emerald-600">{sorted.filter(p => p.priceReduced).length}</p>
                      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Price Reduced</p>
                    </CardContent>
                  </Card>
                  <Card className="border-border shadow-sm">
                    <CardContent className="p-3 text-center">
                      <p className="text-2xl font-mono font-bold text-secondary">{sorted.length > 0 ? Math.round(sorted.reduce((a, b) => a + b.dealScore, 0) / sorted.length) : 0}</p>
                      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">Avg Deal Score</p>
                    </CardContent>
                  </Card>
                </div>

                {/* Market insight */}
                {data.marketInsight && (
                  <Card className="border-border shadow-sm">
                    <CardHeader className="bg-muted/30 border-b border-border pb-3">
                      <CardTitle className="text-sm flex items-center gap-2"><BarChart2 className="h-4 w-4 text-secondary" />Market Conditions — {form.watch("location")}</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-4">
                      <div className="space-y-3">
                        {data.marketInsight.split(/\n\n+/).map((p, i) => (
                          <p key={i} className="text-sm text-muted-foreground leading-relaxed">{p.trim()}</p>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Search summary */}
                {data.searchSummary && (
                  <Card className="border-secondary/20 shadow-sm">
                    <CardHeader className="bg-secondary/5 border-b border-secondary/20 pb-3">
                      <CardTitle className="text-sm flex items-center gap-2 text-secondary"><Lightbulb className="h-4 w-4" />AI Search Summary</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-4">
                      <div className="space-y-2">
                        {data.searchSummary.split(/\n\n+/).map((p, i) => (
                          <p key={i} className="text-sm text-muted-foreground leading-relaxed">{p.trim()}</p>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Property cards sorted by deal score */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-semibold text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      <Star className="h-4 w-4 text-secondary" />Properties — sorted by Deal Score
                    </h3>
                    {sorted.some(p => p.priceReduced) && (
                      <Badge variant="outline" className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200 flex items-center gap-1">
                        <TrendingDown className="h-3 w-3" />Price reductions highlighted
                      </Badge>
                    )}
                  </div>
                  <div className="space-y-3">
                    {sorted.map((prop, i) => <PropertyCard key={i} prop={prop} />)}
                  </div>
                </div>

                <p className="text-xs text-muted-foreground text-center pb-2">
                  AI-generated property suggestions are indicative. Always verify on Rightmove/Zoopla and conduct full due diligence before acting.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
