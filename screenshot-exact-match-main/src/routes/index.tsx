import { createFileRoute, Link } from "@tanstack/react-router";
import { Satellite, ScanEye, Truck, WifiOff, Siren, Route as RouteIcon, Radio, Footprints, Car, Map } from "lucide-react";
import { Button } from "@/components/ui/button";
import hero from "@/assets/hero-flood.jpg";
import { ALERTS, ROADS, LAST_UPDATED } from "@/lib/data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AquaRoute — Navigate Safely Through Urban Flooding" },
      { name: "description", content: "Real-time flood maps, hidden hazard detection, vehicle-specific safe routing, and offline resilience." },
      { property: "og:title", content: "AquaRoute — Navigate Safely Through Urban Flooding" },
      { property: "og:description", content: "Real-time flood maps, hazard detection and safe routing for citizens and responders." },
    ],
  }),
  component: Landing,
});

const flooded = ROADS.filter((r) => r.depth >= 100);
const avg = Math.round(flooded.reduce((a, r) => a + r.depth, 0) / flooded.length);

const STEPS = [
  { icon: Satellite, t: "Detect Floods in Real Time", d: "Satellite radar and CCTV identify flooded streets." },
  { icon: ScanEye, t: "Predict Hidden Hazards", d: "Elevation maps and drone footage identify submerged obstacles and sudden drops." },
  { icon: Truck, t: "Route by Vehicle Type", d: "Safe routes for pedestrians, cars, and heavy rescue vehicles." },
  { icon: WifiOff, t: "Survive Network Failures", d: "Lightweight offline mode keeps essential maps available." },
];

function Landing() {
  return (
    <div>
      <section className="relative flex min-h-[calc(100vh-4rem)] items-center overflow-hidden">
        <img src={hero} alt="Flooded city streets at night" width={1920} height={1088} className="absolute inset-0 h-full w-full object-cover brightness-[1.35] saturate-[0.95] contrast-[0.95] dark:brightness-100 dark:saturate-100 dark:contrast-100" />
        <div className="hero-overlay absolute inset-0" />
        <div className="radar-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-primary/10 to-transparent" />
        <div className="relative mx-auto w-full max-w-6xl px-5 py-20">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-background/60 px-3 py-1 font-mono text-xs text-primary">
            <Radio className="size-3.5" /> LIVE · Flood monitoring active
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-tight md:text-6xl">Navigate Safely Through Urban Flooding.</h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground md:text-xl">
            Real-time flood maps, hidden hazard detection, vehicle-specific safe routing, and offline resilience.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild><Link to="/map"><Map /> Live Flood Map</Link></Button>
            <Button size="lg" variant="outline" asChild><Link to="/plan"><RouteIcon /> Check My Route</Link></Button>
            <Button size="lg" variant="ghost" asChild><Link to="/responder"><Siren /> Responder Operations</Link></Button>
          </div>
        </div>
      </section>

      <section aria-label="Live status" className="border-y bg-surface">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px md:grid-cols-5">
          {[
            ["Active flood alerts", ALERTS.filter((a) => a.severity !== "Resolved").length, "text-danger"],
            ["Affected roads", flooded.length, "text-risk"],
            ["Avg. water depth", `${avg} mm`, "text-flood"],
            ["System status", "Operational", "text-safe"],
            ["Last map update", LAST_UPDATED, "text-foreground"],
          ].map(([l, v, c]) => (
            <div key={l as string} className="px-5 py-5">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{l}</div>
              <div className={`mt-1 font-mono text-2xl font-semibold ${c}`}>{v}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-3xl font-bold">How It Works</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.t} className="panel p-5">
              <div className="flex items-center justify-between">
                <s.icon className="size-7 text-primary" />
                <span className="font-mono text-sm text-muted-foreground">0{i + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{s.t}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-5 pb-16 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl font-bold">Vehicle Safety Thresholds</h2>
          <p className="mt-2 text-muted-foreground">Maximum water depth we will route each vehicle through.</p>
          <table className="panel mt-6 w-full overflow-hidden text-left">
            <thead className="bg-muted text-sm text-muted-foreground"><tr><th className="p-4">Vehicle</th><th className="p-4">Max safe depth</th></tr></thead>
            <tbody className="text-lg">
              <tr className="border-t"><td className="flex items-center gap-2 p-4"><Footprints className="size-5 text-primary" /> Pedestrian</td><td className="p-4 font-mono">150 mm</td></tr>
              <tr className="border-t"><td className="flex items-center gap-2 p-4"><Car className="size-5 text-primary" /> Standard car</td><td className="p-4 font-mono">300 mm</td></tr>
              <tr className="border-t"><td className="flex items-center gap-2 p-4"><Truck className="size-5 text-primary" /> Heavy rescue truck</td><td className="p-4 font-mono">500 mm</td></tr>
            </tbody>
          </table>
        </div>
        <div className="panel p-6">
          <Siren className="size-8 text-danger" />
          <h2 className="mt-3 text-3xl font-bold">For Emergency Teams</h2>
          <ul className="mt-4 space-y-3 text-muted-foreground">
            <li><strong className="text-foreground">Responder dashboards</strong> — live incident queue, team tracking and CCTV in one view.</li>
            <li><strong className="text-foreground">Rescue routing</strong> — corridors computed for heavy vehicles using verified depth data.</li>
            <li><strong className="text-foreground">Offline operation</strong> — cached maps and local sync keep teams working when networks fail.</li>
          </ul>
          <Button className="mt-6" asChild><Link to="/responder">Open Responder Dashboard</Link></Button>
        </div>
      </section>

      <footer className="border-t bg-sidebar">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 py-10 sm:grid-cols-2 md:grid-cols-4">
          <div><div className="font-display text-lg font-bold">AquaRoute</div><p className="mt-2 text-sm text-muted-foreground">Safe navigation during urban floods.</p></div>
          <ul className="space-y-2 text-sm text-muted-foreground"><li>About</li><li>Safety Guidelines</li><li>Data Sources</li></ul>
          <ul className="space-y-2 text-sm text-muted-foreground"><li>Privacy</li><li>Contact</li></ul>
          <div className="text-sm"><div className="font-semibold text-danger">Emergency Numbers</div><p className="mt-2 text-muted-foreground">National Emergency 112 · Disaster Helpline 1916 · Fire 101 · Ambulance 108</p></div>
        </div>
      </footer>
    </div>
  );
}
