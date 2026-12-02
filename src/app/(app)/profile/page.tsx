import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import { PageHeader } from "@/components/page-header";
import { ProfileForms } from "@/components/profile-forms";
import { getOffice } from "@/lib/data";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Profile" };

// Data streams in behind this boundary so the page shell appears instantly on navigation.
export default function ProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser();
  const office = user.officeId ? await getOffice(user.officeId) : null;
  return (
    <>
      <PageHeader title="Profile" description="Your account details and password." />
      <ProfileForms key={user.uid} user={user} officeName={office?.name ?? null} />
    </>
  );
}
