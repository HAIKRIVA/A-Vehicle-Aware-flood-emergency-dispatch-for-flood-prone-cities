<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Maps use Leaflet loaded only in the browser via src/components/map/FloodMap (lazy + ClientOnly); Leaflet breaks server rendering if imported directly.
- All app data is mock data in src/lib/data.ts; pages read from it so a real backend can replace one module.
- Never name a route file `route.tsx`; TanStack treats it as a directory layout config.
