import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import { PeopleView } from "@/components/people/people-view";
import { listPeople } from "@/lib/data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Administrators" };

// Data streams in behind this boundary so the page shell appears instantly on navigation.
export default function AdminsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireAdmin();
  return <PeopleView role="admin" people={await listPeople("admin")} offices={[]} currentUid={user.uid} />;
}
