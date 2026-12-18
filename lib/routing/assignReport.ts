import { prisma } from "@/lib/prisma";
import { departmentDueAt } from "@/lib/reports/slaConfig";
import { matchConstituency } from "@/ml/pipeline/location";
import {
  routingDepartmentForCategory,
  wingLabelForDepartment,
} from "./categoryMap";
import { loadRouting, type ConstituencyZone } from "./loadRouting";

export interface AssignmentResult {
  authority: {
    id: string;
    name: string;
    authorityBody: string | null;
    photoUrl?: string | null;
  };
  authorityBody: string;
  departmentKey: string;
  wing: string;
  zone: string | null;
  constituency: string | null;
  routingConfidence: "verified" | "partial_overlap" | "fallback";
  dueAt: Date;
}

const AUTHORITY_SELECT = {
  id: true,
  name: true,
  authorityBody: true,
  photoUrl: true,
} as const;

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const CONSTITUENCY_NAME_ALIASES: Record<string, string> = {
  kukatpalle: "Kukatpally",
  lalbahadurnagar: "L.B. Nagar",
  secunderabadcanttsc: "Cantonment",
};

function findZoneEntry(
  zones: ConstituencyZone[],
  constituencyName: string
): ConstituencyZone | undefined {
  const candidates = new Set(
    [constituencyName, CONSTITUENCY_NAME_ALIASES[normalizeName(constituencyName)]]
      .filter((v): v is string => !!v)
      .map(normalizeName)
  );
  return zones.find((z) => candidates.has(normalizeName(z.constituency)));
}

function agencyBodyForDepartment(authorityName: string): string {
  if (/HMWSSB/i.test(authorityName)) return "HMWSSB";
  if (/HYDRAA/i.test(authorityName)) return "HYDRAA";
  if (/Traffic Police/i.test(authorityName)) return "TRAFFIC_POLICE";
  return "GHMC";
}

export async function assignReport(input: {
  category: string;
  severity?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  constituencyName?: string | null;
}): Promise<AssignmentResult | null> {
  const routing = loadRouting();
  const departmentKey = routingDepartmentForCategory(input.category);
  const department = routing.departments[departmentKey];

  let constituencyName = input.constituencyName ?? null;
  if (
    !constituencyName &&
    typeof input.latitude === "number" &&
    typeof input.longitude === "number"
  ) {
    constituencyName =
      matchConstituency(input.latitude, input.longitude)?.acName ?? null;
  }

  const zoneEntry = constituencyName
    ? findZoneEntry(routing.constituencyZones, constituencyName)
    : undefined;

  const zone =
    zoneEntry && zoneEntry.confidence === "verified" ? zoneEntry.zone : null;
  const routingConfidence: AssignmentResult["routingConfidence"] =
    department?.authorityType === "corporation_wing"
      ? zoneEntry
        ? zoneEntry.confidence === "verified"
          ? "verified"
          : "partial_overlap"
        : "fallback"
      : "verified";

  let authorityBody: string;
  if (department?.authorityType === "police") {
    authorityBody = "TRAFFIC_POLICE";
  } else if (department?.authorityType === "state_agency") {
    authorityBody = agencyBodyForDepartment(department.authorityName);
  } else {
    authorityBody = zoneEntry?.corporation ?? "GHMC";
  }

  let authority = await prisma.user.findFirst({
    where: { role: "AUTHORITY", authorityBody },
    select: AUTHORITY_SELECT,
  });

  if (!authority && authorityBody !== "GHMC") {
    authority = await prisma.user.findFirst({
      where: { role: "AUTHORITY", authorityBody: "GHMC" },
      select: AUTHORITY_SELECT,
    });
  }

  if (!authority) return null;

  const resolvedBody = authority.authorityBody ?? authorityBody;

  return {
    authority: {
      id: authority.id,
      name: authority.name,
      authorityBody: resolvedBody,
      photoUrl: authority.photoUrl,
    },
    authorityBody: resolvedBody,
    departmentKey,
    wing: wingLabelForDepartment(departmentKey),
    zone,
    constituency: constituencyName,
    routingConfidence,
    dueAt: departmentDueAt(new Date(), input.severity),
  };
}
