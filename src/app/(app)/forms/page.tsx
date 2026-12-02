import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import { FormsView } from "@/components/forms/forms-view";
import { listForms, listOfficeForms, listOffices, listOfficeVersions } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Forms" };

// Data streams in behind this boundary so the page shell appears instantly on navigation.
export default function FormsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  if (user.role === "admin") {
    const [forms, offices, versions] = await Promise.all([listForms(), listOffices(), listOfficeVersions()]);
    return <FormsView forms={forms} offices={offices} versions={versions} isAdmin />;
  }
  // Receptionists see each form the way their office uses it.
  const forms = user.officeId ? await listOfficeForms(user.officeId) : [];
  return <FormsView forms={forms} offices={[]} versions={[]} isAdmin={false} />;
}
