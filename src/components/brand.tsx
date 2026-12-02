import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-8 shrink-0 -rotate-6 grid-cols-2 gap-0.5", className)}>
      <i className="rounded-[6px_6px_3px_6px] bg-[#725bef]" />
      <i className="rounded-[6px_6px_3px_6px] bg-[#ffbc43]" />
      <i className="rounded-[6px_6px_3px_6px] bg-[#ed6481]" />
      <i className="rounded-[6px_6px_3px_6px] bg-[#31b69f]" />
    </span>
  );
}
