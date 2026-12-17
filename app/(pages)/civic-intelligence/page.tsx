
import type { Metadata } from "next";
import { PageShell } from "@/components/global/AppSidebar";
import CivicIntelligenceClient from "./_components/CivicIntelligenceClient";

export const metadata: Metadata = {
  title: "Civic Hotspot Intelligence",
  description:
    "Discover civic issue concentrations, recurring problems, and unresolved hotspots across local areas.",
};

export default function CivicIntelligencePage() {
  return (
    <PageShell>
      <div className="mx-auto max-w-[1600px] px-4 py-6 lg:p-10">
        <div className="mb-6 lg:mb-10">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
            <span className="h-2 w-2 rounded-full bg-green-500" />
            CIVIC INTELLIGENCE
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl lg:text-4xl">
            Civic Hotspot Intelligence
          </h1>

          <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-500 sm:text-base">
            Identify recurring civic problems through geographic complaint
            clustering. Discover high-concentration areas, monitor unresolved
            issues, and understand what needs attention.
          </p>
        </div>

        <CivicIntelligenceClient />
      </div>
    </PageShell>
  );
}
