import type { Metadata } from "next";
import { PageShell } from "@/components/global/AppSidebar";
import SmartRouteClient from "@/app/(pages)/smart-route/_components/SmartRouteClient";

export const metadata: Metadata = { title: "AI Smart Route" };

export default function SmartRoutePage() {
  return (
    <PageShell>
      <div className="px-4 py-6 lg:p-10 max-w-full overflow-x-hidden">
        <div className="mb-6 lg:mb-10">
          <h1 className="text-2xl lg:text-4xl font-bold text-gray-900 dark:text-white tracking-tight mb-2">AI Smart Route</h1>
          <p className="text-gray-500 dark:text-gray-300 font-medium">
            Describe your route in plain English - we&apos;ll check it against all open civic issues and warn you of anything in your path.
          </p>
        </div>

        <SmartRouteClient />
      </div>
    </PageShell>
  );
}
