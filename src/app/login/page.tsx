import type { Metadata } from "next";
import { BrandMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-[#28204b] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3 text-lg font-semibold tracking-tight">
          <BrandMark /> Maono <span className="font-normal text-white/60">Log Keeper</span>
        </div>
        <div className="relative z-10 max-w-md">
          <h2 className="text-5xl leading-[1.05] font-semibold tracking-tighter">Every visitor, every office, one log.</h2>
          <p className="mt-5 text-lg text-white/70">
            Check visitors in at the front desk, tailor the form to each office, and keep a record of who changed what.
          </p>
        </div>
        <div aria-hidden className="pointer-events-none absolute -right-16 -bottom-10 h-28 w-64 -rotate-[28deg] rounded-full bg-[#7460e9]" />
        <div aria-hidden className="pointer-events-none absolute right-24 -bottom-16 h-24 w-48 -rotate-[28deg] rounded-full bg-[#32aa9a]" />
        <div aria-hidden className="pointer-events-none absolute -top-10 -right-20 h-28 w-64 -rotate-[28deg] rounded-full bg-[#ed6481]" />
        <p className="relative z-10 text-sm text-white/50">Maono · Visitor Log</p>
      </aside>
      <main className="relative flex items-center justify-center px-5 py-12">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 text-lg font-semibold tracking-tight lg:hidden">
            <BrandMark /> Maono <span className="font-normal text-muted-foreground">Log Keeper</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            Administrators and receptionists sign in with the account they were given.
          </p>
          <LoginForm />
        </div>
      </main>
    </div>
  );
}
