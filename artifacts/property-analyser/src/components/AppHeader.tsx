import { TrendingUp } from "lucide-react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Analyser" },
  { href: "/compare", label: "Compare" },
  { href: "/refurb", label: "Refurb" },
  { href: "/finder", label: "Finder" },
];

export default function AppHeader() {
  const [location] = useLocation();

  return (
    <header className="border-b border-border bg-card sticky top-0 z-50">
      <div className="container mx-auto max-w-7xl px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="bg-primary text-primary-foreground p-2 rounded-md">
            <TrendingUp className="h-5 w-5" />
          </div>
          <h1 className="font-bold text-xl tracking-tight text-primary">PropAnalyser</h1>
        </div>

        <nav className="flex items-center gap-1">
          {NAV.map(({ href, label }) => (
            <Link key={href} href={href}>
              <span
                className={cn(
                  "px-3 py-1.5 rounded-md text-sm font-medium transition-colors cursor-pointer",
                  location === href
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted"
                )}
              >
                {label}
              </span>
            </Link>
          ))}
        </nav>

        <div className="text-sm font-mono text-muted-foreground hidden md:block">UK Market Data</div>
      </div>
    </header>
  );
}
