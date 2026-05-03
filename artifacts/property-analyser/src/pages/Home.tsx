import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useAnalyseProperty } from "@workspace/api-client-react";
import { Loader2, TrendingUp, Building, MapPin, Calculator, PiggyBank, Target } from "lucide-react";
import { AnalyseRequest, AnalyseResponse } from "@workspace/api-client-react/src/generated/api.schemas";
import { Badge } from "@/components/ui/badge";

const formSchema = z.object({
  address: z.string().min(5, "Address is required"),
  purchasePrice: z.coerce.number().min(1, "Purchase price must be greater than 0"),
  rentalIncome: z.coerce.number().min(1, "Rental income must be greater than 0"),
  propertyType: z.string().optional(),
  bedrooms: z.coerce.number().min(0).optional(),
  renovationCost: z.coerce.number().min(0).optional(),
  mortgageRate: z.coerce.number().min(0).optional(),
  depositPercent: z.coerce.number().min(0).max(100).optional(),
});

type FormValues = z.infer<typeof formSchema>;

export default function Home() {
  const { mutate, isPending, data: responseData } = useAnalyseProperty();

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
    
    mutate({ data });
  }

  // Format currency
  const formatGBP = (amount: number) => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(amount);
  };

  // Format percentage
  const formatPercent = (percent: number) => {
    return new Intl.NumberFormat('en-GB', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(percent / 100);
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-emerald-500";
    if (score >= 60) return "text-amber-500";
    return "text-red-500";
  };

  const renderGauge = (score: number) => {
    const percentage = Math.min(Math.max(score, 0), 100);
    const colorClass = score >= 80 ? 'bg-emerald-500' : score >= 60 ? 'bg-amber-500' : 'bg-red-500';
    
    return (
      <div className="w-full flex flex-col items-center gap-2">
        <div className="relative w-48 h-24 overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-full border-b-0 border-[16px] border-muted rounded-t-full"></div>
          <div 
            className={`absolute top-0 left-0 w-full h-full border-b-0 border-[16px] border-transparent border-t-${colorClass.replace('bg-', '')} border-l-${colorClass.replace('bg-', '')} rounded-t-full origin-bottom`}
            style={{ 
              borderColor: 'currentColor', 
              color: score >= 80 ? '#10b981' : score >= 60 ? '#f59e0b' : '#ef4444',
              transform: `rotate(${percentage * 1.8 - 180}deg)`,
              transition: 'transform 1s cubic-bezier(0.22, 1, 0.36, 1)'
            }}
          ></div>
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-8 bg-background rounded-full border-4 border-muted"></div>
        </div>
        <div className="text-center">
          <span className={`text-5xl font-mono font-bold tracking-tighter ${getScoreColor(score)}`}>{score}</span>
          <span className="text-muted-foreground ml-1">/100</span>
        </div>
        <p className="text-sm font-medium text-muted-foreground uppercase tracking-widest">Investment Score</p>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container mx-auto max-w-7xl px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-primary text-primary-foreground p-2 rounded-md">
              <TrendingUp className="h-5 w-5" />
            </div>
            <h1 className="font-bold text-xl tracking-tight text-primary">PropAnalyser</h1>
          </div>
          <div className="text-sm font-mono text-muted-foreground">
            UK Market Data
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-7xl px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-6">
            <Card className="border-border shadow-sm">
              <CardHeader className="bg-muted/30 border-b border-border pb-4">
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Calculator className="h-5 w-5 text-secondary" />
                  Deal Parameters
                </CardTitle>
                <CardDescription>Enter the property financials below</CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                    
                    <div className="space-y-4">
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <MapPin className="h-4 w-4" /> Core Info
                      </h3>
                      
                      <FormField
                        control={form.control}
                        name="address"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Property Address</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. 123 High Street, M1 1AA" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="propertyType"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Type</FormLabel>
                              <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <FormControl>
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select type" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="terraced">Terraced</SelectItem>
                                  <SelectItem value="semi-detached">Semi-Detached</SelectItem>
                                  <SelectItem value="detached">Detached</SelectItem>
                                  <SelectItem value="flat">Flat / Apartment</SelectItem>
                                  <SelectItem value="hmo">HMO</SelectItem>
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="bedrooms"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Bedrooms</FormLabel>
                              <FormControl>
                                <Input type="number" min={0} {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-4">
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <PiggyBank className="h-4 w-4" /> Financials
                      </h3>
                      
                      <FormField
                        control={form.control}
                        name="purchasePrice"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Purchase Price (GBP)</FormLabel>
                            <FormControl>
                              <div className="relative">
                                <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                <Input type="number" className="pl-8 font-mono" min={0} {...field} />
                              </div>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="rentalIncome"
                          render={({ field }) => (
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
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="renovationCost"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Refurb Cost</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <span className="absolute left-3 top-2.5 text-muted-foreground">£</span>
                                  <Input type="number" className="pl-8 font-mono" min={0} {...field} />
                                </div>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-4">
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                        <Building className="h-4 w-4" /> Financing
                      </h3>
                      
                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="depositPercent"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Deposit %</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <Input type="number" className="pr-8 font-mono" min={0} max={100} step={0.1} {...field} />
                                  <span className="absolute right-3 top-2.5 text-muted-foreground">%</span>
                                </div>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="mortgageRate"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Interest Rate</FormLabel>
                              <FormControl>
                                <div className="relative">
                                  <Input type="number" className="pr-8 font-mono" min={0} step={0.01} {...field} />
                                  <span className="absolute right-3 top-2.5 text-muted-foreground">%</span>
                                </div>
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    <Button type="submit" className="w-full font-semibold text-md h-12 mt-6" disabled={isPending}>
                      {isPending ? (
                        <>
                          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                          Analysing Deal...
                        </>
                      ) : (
                        "Run Analysis"
                      )}
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-6">
            {!responseData && !isPending && (
              <div className="h-full min-h-[400px] flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl bg-muted/10 text-center p-8">
                <div className="bg-muted p-4 rounded-full mb-4">
                  <Target className="h-8 w-8 text-muted-foreground" />
                </div>
                <h2 className="text-xl font-bold text-foreground mb-2">Ready to analyse</h2>
                <p className="text-muted-foreground max-w-md">
                  Enter property financials on the left and run the analysis to generate investment metrics, cashflow projections, and strategic insights.
                </p>
              </div>
            )}

            {isPending && (
              <div className="h-full min-h-[400px] flex flex-col items-center justify-center border border-border rounded-xl bg-card shadow-sm text-center p-8 space-y-6">
                <Loader2 className="h-12 w-12 text-secondary animate-spin" />
                <div className="space-y-2">
                  <h2 className="text-xl font-bold text-foreground">Crunching numbers...</h2>
                  <p className="text-muted-foreground font-mono text-sm animate-pulse">Running yield calculations and market comps</p>
                </div>
              </div>
            )}

            {responseData && !isPending && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-6">
                <Card className="border-border shadow-md overflow-hidden relative">
                  <div className="absolute top-0 left-0 w-1 h-full bg-secondary"></div>
                  <CardContent className="p-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
                      <div className="flex justify-center md:border-r border-border md:pr-8">
                        {renderGauge(responseData.score)}
                      </div>
                      
                      <div className="space-y-6">
                        <div>
                          <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-1">Recommended Strategy</p>
                          <Badge variant="outline" className="text-lg py-1 px-3 bg-secondary/10 text-secondary border-secondary/20">
                            {responseData.strategy}
                          </Badge>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-1">Gross Yield</p>
                            <p className="text-3xl font-mono font-bold text-foreground">
                              {formatPercent(responseData.yield)}
                            </p>
                          </div>
                          <div>
                            <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-1">Est. ROI</p>
                            <p className="text-3xl font-mono font-bold text-foreground">
                              {responseData.roi ? formatPercent(responseData.roi) : "N/A"}
                            </p>
                          </div>
                        </div>
                        
                        {responseData.cashflow !== undefined && (
                          <div className="bg-muted/50 p-4 rounded-lg border border-border">
                            <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-1">Monthly Cashflow</p>
                            <p className="text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-500">
                              {responseData.cashflow >= 0 ? "+" : ""}{formatGBP(responseData.cashflow)}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-border shadow-sm">
                  <CardHeader className="bg-muted/30 border-b border-border pb-4">
                    <CardTitle className="text-lg">AI Investment Summary</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-6">
                    <p className="text-muted-foreground leading-relaxed">
                      {responseData.ai}
                    </p>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
