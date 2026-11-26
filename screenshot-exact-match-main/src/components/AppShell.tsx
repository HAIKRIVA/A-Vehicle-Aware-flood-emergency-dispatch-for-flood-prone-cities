import { Link, useLocation } from "@tanstack/react-router";
import { useState, type ReactNode } from "react";
import {
  Waves, Map, Route as RouteIcon, Bell, ShieldAlert, Megaphone, Siren, WifiOff, Building2, Settings, MapPin, Wifi, Phone, Home, MoreHorizontal, Sun, Moon, Newspaper, TriangleAlert,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SosModal } from "@/components/SosModal";
import { ZoomEarthModal } from "@/components/ZoomEarthModal";
import { useConnection } from "@/lib/connection";
import { toggleTheme } from "@/lib/theme";
import { CITY } from "@/lib/data";

export const NAV = [
  { to: "/map", label: "Live Map", icon: Map },
  { to: "/plan", label: "Route Planner", icon: RouteIcon },
  { to: "/alerts", label: "Alerts", icon: Bell },
  { to: "/hazards", label: "Hazards", icon: ShieldAlert },
  { to: "/risk", label: "Risk Intelligence", icon: TriangleAlert },
  { to: "/news", label: "News Feed", icon: Newspaper },
  { to: "/report", label: "Report", icon: Megaphone },
  { to: "/responder", label: "Responders", icon: Siren },
  { to: "/offline", label: "Offline Mode", icon: WifiOff },
  { to: "/admin", label: "City Admin", icon: Building2 },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const MOBILE = ["/map", "/plan", "/alerts", "/risk", "/report"] as const;

export function SosButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="sos" size="sm" className="tap sos-pulse" onClick={() => setOpen(true)} aria-label="SOS emergency">
        <Phone className="size-4" /> SOS
      </Button>
      <SosModal open={open} onOpenChange={setOpen} />
    </>
  );
}

function TopBar() {
  const [zoomEarthOpen, setZoomEarthOpen] = useState(false);
  const conn = useConnection();
  const connColor = conn === "Online" ? "text-safe" : conn === "Offline Mode" ? "text-danger" : "text-caution";
  return (
    <header className="sticky top-0 z-[1000] flex h-16 items-center gap-3 border-b bg-sidebar/95 px-3 backdrop-blur md:px-5">
      <Link to="/" className="tap flex items-center gap-2 font-display text-lg font-bold">
        <span className="flex size-9 items-center justify-center rounded-md bg-primary text-primary-foreground"><Waves className="size-5" /></span>
        <span className="hidden sm:inline">AquaRoute</span>
      </Link>
      <div className="hidden items-center gap-1.5 text-sm text-muted-foreground lg:flex">
        <MapPin className="size-4 text-primary" /> {CITY.name}, Central Zone
      </div>
      <button
        type="button"
        onClick={() => setZoomEarthOpen(true)}
        className="tap hidden sm:flex items-center gap-1.5 rounded-md border border-flood/40 bg-flood/10 px-2.5 py-1 text-xs font-semibold text-flood hover:bg-flood/20 transition"
        title="Open ZoomEarth Realtime Satellite & Storm View"
      >
        <span className="size-2 rounded-full bg-danger animate-pulse" />
        <span className="hidden md:inline">ZoomEarth</span> Realtime Map
      </button>
      <Link to="/alerts" className="tap ml-auto flex items-center gap-2 rounded-md border border-danger/50 bg-danger/15 px-3 text-sm font-semibold text-danger">
        <span className="size-2 rounded-full bg-danger" /> <span className="hidden sm:inline">Red Alert ·</span> 2 Critical
      </Link>
      <Link to="/offline" className={`tap hidden items-center gap-1.5 rounded-md px-2 text-sm md:flex ${connColor}`}>
        {conn === "Offline Mode" ? <WifiOff className="size-4" /> : <Wifi className="size-4" />} {conn}
      </Link>
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle light or dark theme"
        title="Toggle theme"
        className="tap flex items-center justify-center rounded-md border px-2.5 text-muted-foreground transition-colors hover:text-foreground"
      >
        <Sun className="size-4 hidden dark:block" />
        <Moon className="size-4 dark:hidden" />
      </button>
      <SosButton />
      <ZoomEarthModal open={zoomEarthOpen} onOpenChange={setZoomEarthOpen} />
    </header>
  );
}

function Sidebar() {
  return (
    <nav aria-label="Main" className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 flex-col gap-1 overflow-y-auto border-r bg-sidebar p-3 md:flex">
      <Link to="/" className="tap flex items-center gap-3 rounded-md px-3 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"><Home className="size-5" /> Home</Link>
      {NAV.map((n) => (
        <Link key={n.to} to={n.to} className="tap flex items-center gap-3 rounded-md px-3 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
          activeProps={{ className: "bg-sidebar-accent text-foreground font-semibold border-l-2 border-primary" }}>
          <n.icon className="size-5" /> {n.label}
        </Link>
      ))}
      <p className="mt-auto px-3 pt-4 text-xs text-muted-foreground">Follow official emergency guidance at all times.</p>
    </nav>
  );
}

function BottomNav() {
  const [more, setMore] = useState(false);
  return (
    <>
      <nav aria-label="Mobile" className="fixed inset-x-0 bottom-0 z-[1000] grid grid-cols-5 border-t bg-sidebar md:hidden">
        {MOBILE.map((to) => {
          const n = NAV.find((x) => x.to === to)!;
          return (
            <Link key={to} to={to} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground" activeProps={{ className: "text-primary font-semibold" }}>
              <n.icon className="size-5" /> {n.label.split(" ")[0]}
            </Link>
          );
        })}
        <button onClick={() => setMore(true)} className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground"><MoreHorizontal className="size-5" /> More</button>
      </nav>
      <Dialog open={more} onOpenChange={setMore}>
        <DialogContent>
          <DialogHeader><DialogTitle>All sections</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {NAV.map((n) => (
              <Link key={n.to} to={n.to} onClick={() => setMore(false)} className="tap flex items-center gap-2 rounded-md border p-3 text-sm"><n.icon className="size-5 text-primary" /> {n.label}</Link>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const landing = pathname === "/";
  return (
    <div className="min-h-screen">
      <TopBar />
      <div className="flex">
        {!landing && <Sidebar />}
        <main className="min-w-0 flex-1 pb-16 md:pb-0">{children}</main>
      </div>
      <BottomNav />
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 border-b px-4 py-4 md:px-6">
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Updated({ text = "2 minutes ago" }: { text?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
      <span className="size-1.5 rounded-full bg-safe" /> Last Updated: {text}
    </span>
  );
}

export function StatusBadge({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-semibold" style={{ color, background: `color-mix(in oklab, ${color} 18%, transparent)`, border: `1px solid color-mix(in oklab, ${color} 45%, transparent)` }}>
      <span className="size-1.5 rounded-full" style={{ background: color }} />{children}
    </span>
  );
}
