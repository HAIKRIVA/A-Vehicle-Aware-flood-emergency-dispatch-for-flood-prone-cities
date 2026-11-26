import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { FloodMap } from "@/components/map/FloodMap";
import { PageHeader, Updated, StatusBadge } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ROADS, STATUS_LABEL, STATUS_VAR, statusFromDepth } from "@/lib/data";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "City Administrator Dashboard — AquaRoute" },
      { name: "description", content: "Municipal flood analytics, data-source health and road management." },
      { property: "og:title", content: "City Administrator Dashboard — AquaRoute" },
      { property: "og:description", content: "Manage road closures and monitor flood data feeds." },
    ],
  }),
  component: Admin,
});

const trend = ["10:00", "11:00", "12:00", "13:00", "14:00", "15:00"].map((t, i) => ({ t, roads: [6, 9, 13, 17, 20, 22][i], closures: [1, 2, 4, 6, 7, 8][i] }));
const zones = ["North", "South", "East", "West", "Central"].map((z, i) => ({ z, reports: [24, 41, 37, 18, 52][i] }));
const reliab = ["Mon", "Tue", "Wed", "Thu", "Fri"].map((d, i) => ({ d, sat: [99, 98, 97, 99, 96][i], cctv: [94, 92, 88, 90, 91][i] }));
const SOURCES = [
  ["Google Maps & Live Traffic", "Healthy", "14:59", 100],
  ["Satellite Radar Feed", "Healthy", "14:52", 98],
  ["CCTV Network", "Delayed", "14:44", 87],
  ["Drone Fleet", "Healthy", "14:58", 64],
  ["Elevation Data Service", "Healthy", "06:00", 100],
  ["Weather API", "Healthy", "14:55", 100],
  ["Routing Engine", "Healthy", "14:59", 100],
  ["Offline Sync Service", "Failed", "13:10", 72],
] as const;
const HC = { Healthy: "var(--safe)", Delayed: "var(--caution)", Failed: "var(--danger)" };
const tip = { contentStyle: { background: "var(--popover)", border: "1px solid var(--border)", color: "var(--foreground)" } };

import { useLiveRoads, useLiveReports, backendActions } from "@/lib/use-backend";

function Admin() {
  const roads = useLiveRoads();
  const reports = useLiveReports();
  const [closed, setClosed] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(roads.map((r) => [r.id, r.depth >= 450])),
  );
  const [confirm, setConfirm] = useState<{ id: string; close: boolean } | null>(null);

  // Sync closed state if roads update
  useEffect(() => {
    setClosed(Object.fromEntries(roads.map((r) => [r.id, r.depth >= 450])));
  }, [roads]);

  const kpis = [
    ["Flooded Road Segments", roads.filter((r) => r.depth >= 100).length],
    ["Critical Zones", 3],
    ["CCTV Feeds Online", "7/8"],
    ["Satellite Freshness", "7 min"],
    ["Drone Missions Active", 3],
    ["Citizen Reports", reports.length],
    ["Reports Verified", reports.filter((r) => r.status === "Verified").length],
    ["Avg. Response Time", "11 min"],
  ];

  return (
    <div>
      <PageHeader title="City Administrator Dashboard" subtitle="Bayview Municipal Corporation"><Updated /></PageHeader>
      <div className="grid grid-cols-2 gap-px bg-border md:grid-cols-4">
        {kpis.map(([l, v]) => <div key={l} className="bg-surface p-4"><div className="text-xs text-muted-foreground">{l}</div><div className="font-mono text-2xl font-semibold">{v}</div></div>)}
      </div>
      <div className="grid gap-4 p-4 md:px-6 xl:grid-cols-[1fr_420px]">
        <div className="panel h-[380px] overflow-hidden"><FloodMap roads={roads} zoom={12} /></div>
        <section className="panel p-4">
          <h2 className="text-lg font-semibold">Data Source Health</h2>
          <ul className="mt-2 divide-y">
            {SOURCES.map(([n, s, t, c]) => (
              <li key={n} className="py-2.5 text-sm">
                <div className="flex items-center justify-between gap-2"><span className="font-medium">{n}</span><StatusBadge color={HC[s]}>{s}</StatusBadge></div>
                <div className="mt-1 flex items-center justify-between font-mono text-xs text-muted-foreground"><span>Last OK {t} · {c}% coverage</span>
                  <span className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => toast(`Retrying ${n}`)}>Retry</Button>
                    <Button size="sm" variant="ghost" onClick={() => toast(`Inspecting ${n}`)}>Inspect</Button>
                    <Button size="sm" variant="ghost" onClick={() => toast(`${n} under maintenance`)}>Maint.</Button>
                  </span></div>
              </li>
            ))}
          </ul>
        </section>
        <div className="grid gap-4 md:grid-cols-2 xl:col-span-2 xl:grid-cols-4">
          {[
            ["Flood trend (segments)", <AreaChart data={trend}><CartesianGrid stroke="var(--border)" /><XAxis dataKey="t" stroke="var(--muted-foreground)" /><YAxis stroke="var(--muted-foreground)" /><Tooltip {...tip} /><Area dataKey="roads" stroke="var(--flood)" fill="var(--flood)" fillOpacity={0.3} /></AreaChart>],
            ["Reports by zone", <BarChart data={zones}><CartesianGrid stroke="var(--border)" /><XAxis dataKey="z" stroke="var(--muted-foreground)" /><YAxis stroke="var(--muted-foreground)" /><Tooltip {...tip} /><Bar dataKey="reports" fill="var(--primary)" /></BarChart>],
            ["Road closures over time", <LineChart data={trend}><CartesianGrid stroke="var(--border)" /><XAxis dataKey="t" stroke="var(--muted-foreground)" /><YAxis stroke="var(--muted-foreground)" /><Tooltip {...tip} /><Line dataKey="closures" stroke="var(--danger)" strokeWidth={2} /></LineChart>],
            ["Data-source reliability %", <LineChart data={reliab}><CartesianGrid stroke="var(--border)" /><XAxis dataKey="d" stroke="var(--muted-foreground)" /><YAxis domain={[80, 100]} stroke="var(--muted-foreground)" /><Tooltip {...tip} /><Line dataKey="sat" stroke="var(--safe)" /><Line dataKey="cctv" stroke="var(--caution)" /></LineChart>],
          ].map(([t, chart]) => (
            <div key={t as string} className="panel p-4"><h3 className="mb-2 text-sm font-semibold">{t as string}</h3><div className="h-48"><ResponsiveContainer>{chart as React.ReactElement}</ResponsiveContainer></div></div>
          ))}
        </div>
        <section className="panel overflow-x-auto xl:col-span-2">
          <h2 className="p-4 text-lg font-semibold">Road Management</h2>
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-muted text-muted-foreground"><tr>{["Road Name", "Zone", "Flood Status", "Water Depth", "Hazard Flags", "Confidence", "Last Update", "Actions"].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr></thead>
            <tbody>
              {roads.map((r) => {
                const st = statusFromDepth(r.depth);
                return (
                  <tr key={r.id} className="border-t">
                    <td className="px-3 py-2 font-medium">{r.name}{closed[r.id] && <span className="ml-2 text-xs text-danger">CLOSED</span>}</td>
                    <td className="px-3">{r.zone}</td>
                    <td className="px-3"><StatusBadge color={STATUS_VAR[st]}>{STATUS_LABEL[st]}</StatusBadge></td>
                    <td className="px-3 font-mono">{r.depth} mm</td>
                    <td className="px-3 text-xs">{r.hazards.join(", ") || "—"}</td>
                    <td className="px-3">{r.confidence}</td>
                    <td className="px-3 font-mono text-xs">{r.verified}</td>
                    <td className="px-3"><div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => toast.success(`${r.name} verified`)}>Verify</Button>
                      {closed[r.id]
                        ? <Button size="sm" variant="outline" onClick={() => setConfirm({ id: r.id, close: false })}>Reopen</Button>
                        : <Button size="sm" variant="sos" onClick={() => setConfirm({ id: r.id, close: true })}>Close Road</Button>}
                      <Button size="sm" variant="ghost" onClick={() => toast(`Drone assigned to ${r.name}`)}>Assign Drone</Button>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.close ? "Close" : "Reopen"} {roads.find((r) => r.id === confirm?.id)?.name}?</AlertDialogTitle>
            <AlertDialogDescription>This updates routing for all citizens and responders immediately.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (confirm) {
                backendActions.toggleRoadClosure(confirm.id, confirm.close);
                setClosed((s) => ({ ...s, [confirm.id]: confirm.close }));
                toast.success(confirm.close ? "Road closed & routing updated" : "Road reopened & routing updated");
              }
            }}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
