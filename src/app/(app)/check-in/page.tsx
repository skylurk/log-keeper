import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { CheckInDesk } from "@/components/visits/check-in-desk";
import { listOfficeForms, listOffices, listOnSite } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Check-in desk" };

type Props = { searchParams: Promise<{ office?: string | string[] }> };

export default function CheckInPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const offices = await listOffices();
  const isAdmin = user.role === "admin";
  // Receptionists work at their own office; administrators can pick any.
  const requested = typeof query.office === "string" ? query.office : undefined;
  const office = isAdmin
    ? (offices.find((item) => item.id === requested) ?? offices[0])
    : offices.find((item) => item.id === user.officeId);

  if (!office) {
    return (
      <>
        <PageHeader title="Check-in desk" />
        <EmptyState
          icon={Building2}
          title={isAdmin ? "No offices yet" : "No office assigned"}
          description={
            isAdmin
              ? "Set up an office and assign a form to it before checking visitors in."
              : "Your account is not assigned to an office yet. Ask an administrator to assign you."
          }
        >
          {isAdmin ? (
            <Button asChild>
              <Link href="/offices">Set up an office</Link>
            </Button>
          ) : null}
        </EmptyState>
      </>
    );
  }

  const [forms, onSite] = await Promise.all([listOfficeForms(office.id), listOnSite(office.id)]);
  return (
    <CheckInDesk
      key={office.id}
      office={office}
      offices={isAdmin ? offices : []}
      forms={forms.filter((form) => form.active)}
      onSite={onSite}
      isAdmin={isAdmin}
    />
  );
}
