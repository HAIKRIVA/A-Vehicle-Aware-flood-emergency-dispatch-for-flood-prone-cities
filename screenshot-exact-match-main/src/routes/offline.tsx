import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Wifi, WifiOff, Signal, Server, Download, RefreshCw, Trash2, Check, Map, Droplets, Route as RouteIcon, Phone, Inbox } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useConnection, setConnection, type ConnState } from "@/lib/connection";
import { backendActions } from "@/lib/use-backend";

export const Route = createFileRoute("/offline")({
  head: () => ({
    meta: [
      { title: "Offline Mode — AquaRoute" },
      { name: "description", content: "Download offline flood maps and see what keeps working without internet." },
      { property: "og:title", content: "Offline Mode — AquaRoute" },
      { property: "og:description", content: "Stay navigable during network failures." },
    ],
  }),
  component: Offline,
});

const STATES: { s: ConnState; icon: typeof Wifi; c: string }[] = [
  { s: "Online", icon: Wifi, c: "text-safe" },
  { s: "Degraded Connection", icon: Signal, c: "text-caution" },
  { s: "Offline Mode", icon: WifiOff, c: "text-danger" },
  { s: "Server Fallback Active", icon: Server, c: "text-risk" },
];

function Offline() {
  const conn = useConnection();
  const [maps, setMaps] = useState([
    { n: "Bayview City (full)", size: 184, ver: "v2026.10.21", date: "21 Oct 2026", have: true },
    { n: "Central District", size: 46, ver: "v2026.10.20", date: "20 Oct 2026", have: true },
    { n: "East District", size: 38, ver: "v2026.10.21", date: "21 Oct 2026", have: false },
    { n: "Custom area: Home → Work", size: 12, ver: "v2026.10.19", date: "19 Oct 2026", have: false },
  ]);
  const [queued, setQueued] = useState(0);
  useEffect(() => { setQueued(JSON.parse(localStorage.getItem("aquaroute-queue") ?? "[]").length); }, [conn]);
  const used = maps.filter((m) => m.have).reduce((a, m) => a + m.size, 0);
  const cur = STATES.find((x) => x.s === conn)!;

  return (
    <div>
      <PageHeader title="Offline Mode & Resilience" subtitle="What still works when the network fails." />
      <div className="grid gap-4 p-4 md:px-6 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="text-lg font-semibold">Connection Status</h2>
          <div className={`mt-3 flex items-center gap-3 text-2xl font-bold ${cur.c}`}><cur.icon className="size-8" /> {conn}</div>
          <p className="mt-2 text-sm text-muted-foreground">Simulate a state to preview behavior:</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {STATES.map((x) => <Button key={x.s} size="sm" variant={conn === x.s ? "default" : "outline"} onClick={() => setConnection(x.s)}>{x.s}</Button>)}
          </div>
        </section>
        <section className="panel p-5">
          <h2 className="text-lg font-semibold">Sync Status</h2>
          <ul className="mt-3 space-y-3">
            <li className="flex justify-between"><span className="flex items-center gap-2"><Inbox className="size-5 text-caution" /> Reports waiting to sync</span><span className="font-mono text-xl">{queued}</span></li>
            <li className="flex justify-between"><span className="flex items-center gap-2"><Download className="size-5 text-primary" /> Data received after reconnecting</span><span className="font-mono">2.4 MB</span></li>
            <li className="flex justify-between"><span className="flex items-center gap-2"><Check className="size-5 text-safe" /> Last successful sync</span><span className="font-mono">Today 14:58</span></li>
          </ul>
          <Button
            className="mt-4"
            disabled={conn === "Offline Mode"}
            onClick={() => {
              const queue = JSON.parse(localStorage.getItem("aquaroute-queue") ?? "[]");
              queue.forEach((item: any) => {
                backendActions.submitReport({
                  id: item.id,
                  type: item.seen || "Flooded Road",
                  waterDepth: item.depth || "Knee Depth",
                  depthMm: 350,
                  location: item.place || "Reported Location",
                  pos: [19.022, 72.848],
                });
              });
              localStorage.removeItem("aquaroute-queue");
              setQueued(0);
              toast.success(`Synced ${queue.length || "all"} offline reports with database`);
            }}
          >
            <RefreshCw /> Sync now
          </Button>
        </section>
        <section className="panel p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Offline Map Manager</h2>
            <div className="w-64 text-sm"><div className="flex justify-between text-muted-foreground"><span>Device storage</span><span>{used} MB / 1 GB</span></div><Progress value={used / 10.24} className="mt-1" /></div>
          </div>
          <div className="mt-4 divide-y">
            {maps.map((m, i) => (
              <div key={m.n} className="flex flex-wrap items-center gap-3 py-3">
                <Map className="size-5 text-primary" />
                <div className="min-w-48 flex-1"><div className="font-semibold">{m.n}</div><div className="font-mono text-xs text-muted-foreground">{m.size} MB · {m.ver} · updated {m.date}</div></div>
                {m.have ? (
                  <>
                    <Button size="sm" variant="outline" onClick={() => toast.success(`${m.n} updated`)}><RefreshCw /> Update</Button>
                    <Button size="sm" variant="ghost" onClick={() => setMaps((x) => x.map((y, j) => (j === i ? { ...y, have: false } : y)))}><Trash2 /> Delete</Button>
                  </>
                ) : <Button size="sm" onClick={() => { setMaps((x) => x.map((y, j) => (j === i ? { ...y, have: true } : y))); toast.success(`${m.n} downloaded`); }}><Download /> Download</Button>}
              </div>
            ))}
          </div>
        </section>
        <section className="panel p-5 lg:col-span-2">
          <h2 className="text-lg font-semibold">Lightweight Emergency Mode</h2>
          <p className="mt-1 text-muted-foreground">During severe network failures, AquaRoute switches to a low-power local version. These keep working without internet:</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[[Map, "Saved offline maps"], [Droplets, "Last known flood data"], [RouteIcon, "Basic routing"], [Phone, "Emergency contacts"], [Inbox, "Incident reporting queue"]].map(([I, t]) => {
              const Icon = I as typeof Map;
              return <div key={t as string} className="flex items-center gap-2 rounded bg-muted p-3"><Icon className="size-5 text-safe" /><span className="text-sm font-medium">{t as string}</span></div>;
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
