import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import { OfficesView } from "@/components/offices/offices-view";
import { listForms, listOffices, listReceptionists } from "@/lib/data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Offices" };

// Data streams in behind this boundary so the page shell appears instantly on navigation.
export default function OfficesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireAdmin();
  const [offices, forms, receptionists] = await Promise.all([listOffices(), listForms(), listReceptionists()]);
  return (
    <OfficesView
      offices={offices.map((office) => ({
        ...office,
        formCount: forms.filter((form) => form.officeIds.includes(office.id)).length,
        receptionistCount: receptionists.filter((person) => person.officeId === office.id).length,
      }))}
    />
  );
}
