import { Home, Plus, Star, X } from "lucide-react";
import { useState } from "react";

import { num } from "@/lib/format";
import type { LatLng } from "@/lib/planner";
import type { NearPlace } from "@/lib/route-plan";

import { GoogleMap } from "./google-map";
import { CatIcon, IconBtn } from "./ui";

/** A small real map centred on the home, with the nearest open places as lime pins. Tap a pin to see it and add it. */
export function AroundMap({ home, places, onAdd }: { home: LatLng; places: NearPlace[]; onAdd: (p: NearPlace) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = places.find((p) => p.id === picked);
  return (
    <div>
      <GoogleMap
        label="خريطة الأماكن اللي حولك"
        className="h-[210px] rounded-[18px]"
        padding={36}
        pins={[
          { id: "home", lat: home.lat, lng: home.lng, title: "بيتك" },
          ...places.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng, cat: p.cat, active: p.id === picked, title: p.name })),
        ]}
        onPin={(id) => setPicked(id === "home" ? null : id)}
        fallback={
          <div className="grid h-[210px] place-items-center rounded-[18px] bg-map">
            <span className="grid size-12 place-items-center rounded-full bg-card">
              <Home className="size-5 text-primary" aria-hidden />
            </span>
          </div>
        }
      />
      {chosen ? (
        <div className="mt-3 flex items-center gap-3 rounded-[18px] bg-soft p-3" aria-live="polite">
          <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-lime">
            <CatIcon cat={chosen.cat} className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold">{chosen.name}</div>
            <div className="text-xs text-muted-foreground">
              {chosen.rating != null && (
                <>
                  <Star className="inline size-3 -translate-y-px" fill="currentColor" aria-label="التقييم" /> {num(chosen.rating)} ·{" "}
                </>
              )}
              {num(chosen.km)} كم
            </div>
          </div>
          <button
            type="button"
            className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground"
            onClick={() => {
              onAdd(chosen);
              setPicked(null);
            }}
          >
            <Plus className="size-4" aria-hidden /> أضفه لمشوارك
          </button>
          <IconBtn label="سكّر" className="size-9 border-0 bg-transparent" onClick={() => setPicked(null)}>
            <X className="size-4" />
          </IconBtn>
        </div>
      ) : (
        places.length > 0 && <p className="mt-2 text-xs text-muted-foreground">اضغط أي دبوس وتشوف اسمه وتقييمه.</p>
      )}
    </div>
  );
}
