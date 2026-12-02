import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { AppearanceSettings } from "@/components/appearance-settings";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Preferences for this device." />
      <AppearanceSettings />
    </>
  );
}
