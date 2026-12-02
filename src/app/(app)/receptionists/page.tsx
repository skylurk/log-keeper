import type { Metadata } from "next";
import { Suspense } from "react";
import Loading from "../loading";
import { PeopleView } from "@/components/people/people-view";
import { listOffices, listPeople } from "@/lib/data";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Receptionists" };

// Data streams in behind this boundary so the page shell appears instantly on navigation.
export default function ReceptionistsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireAdmin();
  const [people, offices] = await Promise.all([listPeople("receptionist"), listOffices()]);
  return <PeopleView role="receptionist" people={people} offices={offices} currentUid={user.uid} />;
}
