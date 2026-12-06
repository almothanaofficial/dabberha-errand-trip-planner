import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Check, LogOut, Map as MapIcon, Navigation } from "lucide-react";
import { toast } from "sonner";

import { MapArt, routeGeometry } from "@/components/app/map-art";
import { Btn, btnClass, EmptyState, IconBtn, Loading } from "@/components/app/ui";
import { arriveAt, currentTripQuery, planOf, useRun } from "@/lib/db";
import { minutesWord, num, sar, toAr } from "@/lib/format";
import { asCat, CATS } from "@/lib/planner";
import { stopMapsUrl } from "@/lib/route-plan";
import { seo } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/drive")({
  head: () => seo("في الطريق", "اتجاهات مشوارك محطة محطة."),
  component: Drive,
});

function Drive() {
  const { data: trip, isPending } = useQuery(currentTripQuery);
  const run = useRun();
  const navigate = useNavigate();
  if (isPending) return <Loading />;
  if (!trip || trip.status !== "in_progress" || trip.trip_stops.length === 0) {
    return <EmptyState text="ما عندك مشوار شغّال." to="/new" cta="دبّر مشوار جديد" />;
  }
  const stops = trip.trip_stops;
  const index = Math.min(trip.current_step, stops.length - 1);
  const stop = stops[index];
  if (!stop) return null;
  const origin = trip.origin_lat !== null && trip.origin_lng !== null ? { lat: trip.origin_lat, lng: trip.origin_lng } : null;
  const map = routeGeometry(origin, stops, planOf(trip)?.legs ?? null, { w: 400, h: 860, pad: { top: 130, right: 70, bottom: 440, left: 70 } });
  const last = index === stops.length - 1;

  const leave = () => {
    toast("طلعت من المشوار، خطتك محفوظة");
    navigate({ to: "/today" });
  };

  return (
    <main className="relative flex h-dvh flex-col overflow-hidden bg-map">
      <MapArt h={860} points={map.points} legs={map.legs} solidUntil={index + 1} active={index + 1} fill className="absolute inset-0" />

      <div className="relative z-10 m-4 flex items-center gap-3 rounded-[22px] bg-card p-3 shadow-float">
        <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-lime-light">
          <Navigation className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[17px] font-bold">المحطة الجاية على بعد {num(stop.drive_km)} كم</div>
          <div className="text-xs text-muted-foreground">حوالي {minutesWord(stop.drive_min)} بالسيارة من {index === 0 ? "بدايتك" : "المحطة اللي قبلها"}</div>
        </div>
        <IconBtn label="اطلع من المشوار" className="bg-soft" onClick={leave}>
          <LogOut className="size-5" />
        </IconBtn>
      </div>

      <section className="relative z-10 mt-auto rounded-t-[28px] bg-background px-5 pb-4 pt-5">
        <div className="flex gap-1.5" aria-hidden>
          {stops.map((s, i) => (
            <span key={s.id} className={cn("h-1.5 flex-1 rounded-full", i <= index ? "bg-lime" : "bg-border")} />
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          المحطة {toAr(index + 1)} من {toAr(stops.length)} · {CATS[asCat(stop.category)].short}
        </p>
        <div className="mt-1 flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-lime font-bold">{toAr(index + 1)}</span>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{stop.name}</h1>
            <p className="text-xs text-muted-foreground">
              {sar(stop.est_cost_sar)} تقريبًا · {minutesWord(stop.drive_min)} وتوصل
            </p>
          </div>
        </div>
        <div className="mt-4 space-y-2">
          <Btn
            onClick={() => {
              if (last) navigate({ to: "/done" });
              else run(() => arriveAt(trip, stop));
            }}
          >
            {last ? (
              <>
                وصلت، خلّصت مشاويري <Check className="size-5" aria-hidden />
              </>
            ) : (
              <>
                وصلت، المحطة اللي بعدها <ArrowLeft className="size-5" aria-hidden />
              </>
            )}
          </Btn>
          <a
            href={stopMapsUrl(stop)}
            target="_blank"
            rel="noreferrer"
            className={btnClass("secondary", "font-medium")}
          >
            <MapIcon className="size-5" aria-hidden /> افتح هالمحطة في قوقل ماب
          </a>
          <button type="button" className="h-11 w-full text-[15px] font-bold" onClick={leave}>
            اطلع من المشوار
          </button>
        </div>
      </section>
    </main>
  );
}
