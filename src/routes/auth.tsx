import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, MailCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import wordmark from "@/assets/dabberha-wordmark.svg.asset.json";
import { Btn } from "@/components/app/ui";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/auth")({
  head: () => seo("سجّل دخولك", "ادخل برابط يوصلك على إيميلك أو بحساب قوقل."),
  component: AuthScreen,
});

function AuthScreen() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  // Already signed in (or just back from the email link): go straight in.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/home", replace: true });
    });
  }, [navigate]);

  const sendLink = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth` },
    });
    setBusy(false);
    if (error) {
      toast.error(error.status === 429 ? "أرسلنا لك رابط قبل شوي، انتظر دقيقة وجرّب" : "ما قدرنا نرسل الرابط، تأكد من الإيميل");
      return;
    }
    setSent(true);
  };

  const google = async () => {
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/auth` });
    if (result.error) {
      toast.error("ما قدرنا نسجّل دخولك بقوقل، جرّب مرة ثانية");
      return;
    }
    if (result.redirected) return;
    navigate({ to: "/home", replace: true });
  };

  return (
    <main className="flex min-h-dvh flex-col px-5 pb-6">
      <header className="flex items-center pt-6">
        <img src={wordmark.url} alt="دبّرها DABBERHA" width={684} height={296} className="h-14 w-auto" />
        <span className="flex-1" />
        <Link
          to="/"
          aria-label="ارجع"
          className="grid size-11 shrink-0 place-items-center rounded-full border-[1.5px] border-card-border bg-card"
        >
          <ArrowLeft className="size-5" />
        </Link>
      </header>

      <h1 className="mt-8 text-[28px] font-bold leading-snug">حيّاك، سجّل دخولك</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        اكتب إيميلك ونرسل لك رابط تدخل منه، بدون كلمة سر. وإذا أول مرة لك، نفتح لك حساب.
      </p>

      {sent ? (
        <div className="mt-6 rounded-[24px] bg-lime-light p-5" role="status">
          <MailCheck className="size-7" aria-hidden />
          <h2 className="mt-2 text-xl font-bold">شيّك على إيميلك</h2>
          <p className="mt-1 text-sm leading-relaxed">
            أرسلنا رابط الدخول على <span dir="ltr" className="font-bold">{email.trim()}</span>. افتحه من نفس الجهاز وتدخل على طول.
          </p>
          <button type="button" className="mt-2 min-h-11 text-[15px] font-bold underline underline-offset-4" onClick={() => setSent(false)}>
            غيّر الإيميل
          </button>
        </div>
      ) : (
        <form onSubmit={sendLink} className="mt-6 space-y-3">
          <label className="block text-[15px] font-bold" htmlFor="email">
            إيميلك
          </label>
          <input
            id="email"
            type="email"
            dir="ltr"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="h-[54px] w-full rounded-[18px] border-[1.5px] border-border bg-card px-4 text-base outline-hidden placeholder:text-muted-foreground focus:border-primary"
          />
          <Btn type="submit" disabled={busy || !email.trim()}>
            {busy ? "نرسل الرابط…" : "أرسل لي رابط الدخول"}
          </Btn>
        </form>
      )}

      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        أو
        <span className="h-px flex-1 bg-border" />
      </div>

      {/* Google's light theme: its colours are fixed by Google's branding rules. */}
      <button
        type="button"
        onClick={google}
        className="inline-flex h-[54px] w-full items-center justify-center gap-2.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-3 text-[15px] font-medium text-[#1F1F1F] transition active:scale-[0.98]"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
          <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
        </svg>
        كمّل بحساب Google
      </button>
    </main>
  );
}
