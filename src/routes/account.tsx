import { createFileRoute, Link } from "@tanstack/react-router";
import { Heart, Home, Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Btn, Card, CatIcon, Chip, Sheet } from "@/components/app/ui";
import { num } from "@/lib/format";
import { CATS } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { useApp } from "@/state/app-store";

export const Route = createFileRoute("/account")({
  head: () => seo("حسابي", "موقع بيتك ومحلاتك المفضلة."),
  component: Account,
});

function Account() {
  const app = useApp();
  const [editHome, setEditHome] = useState(false);
  const [homeText, setHomeText] = useState(app.home);

  return (
    <main className="space-y-4 px-5 pb-28 pt-8">
      <header className="flex items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-primary text-2xl font-bold text-lime" aria-hidden>
          {app.name.charAt(0)}
        </span>
        <div>
          <h1 className="text-[22px] font-bold">{app.name}</h1>
          <p className="text-sm text-muted-foreground">موظفة · الرياض</p>
        </div>
      </header>

      <Card>
        <h2 className="text-[17px] font-bold">موقع البيت</h2>
        <div className="mt-2 flex items-center gap-3">
          <Home className="size-5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold">البيت · {app.home}</div>
            <div className="text-xs text-muted-foreground">تبدأ منه رحلاتك وترجع له</div>
          </div>
          <Chip
            onClick={() => {
              setHomeText(app.home);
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
          <span className="text-xs text-muted-foreground">{num(app.favs.length)} محلات</span>
        </div>
        {app.favs.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">ما عندك محلات مفضلة للحين.</p>
        ) : (
          <ul className="mt-1 divide-y divide-card-border">
            {app.favs.map((f) => (
              <li key={f.id} className="flex items-center gap-3 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[12px] bg-soft">
                  <CatIcon cat={f.cat} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{f.name} (تجريبي)</div>
                  <div className="text-xs text-muted-foreground">{CATS[f.cat].short}</div>
                </div>
                <button
                  type="button"
                  aria-label={`شيل ${f.name} من مفضلتك`}
                  onClick={() => {
                    app.toggleFav(f);
                    toast("شلنا المحل من مفضلتك");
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

      <Link to="/" className="flex min-h-11 items-center justify-center text-[15px] font-bold text-destructive">
        تسجيل الخروج
      </Link>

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
          onClick={() => {
            app.setHome(homeText.trim());
            setEditHome(false);
            toast("حدّثنا موقع البيت");
          }}
        >
          احفظ
        </Btn>
      </Sheet>
    </main>
  );
}
