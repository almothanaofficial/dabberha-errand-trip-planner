import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Heart, Home, Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Btn, btnClass, Card, CatIcon, Chip, EmptyCard, Sheet } from "@/components/app/ui";
import { supabase } from "@/integrations/supabase/client";
import { favoritesQuery, profileQuery, removeFavorite, updateHome, useRun } from "@/lib/db";
import { num } from "@/lib/format";
import { asCat, CATS } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { geocodeText } from "@/lib/trip.functions";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => seo("حسابي", "موقع بيتك ومحلاتك المفضلة."),
  component: Account,
});

const ROLE_LABEL: Record<string, string> = { employee: "موظف", student: "طالب" };

function Account() {
  const app = useApp();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const run = useRun();
  const { data: profile } = useQuery(profileQuery);
  const { data: favs = [] } = useQuery(favoritesQuery);
  const [editHome, setEditHome] = useState(false);
  const [homeText, setHomeText] = useState("");
  const locate = useServerFn(geocodeText);

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    app.resetDraft();
    navigate({ to: "/", replace: true });
  };

  return (
    <main className="space-y-4 px-5 pb-28 pt-8">
      <header className="flex items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-2xl font-bold text-lime" aria-hidden>
          {profile?.name?.charAt(0)}
        </span>
        <div>
          <h1 className="text-[22px] font-bold">{profile?.name}</h1>
          <p className="text-sm text-muted-foreground">
            {[ROLE_LABEL[profile?.role ?? ""], profile?.city].filter(Boolean).join(" · ")}
          </p>
        </div>
      </header>

      <Card>
        <h2 className="text-[17px] font-bold">موقع البيت</h2>
        <div className="mt-2 flex items-center gap-3">
          <Home className="size-5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold">{profile?.home_label ? `البيت · ${profile.home_label}` : "ما حدّدت موقع بيتك"}</div>
            <div className="text-xs text-muted-foreground">تبدأ منه رحلاتك وترجع له</div>
          </div>
          <Chip
            onClick={() => {
              setHomeText(profile?.home_label ?? "");
              setEditHome(true);
            }}
          >
            <Pencil className="size-3.5" aria-hidden /> غيّر
          </Chip>
        </div>
      </Card>

      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="text-[17px] font-bold">محلاتك المفضلة</h2>
          <span className="text-xs text-muted-foreground">{num(favs.length)} محلات</span>
        </div>
        {favs.length === 0 ? (
          <EmptyCard Icon={Heart} title="ما عندك محلات مفضلة للحين" text="اضغط القلب على أي محطة في خطتك ونحفظها لك هنا.">
            <Link to="/new" className={btnClass("secondary", "h-11 w-auto px-6 text-[15px] font-medium")}>
              دبّر مشوار
            </Link>
          </EmptyCard>
        ) : (
          <ul className="mt-1 divide-y divide-card-border">
            {favs.map((f) => (
              <li key={f.id} className="flex items-center gap-3 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-soft">
                  <CatIcon cat={asCat(f.category)} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{f.name}</div>
                  <div className="text-xs text-muted-foreground">{CATS[asCat(f.category)].short}</div>
                </div>
                <button
                  type="button"
                  aria-label={`شيل ${f.name} من مفضلتك`}
                  onClick={async () => {
                    if (await run(() => removeFavorite(f.id))) toast("شلنا المحل من مفضلتك");
                  }}
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-lime"
                >
                  <Heart className="size-5" fill="currentColor" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="pt-2 text-xs leading-relaxed text-muted-foreground">
          تطلع لك أول لما تبدّل محطة. تضيفها بالقلب في خطتك.
        </p>
      </Card>

      <button type="button" onClick={signOut} className="flex min-h-11 w-full items-center justify-center text-[15px] font-bold text-destructive">
        تسجيل الخروج
      </button>

      <Sheet open={editHome} onOpenChange={setEditHome} title="غيّر موقع البيت" description="اكتب اسم الحي اللي تبدأ منه رحلاتك.">
        <input
          aria-label="اسم الحي"
          value={homeText}
          onChange={(e) => setHomeText(e.target.value)}
          className="h-[54px] w-full rounded-[18px] border-[1.5px] border-border bg-card px-4 text-base outline-hidden focus:border-primary"
        />
        <Btn
          className="mt-4"
          disabled={!homeText.trim()}
          onClick={async () => {
            const label = homeText.trim();
            // The neighbourhood is looked up inside the user's city.
            const query = [label, profile?.city].filter(Boolean).join("، ");
            const at = (await locate({ data: { query } }).catch(() => ({ at: null }))).at;
            if (!at) {
              toast("ما لقينا هالحي، اكتبه بشكل أوضح");
              return;
            }
            if (await run(() => updateHome(label, at))) {
              setEditHome(false);
              toast("حدّثنا موقع البيت");
            }
          }}
        >
          احفظ
        </Btn>
      </Sheet>
    </main>
  );
}
