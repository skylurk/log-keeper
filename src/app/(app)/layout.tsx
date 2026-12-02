import { Suspense } from "react";
import { AppHeader } from "@/components/app-header";
import { AppSidebar } from "@/components/app-sidebar";
import { BrandMark } from "@/components/brand";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getOffice } from "@/lib/data";
import { requireUser } from "@/lib/session";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const office = user.officeId ? await getOffice(user.officeId) : null;
  return (
    <SidebarProvider>
      <AppSidebar user={user} officeName={office?.name ?? null} />
      <SidebarInset className="min-w-0">
        <AppHeader user={user} />
        <main className="flex-1 px-4 py-6 md:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center" role="status" aria-label="Loading">
      <BrandMark className="size-10 animate-pulse" />
    </div>
  );
}
