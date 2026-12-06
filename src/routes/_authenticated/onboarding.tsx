import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { MapPin } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { MapPicker } from "@/components/app/map-picker";
import { Btn, Card, Sheet, StickyFooter } from "@/components/app/ui";
import { profileQuery, saveProfile, useRun } from "@/lib/db";
import { CITIES } from "@/lib/places";
import type { LatLng } from "@/lib/planner";
import { seo } from "@/lib/seo";
import { geocodeText, neighbourhoodOf } from "@/lib/trip.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => seo("عرّفنا عليك", "اسمك، وش تشتغل، مدينتك وموقع بيتك عشان نرتّب مشاويرك."),
  component: Onboarding,
});

const fieldClass =
  "h-[54px] w-full rounded-[18px] border-[1.5px] border-border bg-card px-4 text-base outline-hidden placeholder:text-muted-foreground focus:border-primary";
const ROLES = [
  { id: "employee", label: "موظف" },
  { id: "student", label: "طالب" },
];

function Onboarding() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const run = useRun();
  const { data: profile } = useQuery(profileQuery);
  const [name, setName] = useState(profile?.name ?? "");
  const [role, setRole] = useState(profile?.role ?? "");
  const [city, setCity] = useState(profile?.city ?? "");
  const [home, setHome] = useState(profile?.home_label ?? "");
  const [pin, setPin] = useState<LatLng | null>(null);
  const [pinDraft, setPinDraft] = useState<LatLng | null>(null);
  const locate = useServerFn(geocodeText);
  const nameAt = useServerFn(neighbourhoodOf);
  const [mapOpen, setMapOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const ready = name.trim() && role && city && home.trim();

  const save = async () => {
    setBusy(true);
    // A typed neighbourhood is looked up inside the chosen city.
    const at = pin ?? (await locate({ data: { query: `${home.trim()}، ${city}` } }).catch(() => ({ at: null }))).at;
    if (!at) {
      toast("ما لقينا هالحي في مدينتك. اكتبه بشكل أوضح أو حدّده على الخريطة");
      setBusy(false);
      return;
    }
    const ok = await run(() =>
      saveProfile({
        name: name.trim(),
        role,
        city,
        home_label: home.trim(),
        home_lat: at.lat,
        home_lng: at.lng,
      }),
    );
    if (ok) {
      await qc.refetchQueries(profileQuery);
      navigate({ to: "/home", replace: true });
    }
    setBusy(false);
  };

  return (
    <main className="flex min-h-dvh flex-col px-5">
      <h1 className="pt-8 text-[26px] font-bold leading-tight">عرّفنا عليك</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">أربع أشياء بس، عشان نبدأ مشاويرك من بيتك ونلقى لك الأقرب.</p>

      <Card className="mt-5 space-y-5">
        <div>
          <label htmlFor="name" className="mb-2 block text-[15px] font-bold">
            وش اسمك؟
          </label>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="اسمك الأول" autoComplete="given-name" className={fieldClass} />
        </div>

        <div>
          <div className="mb-2 text-[15px] font-bold">وش وضعك؟</div>
          <div role="radiogroup" aria-label="وش وضعك؟" className="grid grid-cols-2 gap-2">
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={role === r.id}
                onClick={() => setRole(r.id)}
                className={cn(
                  "h-12 rounded-[16px] border-2 text-sm",
                  role === r.id ? "border-primary bg-lime-light font-bold" : "border-card-border bg-card font-medium",
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="city" className="mb-2 block text-[15px] font-bold">
            مدينتك
          </label>
          <select
            id="city"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPin(null);
            }}
            className={fieldClass}
          >
            <option value="" disabled>
              اختار مدينتك
            </option>
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="home" className="mb-2 block text-[15px] font-bold">
            وين بيتك؟
          </label>
          <div className="flex gap-2">
            <input
              id="home"
              value={home}
              onChange={(e) => {
                setHome(e.target.value);
                setPin(null);
              }}
              placeholder="اكتب اسم الحي"
              className={cn(fieldClass, "min-w-0 flex-1")}
            />
            <button
              type="button"
              aria-label="حدّد بيتك على الخريطة"
              disabled={!city}
              onClick={async () => {
                // The map opens on the typed neighbourhood, or the middle of the chosen city.
                const query = home.trim() ? `${home.trim()}، ${city}` : `${city}، السعودية`;
                const at = pin ?? (await locate({ data: { query } }).catch(() => ({ at: null }))).at;
                if (!at) {
                  toast("ما قدرنا نفتح الخريطة الحين، اكتب اسم الحي");
                  return;
                }
                setPinDraft(at);
                setMapOpen(true);
              }}
              className={cn(
                "grid size-[54px] shrink-0 place-items-center rounded-[18px] border-[1.5px]",
                pin ? "border-primary bg-lime-light" : "border-card-border bg-card",
              )}
            >
              <MapPin className="size-5" />
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {pin ? "حطّيت دبوس على الخريطة، نبدأ رحلاتك منه." : "اكتب الحي، أو اضغط الدبوس وحدّده على الخريطة."}
          </p>
        </div>
      </Card>

      <StickyFooter>
        <Btn disabled={!ready || busy} onClick={save}>
          {busy ? "نحفظ…" : "يلا نبدأ"}
        </Btn>
      </StickyFooter>

      <Sheet open={mapOpen} onOpenChange={setMapOpen} title="حدّد بيتك على الخريطة" description="اضغط على مكان بيتك ونحط الدبوس عليه.">
        {mapOpen && pinDraft && <MapPicker value={pinDraft} onChange={setPinDraft} />}
        <Btn
          className="mt-4"
          onClick={async () => {
            if (!pinDraft) return;
            setPin(pinDraft);
            setMapOpen(false);
            const found = await nameAt({ data: pinDraft }).catch(() => ({ name: null }));
            if (found.name) setHome(found.name);
            else if (!home.trim()) setHome("موقع على الخريطة");
          }}
        >
          اعتمد هالموقع
        </Btn>
      </Sheet>
    </main>
  );
}
