import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { profileQuery } from "@/lib/db";

// Signed-in screens. Runs in the browser only: the session is not readable on the server.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context, location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", replace: true });
    // First run: ask for name, role, city and home before anything else.
    const profile = await context.queryClient.ensureQueryData(profileQuery);
    if (!profile?.name && location.pathname !== "/onboarding") throw redirect({ to: "/onboarding", replace: true });
    return { user: data.user };
  },
  component: Outlet,
});
