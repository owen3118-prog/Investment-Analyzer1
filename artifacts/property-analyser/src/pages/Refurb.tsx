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
import { Separator } from "@/components/ui/separator";
import { useGetRefurbCosts } from "@workspace/api-client-react";
import AppHeader from "@/components/AppHeader";
import { formatGBP } from "@/lib/format";
import {
  Loader2, Hammer, Plus, X, ChevronDown, ChevronUp,
  Wrench, Zap, Droplets, PaintBucket, Layers, Thermometer,
  AlertTriangle, Lightbulb, Building, DoorOpen,
} from "lucide-react";

const TRADE_ICONS: Record<string, React.ReactNode> = {
  Plastering: <Layers className="h-4 w-4" />,
  Electrical: <Zap className="h-4 w-4" />,
  Plumbing: <Droplets className="h-4 w-4" />,
  Decorating: <PaintBucket className="h-4 w-4" />,
  Flooring: <Layers className="h-4 w-4" />,
  Kitchen: <Wrench className="h-4 w-4" />,
  Bathroom: <Droplets className="h-4 w-4" />,
  Roofing: <Building className="h-4 w-4" />,
  Windows: <DoorOpen className="h-4 w-4" />,
  Heating: <Thermometer className="h-4 w-4" />,
};

const ROOM_PRESETS = [
  "Kitchen", "Bathroom", "En-suite", "Master Bedroom",
  "Bedroom 2", "Bedroom 3", "Living Room", "Dining Room",
  "Hallway", "Landing", "Loft", "Cellar", "Garden / External",
];

const TRADE_PRESETS = [
  { trade: "Strip-out & clearance", unit: "room" },
  { trade: "Plastering (skim)", unit: "m2" },
  { trade: "Electrical first fix", unit: "circuit" },
  { trade: "Electrical second fix", unit: "point" },
  { trade: "Plumbing", unit: "day" },
  { trade: "Kitchen supply & fit", unit: "unit" },
  { trade: "Bathroom supply & fit", unit: "unit" },
  { trade: "Tiling", unit: "m2" },
  { trade: "Flooring", unit: "m2" },
  { trade: "Decorating", unit: "room" },
  { trade: "Doors & ironmongery", unit: "door" },
  { trade: "Carpentry / joinery", unit: "day" },
  { trade: "Damp-proof course", unit: "metre" },
  { trade: "Boiler replacement", unit: "unit" },
  { trade: "Radiators", unit: "unit" },
  { trade: "Windows (supply & fit)", unit: "unit" },
  { trade: "Roofing repairs", unit: "m2" },
  { trade: "Landscaping / garden", unit: "day" },
];

const formSchema = z.object({
  address: z.string().min(3),
  propertyType: z.string().optional(),
  bedrooms: z.coerce.number().min(0).optional(),
  floorAreaSqm: z.coerce.number().min(0).optional(),
  scope: z.enum(["light", "medium", "heavy", "full-gut"]).optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface RoomEntry {
  id: string;
  name: string;
  trades: { id: string; trade: string; quantity: number; unit: string }[];
  expanded: boolean;
}

function uid() { return Math.random().toString(36).slice(2, 8); }

export default function RefurbPage() {
  const { mutate, isPending, data } = useGetRefurbCosts();
  const [rooms, setRooms] = useState<RoomEntry[]>([
    {
      id: uid(), name: "Kitchen", expanded: true,
      trades: [
        { id: uid(), trade: "Strip-out & clearance", quantity: 1, unit: "room" },
        { id: uid(), trade: "Kitchen supply & fit", quantity: 1, unit: "unit" },
        { id: uid(), trade: "Tiling", quantity: 8, unit: "m2" },
        { id: uid(), trade: "Electrical second fix", quantity: 6, unit: "point" },
        { id: uid(), trade: "Plumbing", quantity: 2, unit: "day" },
        { id: uid(), trade: "Flooring", quantity: 10, unit: "m2" },
        { id: uid(), trade: "Decorating", quantity: 1, unit: "room" },
      ],
    },
    {
      id: uid(), name: "Bathroom", expanded: true,
      trades: [
        { id: uid(), trade: "Strip-out & clearance", quantity: 1, unit: "room" },
        { id: uid(), trade: "Bathroom supply & fit", quantity: 1, unit: "unit" },
        { id: uid(), trade: "Tiling", quantity: 12, unit: "m2" },
        { id: uid(), trade: "Plumbing", quantity: 1, unit: "day" },
        { id: uid(), trade: "Electrical second fix", quantity: 3, unit: "point" },
      ],
    },
  ]);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { address: "", propertyType: "terraced", bedrooms: 3, floorAreaSqm: 80, scope: "medium" },
  });

  function addRoom(name: string) {
    setRooms(r => [...r, { id: uid(), name, expanded: true, trades: [] }]);
  }

  function removeRoom(roomId: string) {
    setRooms(r => r.filter(room => room.id !== roomId));
  }

  function toggleRoom(roomId: string) {
    setRooms(r => r.map(room => room.id === roomId ? { ...room, expanded: !room.expanded } : room));
  }

  function addTrade(roomId: string, trade: string, unit: string) {
    setRooms(r => r.map(room => room.id === roomId
      ? { ...room, trades: [...room.trades, { id: uid(), trade, quantity: 1, unit }] }
      : room
    ));
  }

  function removeTrade(roomId: string, tradeId: string) {
    setRooms(r => r.map(room => room.id === roomId
      ? { ...room, trades: room.trades.filter(t => t.id !== tradeId) }
      : room
    ));
  }

  function updateTradeQty(roomId: string, tradeId: string, quantity: number) {
    setRooms(r => r.map(room => room.id === roomId
      ? { ...room, trades: room.trades.map(t => t.id === tradeId ? { ...t, quantity } : t) }
      : room
    ));
  }

  function onSubmit(values: FormValues) {
    mutate({
      data: {
        address: values.address,
        propertyType: values.propertyType,
        bedrooms: values.bedrooms,
        floorAreaSqm: values.floorAreaSqm,
        scope: values.scope as "light" | "medium" | "heavy" | "full-gut",
        rooms: rooms.map(r => ({
          name: r.name,
          trades: r.trades.map(t => ({ trade: t.trade, quantity: t.quantity, unit: t.unit })),
        })),
      },
    });
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="container mx-auto max-w-7xl px-4 py-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Hammer className="h-6 w-6 text-secondary" /> Refurbishment Calculator
          </h2>
          <p className="text-muted-foreground mt-1">AI-powered trade cost estimates localised to your area</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Form */}
          <div className="lg:col-span-5 space-y-5">
            <Card className="border-border shadow-sm">
              <CardHeader className="bg-muted/30 border-b border-border pb-4">
                <CardTitle className="text-base flex items-center gap-2">
                  <Building className="h-4 w-4 text-secondary" /> Property Details
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-5">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                    <FormField control={form.control} name="address" render={({ field }) => (
                      <FormItem>
                        <FormLabel>Address / Postcode</FormLabel>
                        <FormControl><Input placeholder="e.g. 14 King Street, M1 1AA" {...field} /></FormControl>
                      </FormItem>
                    )} />
                    <div className="grid grid-cols-2 gap-4">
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
                        <FormItem>
                          <FormLabel>Bedrooms</FormLabel>
                          <FormControl><Input type="number" min={0} {...field} /></FormControl>
                        </FormItem>
                      )} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <FormField control={form.control} name="floorAreaSqm" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Floor Area (m²)</FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input type="number" className="pr-10 font-mono" min={0} {...field} />
                              <span className="absolute right-3 top-2.5 text-muted-foreground text-sm">m²</span>
                            </div>
                          </FormControl>
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="scope" render={({ field }) => (
                        <FormItem>
                          <FormLabel>Refurb Scope</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent>
                              <SelectItem value="light">Light (cosmetic)</SelectItem>
                              <SelectItem value="medium">Medium (partial)</SelectItem>
                              <SelectItem value="heavy">Heavy (full)</SelectItem>
                              <SelectItem value="full-gut">Full Gut (structural)</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormItem>
                      )} />
                    </div>
                    <Button type="submit" className="w-full font-semibold h-11" disabled={isPending}>
                      {isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Getting AI Cost Estimates...</> : <><Zap className="mr-2 h-4 w-4" />Get AI Cost Estimates</>}
                    </Button>
                  </form>
                </Form>
              </CardContent>
            </Card>

            {/* Room builder */}
            <Card className="border-border shadow-sm">
              <CardHeader className="bg-muted/30 border-b border-border pb-4">
                <CardTitle className="text-base flex items-center gap-2">
                  <Hammer className="h-4 w-4 text-secondary" /> Works Schedule
                </CardTitle>
                <CardDescription>Add rooms and specify works for accurate estimates</CardDescription>
              </CardHeader>
              <CardContent className="pt-4 space-y-3">
                {rooms.map(room => (
                  <div key={room.id} className="border border-border rounded-lg overflow-hidden">
                    <div
                      className="flex items-center justify-between px-3 py-2 bg-muted/30 cursor-pointer"
                      onClick={() => toggleRoom(room.id)}
                    >
                      <span className="font-medium text-sm">{room.name}</span>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">{room.trades.length} items</Badge>
                        {room.expanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                        <button onClick={(e) => { e.stopPropagation(); removeRoom(room.id); }} className="text-muted-foreground hover:text-red-500">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {room.expanded && (
                      <div className="px-3 py-3 space-y-2">
                        {room.trades.map(trade => (
                          <div key={trade.id} className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground flex-1 truncate">{trade.trade}</span>
                            <Input
                              type="number"
                              value={trade.quantity}
                              onChange={e => updateTradeQty(room.id, trade.id, Number(e.target.value))}
                              className="w-20 h-7 text-xs font-mono text-center"
                              min={0}
                            />
                            <span className="text-xs text-muted-foreground w-10">{trade.unit}</span>
                            <button onClick={() => removeTrade(room.id, trade.id)} className="text-muted-foreground hover:text-red-500 shrink-0">
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                        <div className="pt-1">
                          <Select onValueChange={(val) => {
                            const preset = TRADE_PRESETS.find(p => p.trade === val);
                            if (preset) addTrade(room.id, preset.trade, preset.unit);
                          }}>
                            <SelectTrigger className="h-8 text-xs border-dashed">
                              <span className="flex items-center gap-1"><Plus className="h-3 w-3" />Add trade item</span>
                            </SelectTrigger>
                            <SelectContent>
                              {TRADE_PRESETS.map(p => (
                                <SelectItem key={p.trade} value={p.trade} className="text-sm">{p.trade}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                <Select onValueChange={addRoom}>
                  <SelectTrigger className="border-dashed text-muted-foreground">
                    <span className="flex items-center gap-1"><Plus className="h-4 w-4" />Add room</span>
                  </SelectTrigger>
                  <SelectContent>
                    {ROOM_PRESETS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>
          </div>

          {/* Right: Results */}
          <div className="lg:col-span-7 space-y-5">
            {!data && !isPending && (
              <div className="min-h-[400px] flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl bg-muted/10 text-center p-8">
                <div className="bg-muted p-4 rounded-full mb-4"><Hammer className="h-8 w-8 text-muted-foreground" /></div>
                <h2 className="text-xl font-bold mb-2">AI Refurb Estimator</h2>
                <p className="text-muted-foreground max-w-md text-sm">Enter your property address, add rooms and works, then get AI-powered trade cost estimates localised to your postcode — including labour rates, materials, and project duration.</p>
              </div>
            )}

            {isPending && (
              <div className="min-h-[400px] flex flex-col items-center justify-center border border-border rounded-xl bg-card shadow-sm p-8 text-center space-y-4">
                <Loader2 className="h-12 w-12 text-secondary animate-spin" />
                <div>
                  <h2 className="text-xl font-bold">Calculating trade costs...</h2>
                  <p className="text-muted-foreground font-mono text-sm animate-pulse mt-1">Researching local rates for {form.watch("address") || "your area"}</p>
                </div>
              </div>
            )}

            {data && !isPending && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 space-y-5">
                {/* Summary */}
                <Card className="border-border shadow-md overflow-hidden relative">
                  <div className="absolute top-0 left-0 w-1 h-full bg-secondary" />
                  <CardContent className="p-6">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div className="text-center">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Total Cost</p>
                        <p className="text-3xl font-mono font-bold text-foreground">{formatGBP(data.totalCost)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">With Contingency</p>
                        <p className="text-2xl font-mono font-bold text-amber-600">{formatGBP(data.totalWithContingency)}</p>
                        <p className="text-xs text-muted-foreground">+{formatGBP(data.contingency)} reserve</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Labour</p>
                        <p className="text-2xl font-mono font-bold text-foreground">{formatGBP(data.labourCost)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Duration</p>
                        <p className="text-2xl font-mono font-bold text-foreground">{data.durationWeeks}w</p>
                        <p className="text-xs text-muted-foreground">estimated</p>
                      </div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-border">
                      <div className="h-4 bg-muted rounded-full overflow-hidden">
                        <div className="h-full flex">
                          <div className="bg-secondary h-full transition-all duration-700" style={{ width: `${(data.labourCost / data.totalCost) * 100}%` }} />
                          <div className="bg-primary/40 h-full transition-all duration-700" style={{ width: `${(data.materialsCost / data.totalCost) * 100}%` }} />
                        </div>
                      </div>
                      <div className="flex justify-between text-xs text-muted-foreground mt-1.5">
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-secondary inline-block" />Labour {formatGBP(data.labourCost)}</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-primary/40 inline-block" />Materials {formatGBP(data.materialsCost)}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Area cost context */}
                <Card className="border-border shadow-sm">
                  <CardHeader className="bg-muted/30 border-b border-border pb-3">
                    <CardTitle className="text-sm flex items-center gap-2"><Lightbulb className="h-4 w-4 text-secondary" />Local Market Context</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <p className="text-muted-foreground text-sm leading-relaxed">{data.areaCostContext}</p>
                  </CardContent>
                </Card>

                {/* Trade rates */}
                <Card className="border-border shadow-sm">
                  <CardHeader className="bg-muted/30 border-b border-border pb-3">
                    <CardTitle className="text-sm flex items-center gap-2"><Wrench className="h-4 w-4 text-secondary" />Trade Rates — Local vs National</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <div className="space-y-3">
                      {data.tradeRates.map((rate, i) => (
                        <div key={i} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                          <div className="flex items-center gap-2">
                            {TRADE_ICONS[rate.trade] ?? <Wrench className="h-4 w-4 text-muted-foreground" />}
                            <div>
                              <p className="text-sm font-medium">{rate.trade}</p>
                              {rate.notes && <p className="text-xs text-muted-foreground">{rate.notes}</p>}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 text-right">
                            <div>
                              <p className="text-sm font-mono font-bold">{formatGBP(rate.ratePerUnit)}<span className="text-xs text-muted-foreground font-normal">/{rate.unit}</span></p>
                            </div>
                            <Badge variant="outline" className={`text-xs ${rate.localMultiplier > 1.1 ? "bg-red-50 text-red-600 border-red-200" : rate.localMultiplier < 0.95 ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-muted text-muted-foreground"}`}>
                              {rate.localMultiplier > 1 ? "+" : ""}{((rate.localMultiplier - 1) * 100).toFixed(0)}%
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Room breakdown */}
                <Card className="border-border shadow-sm">
                  <CardHeader className="bg-muted/30 border-b border-border pb-3">
                    <CardTitle className="text-sm flex items-center gap-2"><Hammer className="h-4 w-4 text-secondary" />Room-by-Room Breakdown</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-4">
                    {data.roomBreakdown.map((room, i) => (
                      <div key={i}>
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="font-semibold text-sm">{room.room}</h4>
                          <span className="font-mono font-bold text-sm">{formatGBP(room.totalCost)}</span>
                        </div>
                        <div className="space-y-1 ml-2">
                          {room.items.map((item, j) => (
                            <div key={j} className="flex justify-between text-xs text-muted-foreground">
                              <span>{item.quantity} {item.unit} × {item.description}</span>
                              <span className="font-mono">{formatGBP(item.totalCost)}</span>
                            </div>
                          ))}
                        </div>
                        <div className="flex justify-between text-xs mt-1.5 pt-1.5 border-t border-border/50">
                          <span className="text-muted-foreground">Labour {formatGBP(room.labourCost)} · Materials {formatGBP(room.materialsCost)}</span>
                        </div>
                        {i < data.roomBreakdown.length - 1 && <Separator className="mt-3" />}
                      </div>
                    ))}
                  </CardContent>
                </Card>

                {/* Tips */}
                {data.tips.length > 0 && (
                  <Card className="border-amber-500/20 shadow-sm">
                    <CardHeader className="bg-amber-500/5 border-b border-amber-500/20 pb-3">
                      <CardTitle className="text-sm flex items-center gap-2 text-amber-700"><AlertTriangle className="h-4 w-4" />Cost-Saving Tips & Compliance Notes</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-4">
                      <ul className="space-y-2">
                        {data.tips.map((tip, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                            <Lightbulb className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                            {tip}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
