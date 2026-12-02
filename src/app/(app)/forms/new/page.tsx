import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../../loading";
import { FormBuilder } from "@/components/forms/form-builder";
import { listOffices } from "@/lib/data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "New form" };

// Data streams in behind this boundary so the page shell appears instantly on navigation.
export default function NewFormPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  await requireAdmin();
  return <FormBuilder form={null} offices={await listOffices()} isAdmin office={null} officeVersions={[]} />;
}
