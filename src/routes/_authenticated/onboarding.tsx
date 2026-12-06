import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { MapPin } from "lucide-react";
import { useState } from "react";

import { MapPicker } from "@/components/app/map-picker";
import { Btn, Card, Sheet, StickyFooter } from "@/components/app/ui";
import { profileQuery, saveProfile, useRun } from "@/lib/db";
import { CITIES, findNeighbourhood, NEIGHBOURHOODS, nearestNeighbourhood } from "@/lib/places";
import { DEMO_CENTER, type LatLng } from "@/lib/planner";
import { seo } from "@/lib/seo";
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
  const [city, setCity] = useState(profile?.city ?? "الرياض");
  const [home, setHome] = useState(profile?.home_label ?? "");
  const [pin, setPin] = useState<LatLng | null>(null);
  const [pinDraft, setPinDraft] = useState<LatLng>(DEMO_CENTER);
  const [mapOpen, setMapOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const ready = name.trim() && role && city && home.trim();

  const save = async () => {
    setBusy(true);
    const at = pin ?? findNeighbourhood(home);
    const ok = await run(() =>
      saveProfile({
        name: name.trim(),
        role,
        city,
        home_label: home.trim().replace(/^حي\s+/, ""),
        home_lat: at?.lat ?? null,
        home_lng: at?.lng ?? null,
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
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلًا: نورة" autoComplete="given-name" className={fieldClass} />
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
          <select id="city" value={city} onChange={(e) => setCity(e.target.value)} className={fieldClass}>
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {city !== "الرياض" && (
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">المحلات والأسعار التجريبية حاليًا في الرياض بس.</p>
          )}
        </div>

        <div>
          <label htmlFor="home" className="mb-2 block text-[15px] font-bold">
            وين بيتك؟
          </label>
          <div className="flex gap-2">
            <input
              id="home"
              list="hoods"
              value={home}
              onChange={(e) => {
                setHome(e.target.value);
                setPin(null);
              }}
              placeholder="اكتب اسم الحي، مثلًا: النرجس"
              className={cn(fieldClass, "min-w-0 flex-1")}
            />
            <datalist id="hoods">
              {NEIGHBOURHOODS.map((n) => (
                <option key={n.name} value={n.name} />
              ))}
            </datalist>
            <button
              type="button"
              aria-label="حدّد بيتك على الخريطة"
              onClick={() => {
                setPinDraft(pin ?? findNeighbourhood(home) ?? DEMO_CENTER);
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
        {mapOpen && <MapPicker value={pinDraft} onChange={setPinDraft} />}
        <Btn
          className="mt-4"
          onClick={() => {
            setPin(pinDraft);
            const near = nearestNeighbourhood(pinDraft);
            if (near) setHome(near.name);
            setMapOpen(false);
          }}
        >
          اعتمد هالموقع
        </Btn>
      </Sheet>
    </main>
  );
}
