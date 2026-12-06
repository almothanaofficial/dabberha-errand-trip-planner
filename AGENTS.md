<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Every screen is its own route under src/routes; bottom sheets are local state inside the screen. Why: keeps back/forward and slide direction working.
- Saved data is read and written from the browser through src/lib/db.ts (queries + actions, RLS per user); src/state/app-store.tsx holds only the unsaved request draft. Why: one place for data access, and the trip survives a refresh.
- Signed-in screens live under src/routes/_authenticated/ (browser-only gate that also sends users without a profile name to /onboarding); /, /auth stay public. Why: the session is not readable on the server.
- Category names in code match the stores.category values in the database (supermarket, gift, coffee, pharmacy, bakery). Why: no mapping layer.
- Planning rules are pure functions with tests in src/test/planner.test.ts: parsing, basket prices and budget/time checks in src/lib/planner.ts; choosing real places and their order in src/lib/route-plan.ts. Why: screens only display results.
- Google Maps and AI calls live in src/lib/*.server.ts and are reached only through the sign-in-protected server functions in src/lib/trip.functions.ts. Why: keys stay on the server and only signed-in users can spend usage.
- A trip stores what was found and measured (groups, options, drive matrix) in trips.plan; edits re-order from it with no new search or matrix, and only the road line is fetched again (src/components/app/trip-map.tsx). Why: one search and one matrix per plan.
- Real maps are drawn only by src/components/app/google-map.tsx, loaded once by src/lib/google-maps.ts; MapArt is the screen 01 illustration and the fallback when Google Maps cannot load. Why: one loader, one map style.
- useRun refreshes only the database query keys listed in SAVED_KEYS (src/lib/db.ts); add a new saved-data key there. Why: invalidating everything would repeat cached Maps and AI calls.
- Maps and AI answers are cached for the session with TanStack Query (staleTime Infinity). Why: the same call is never repeated.
- Show numbers through src/lib/format.ts helpers, never raw digits. Why: the UI uses Arabic-Indic numerals everywhere.
- The tab bar is rendered by __root.tsx outside the animated screen wrapper. Why: a transformed ancestor breaks fixed positioning.
- An open (unlimited) budget or time is stored as 0 in trips.budget_sar / trips.time_min and read through checkPlan. Why: no schema change, and one place decides when warnings show.
