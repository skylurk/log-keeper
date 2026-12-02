import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../../loading";
import { notFound } from "next/navigation";
import { FormBuilder } from "@/components/forms/form-builder";
import { getForm, getOffice, getOfficeForm, listOffices, listOfficeVersions } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Edit form" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ office?: string | string[] }> };

export default function EditFormPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Content {...props} />
    </Suspense>
  );
}

const ID = /^[a-zA-Z0-9_-]{1,80}$/;

async function Content({ params, searchParams }: Props) {
  const [user, { id }, query] = await Promise.all([requireUser(), params, searchParams]);
  if (!ID.test(id)) notFound();
  const isAdmin = user.role === "admin";
  // A receptionist always edits their own office's version; an administrator edits the shared
  // template unless they opened one office's version with ?office=.
  const requested = typeof query.office === "string" && ID.test(query.office) ? query.office : null;
  const officeId = isAdmin ? requested : user.officeId;

  if (officeId) {
    const [form, office] = await Promise.all([getOfficeForm(id, officeId), getOffice(officeId)]);
    if (!form || !office) notFound();
    return (
      <FormBuilder
        key={`${form.id}:${office.id}:${form.updatedAt}`}
        form={form}
        offices={[]}
        isAdmin={isAdmin}
        office={{ id: office.id, name: office.name }}
        officeVersions={[]}
      />
    );
  }
  if (!isAdmin) notFound();

  const [form, offices, versions] = await Promise.all([getForm(id), listOffices(), listOfficeVersions()]);
  if (!form) notFound();
  return (
    <FormBuilder
      key={`${form.id}:${form.updatedAt}`}
      form={form}
      offices={offices}
      isAdmin
      office={null}
      officeVersions={versions
        .filter((version) => version.formId === form.id)
        .map((version) => ({
          id: version.officeId,
          name: offices.find((item) => item.id === version.officeId)?.name ?? "Unknown office",
        }))}
    />
  );
}
