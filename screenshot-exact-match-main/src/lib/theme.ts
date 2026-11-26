const KEY = "aquaroute-theme";

/** Apply the stored theme preference. Call from useEffect after mount. */
export function applyStoredTheme() {
  if (typeof window === "undefined") return;
  if (localStorage.getItem(KEY) === "light") {
    document.documentElement.classList.remove("dark");
  } else {
    document.documentElement.classList.add("dark");
  }
}

/** Toggle dark/light and persist the choice. */
export function toggleTheme() {
  if (typeof window === "undefined") return;
  const dark = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem(KEY, dark ? "dark" : "light");
  } catch {
    // storage unavailable (private mode) — theme still toggles for this visit
  }
}
