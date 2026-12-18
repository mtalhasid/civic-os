import { assignReport } from "../../lib/routing/assignReport";
import { prisma } from "../../lib/prisma";
import { matchConstituency } from "../../ml/pipeline/location";
import { routingDepartmentForCategory } from "../../lib/routing/categoryMap";

async function main() {
  const [latArg, lngArg, categoryArg] = process.argv.slice(2);
  const latitude = Number(latArg);
  const longitude = Number(lngArg);
  const category = categoryArg ?? "POTHOLES";

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    console.error("Usage: tsx scripts/try-routing.ts <lat> <lng> <category>");
    process.exitCode = 1;
    return;
  }

  const constituency = matchConstituency(latitude, longitude);
  const departmentKey = routingDepartmentForCategory(category);
  const assignment = await assignReport({
    category,
    latitude,
    longitude,
  });

  console.log(
    JSON.stringify(
      {
        input: { latitude, longitude, category },
        departmentKey,
        constituency: constituency?.acName ?? null,
        assignment: assignment
          ? {
              authority: assignment.authority.name,
              authorityBody: assignment.authorityBody,
              wing: assignment.wing,
              zone: assignment.zone,
              constituency: assignment.constituency,
              routingConfidence: assignment.routingConfidence,
              dueAt: assignment.dueAt.toISOString(),
            }
          : null,
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error("try-routing failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
