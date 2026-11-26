import { useSyncExternalStore } from "react";

export type ConnState = "Online" | "Degraded Connection" | "Offline Mode" | "Server Fallback Active";
let state: ConnState = "Online";
let forced: ConnState | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function subscribe(f: () => void) {
  subs.add(f);
  const on = () => { if (!forced) { state = navigator.onLine ? "Online" : "Offline Mode"; emit(); } };
  window.addEventListener("online", on);
  window.addEventListener("offline", on);
  on();
  return () => { subs.delete(f); window.removeEventListener("online", on); window.removeEventListener("offline", on); };
}

export function setConnection(s: ConnState | null) {
  forced = s;
  state = s ?? (navigator.onLine ? "Online" : "Offline Mode");
  emit();
}

export function useConnection() {
  return useSyncExternalStore(subscribe, () => state, () => "Online" as ConnState);
}

export const isOffline = (s: ConnState) => s === "Offline Mode";
