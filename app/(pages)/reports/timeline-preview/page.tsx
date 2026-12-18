import { notFound } from "next/navigation";

import TimelinePreviewClient from "./TimelinePreviewClient";

export const dynamic = "force-dynamic";

export default function TimelinePreviewPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <TimelinePreviewClient />;
}
