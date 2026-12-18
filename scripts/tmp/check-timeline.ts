import { buildTimeline } from "../../lib/reports/timeline";
import { buildFixtures } from "../../app/(pages)/reports/_components/timeline/fixtures";

for (const f of buildFixtures()) {
  const t = buildTimeline(f.report as never, f.events as never, f.authorities as never);
  console.log(`\n=== ${f.id} ===`);
  console.log("status:", t.statusLabel, "| clock:", t.clock?.kind, t.clock?.label, "| events:", t.events.length);
  for (const e of t.events) console.log(" -", e.kind, "|", e.title, "|", e.actor.type, e.actor.name, e.actor.imageUrl);
  for (const c of t.connectors) console.log("   conn:", c.variant, c.label ?? "");
}
