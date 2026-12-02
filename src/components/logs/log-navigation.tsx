"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useMemo,
  useState,
  useTransition,
} from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Navigation = {
  pending: boolean;
  target: string | null;
  go: (href: string) => void;
};

const NavigationContext = createContext<Navigation>({
  pending: false,
  target: null,
  go: () => {},
});

/**
 * Filtering and paging keep the current entries on screen until the next ones arrive, so without
 * this there is nothing to show that a click registered.
 */
export function LogNavigation({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const value = useMemo<Navigation>(
    () => ({
      pending,
      target: pending ? target : null,
      go: (href) => {
        setTarget(href);
        startTransition(() => router.push(href));
      },
    }),
    [pending, target, router],
  );
  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  );
}

/** Lets ctrl/cmd/middle clicks open a new tab as usual; plain clicks go through the transition. */
function useNavigate(href: string) {
  const { go } = useContext(NavigationContext);
  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    go(href);
  };
}

export function FilterLink({
  href,
  current,
  children,
}: {
  href: string;
  current: boolean;
  children: React.ReactNode;
}) {
  const { target } = useContext(NavigationContext);
  const onClick = useNavigate(href);
  const loading = target === href;
  // Move the highlight straight away, so the click is acknowledged before the entries change.
  const selected = target ? loading : current;
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={current ? "page" : undefined}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {loading ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      ) : null}
      {children}
    </Link>
  );
}

export function PageLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  const { target, pending } = useContext(NavigationContext);
  const onClick = useNavigate(href);
  const loading = target === href;
  return (
    <Button variant="outline" asChild>
      <Link
        href={href}
        onClick={onClick}
        aria-disabled={pending || undefined}
        className={cn(pending && "pointer-events-none")}
      >
        {loading ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {children}
      </Link>
    </Button>
  );
}

/** Wraps the entries: dimmed and marked busy while the next set is on its way. */
export function LogResults({ children }: { children: React.ReactNode }) {
  const { pending } = useContext(NavigationContext);
  return (
    <div aria-busy={pending} className="relative">
      <div
        className={cn(
          "transition-opacity duration-150",
          pending && "pointer-events-none opacity-50",
        )}
      >
        {children}
      </div>
      <p role="status" className="sr-only">
        {pending ? "Loading activity…" : ""}
      </p>
      {pending ? (
        <div className="pointer-events-none absolute inset-x-0 top-16 flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-sm shadow-sm">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Loading…
          </span>
        </div>
      ) : null}
    </div>
  );
}
