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
- Planning rules (parsing, store choice, budget/time checks) are pure functions in src/lib/planner.ts with tests in src/test/planner.test.ts. Why: screens only display results.
- Show numbers through src/lib/format.ts helpers, never raw digits. Why: the UI uses Arabic-Indic numerals everywhere.
- The tab bar is rendered by __root.tsx outside the animated screen wrapper. Why: a transformed ancestor breaks fixed positioning.
