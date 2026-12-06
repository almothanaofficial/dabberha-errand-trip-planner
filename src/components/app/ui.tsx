import * as Dialog from "@radix-ui/react-dialog";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowLeft, Coffee, Croissant, Gamepad2, Gift, MapPin, Pill, Shirt, ShoppingCart, Smartphone, Sparkles, SprayCan, Utensils, Watch, type LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

import type { Cat } from "@/lib/planner";
import { cn } from "@/lib/utils";

const btnBase =
  "inline-flex h-[54px] w-full shrink-0 items-center justify-center gap-2 rounded-full px-6 text-[17px] font-bold transition active:scale-[0.98] disabled:active:scale-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const btnVariants = {
  primary: "bg-primary text-primary-foreground shadow-cta disabled:bg-disabled disabled:shadow-none",
  secondary: "border-[1.5px] border-border bg-card text-foreground",
  lime: "bg-lime text-foreground",
  danger: "border-[1.5px] border-destructive/50 bg-card text-destructive",
} as const;

export type BtnVariant = keyof typeof btnVariants;

export const btnClass = (variant: BtnVariant = "primary", className?: string) =>
  cn(btnBase, btnVariants[variant], className);

export function Btn({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return <button type={type} className={btnClass(variant, className)} {...props} />;
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-[24px] border-[1.5px] border-card-border bg-card p-4", className)} {...props} />
  );
}

/** Round 44px icon button; always needs an Arabic label. */
export function IconBtn({
  label,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-card-border bg-card text-foreground transition active:scale-95",
        className,
      )}
      {...props}
    />
  );
}

/** Small pill action (44px tall). */
export function Chip({ className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-border bg-card px-4 text-sm font-medium text-foreground transition active:scale-95",
        className,
      )}
      {...props}
    />
  );
}

export function ScreenHeader({ title, backTo, children }: { title: string; backTo: NonNullable<LinkProps["to"]>; children?: ReactNode }) {
  return (
    <header className="flex items-center gap-3 pt-6">
      <h1 className="min-w-0 flex-1 text-[26px] font-bold leading-tight">{title}</h1>
      {children}
      <Link
        to={backTo}
        aria-label="ارجع"
        className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-card-border bg-card"
      >
        <ArrowLeft className="size-5" />
      </Link>
    </header>
  );
}

export function DemoBadge({ children = "بيانات تجريبية" }: { children?: ReactNode }) {
  return (
    <span className="shrink-0 rounded-full bg-demo px-2.5 py-1 text-[11px] font-bold text-demo-foreground">{children}</span>
  );
}

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-overlay fixed inset-0 z-40 bg-foreground/45" />
        <Dialog.Content
          dir="rtl"
          aria-describedby={undefined}
          className="sheet-content fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[28px] bg-background px-5 pb-6 pt-3 outline-hidden"
        >
          <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-border" />
          <Dialog.Title className="text-xl font-bold leading-snug">{title}</Dialog.Title>
          {description && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>}
          <div className="mt-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const CAT_ICONS: Record<Cat, LucideIcon> = {
  gift: Gift, coffee: Coffee, supermarket: ShoppingCart, pharmacy: Pill, bakery: Croissant,
  clothes: Shirt, perfume: SprayCan, electronics: Smartphone, restaurant: Utensils, watches: Watch, entertainment: Gamepad2, other: MapPin,
};

export function CatIcon({ cat, className }: { cat: Cat; className?: string }) {
  const Icon = CAT_ICONS[cat];
  return <Icon className={cn("size-4", className)} aria-hidden />;
}

/** Sticky area at the bottom of a screen for its main button. */
export function StickyFooter({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-5 mt-auto space-y-3 bg-linear-to-t from-background from-70% to-transparent px-5 pb-5 pt-6">
      {children}
    </div>
  );
}

export function EmptyState({ text, to, cta, Icon = Sparkles }: { text: string; to: NonNullable<LinkProps["to"]>; cta: string; Icon?: LucideIcon }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 px-8 text-center">
      <span className="grid size-20 place-items-center rounded-[26px] bg-lime-light">
        <Icon className="size-9 text-primary" aria-hidden />
      </span>
      <p className="text-lg font-medium text-muted-foreground">{text}</p>
      <Link to={to} className={btnClass("primary")}>
        {cta}
      </Link>
    </div>
  );
}

/** A card-sized empty state: an icon tile, a line, and optionally what to do next. */
export function EmptyCard({ Icon, title, text, children }: { Icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-2 py-5 text-center">
      <span className="grid size-14 place-items-center rounded-[20px] bg-lime-light">
        <Icon className="size-6 text-primary" aria-hidden />
      </span>
      <h3 className="mt-1 text-[17px] font-bold">{title}</h3>
      {text && <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>}
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="grid h-11 w-14 shrink-0 place-items-center"
    >
      <span className={cn("relative h-8 w-[52px] rounded-full transition-colors", checked ? "bg-primary" : "bg-disabled")}>
        <span
          className={cn(
            "absolute top-1 size-6 rounded-full bg-card shadow-sm transition-all",
            checked ? "start-[24px]" : "start-1",
          )}
        />
      </span>
    </button>
  );
}

export function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label="نحمّل">
      <div className="size-10 animate-spin rounded-full border-4 border-card-border border-t-primary motion-reduce:animate-none" />
    </div>
  );
}
