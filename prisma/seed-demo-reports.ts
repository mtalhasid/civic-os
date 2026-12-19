import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import type { Severity } from "@prisma/client";

import { assignReport } from "../lib/routing/assignReport";
import { matchConstituency } from "../ml/pipeline/location";
import {
  departmentDueAt,
  mlaResponseDueAt,
  postAcknowledgmentDueAt,
  reopenDueAt,
} from "../lib/reports/slaConfig";

const prisma = new PrismaClient();

const REPORTER_EMAIL = "mtalha.network@gmail.com";
const IMG = "/reports/seed";
const EXISTING = "/reports";

const DAY = 86_400_000;
const HOUR = 3_600_000;

function daysAgo(days: number, plusMs = 0): Date {
  return new Date(Date.now() - days * DAY + plusMs);
}

type EvSpec = {
  at: Date;
  actorName: string;
  actorRole: string;
  actorId?: string | null;
  action: string;
  note?: string;
};

type ReportSpec = {
  key: string;
  title: string;
  description: string;
  category: string;
  severity: Severity;
  areaName: string;
  lat: number;
  lng: number;
  expectConstituency: string;
  image: string;
  workImages?: string[];
  tags: string[];
  createdAt: Date;
  status:
    | "REPORTED"
    | "ASSIGNED"
    | "IN_PROGRESS"
    | "RESOLVED_PENDING_VERIFICATION"
    | "CONFIRMED_FIXED"
    | "REOPENED"
    | "REJECTED";
  events: EvSpec[];
  // scenario flags
  leaveUnassigned?: boolean; // REPORTED before department routing
  escalated?: { at: Date; mlaDueAt: Date };
  mlaAcknowledgedAt?: Date;
  fixPhotoUrl?: string;
  rejectionReason?: string;
  citizenVerified?: boolean;
  updatedAt: Date;
  upvotes?: number;
};

function ev(
  at: Date,
  actorName: string,
  actorRole: string,
  action: string,
  note?: string,
  actorId?: string | null
): EvSpec {
  return { at, actorName, actorRole, action, note, actorId };
}

async function main() {
  const reporter = await prisma.user.findUnique({
    where: { email: REPORTER_EMAIL },
  });
  const citizen =
    reporter ??
    (await prisma.user.findFirst({ where: { role: "CITIZEN" } }));
  if (!citizen) {
    throw new Error("No citizen user found to own the demo reports");
  }
  console.log(`Reporter: ${citizen.name} <${citizen.email}>`);

  // ---- resolve MLAs -----------------------------------------------------
  const constituencyNames = [
    "Sanathnagar",
    "Secunderabad",
    "Uppal",
    "Malakpet",
    "Malkajgiri",
  ];
  const mlaByConstituency = new Map<
    string,
    { id: string; name: string; constituency: string | null }
  >();
  for (const name of constituencyNames) {
    const mla = await prisma.mla.findFirst({
      where: { constituency: { equals: name, mode: "insensitive" } },
      select: { id: true, name: true, constituency: true },
    });
    if (!mla) throw new Error(`MLA not found for constituency ${name}`);
    mlaByConstituency.set(name.toLowerCase(), mla);
  }

  const citizenName = citizen.name || "Citizen";
  const citizenId = citizen.id;

  // ---- scenario definitions ----------------------------------------------
  // All "day" offsets are relative to each report's createdAt.
  const specs: ReportSpec[] = [];

  // R1 — Sanathnagar: fixed fast by department, citizen confirmed, no escalation
  {
    const created = daysAgo(6);
    const assignedAt = new Date(created.getTime() + 2 * HOUR);
    const startedAt = new Date(created.getTime() + DAY);
    const fixedAt = new Date(created.getTime() + 4 * DAY);
    const verifiedAt = new Date(fixedAt.getTime() + 5 * HOUR);
    specs.push({
      key: "r1-pothole-fixed",
      title: "Large water-filled pothole on Sanathnagar road",
      description:
        "A large pothole filled with rainwater has formed near the Yousufguda junction on Sanathnagar road. Vehicles swerve around it and it gets worse every time it rains. Two bikes have already skidded here this week.",
      category: "POTHOLES",
      severity: "HIGH",
      areaName: "Yousufguda Main Road",
      lat: 17.4312,
      lng: 78.4387,
      expectConstituency: "Sanathnagar",
      image: `${IMG}/pothole_water.jpg`,
      tags: ["pothole", "water-logged", "road-safety"],
      createdAt: created,
      status: "CONFIRMED_FIXED",
      citizenVerified: true,
      fixPhotoUrl: `${IMG}/fix_pothole.jpg`,
      updatedAt: verifiedAt,
      upvotes: 4,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA Talasani Srinivas Yadav informed for Sanathnagar."),
        ev(assignedAt, "CivicOS", "SYSTEM", "ASSIGNED", "Routed to Greater Hyderabad Municipal Corporation."),
        ev(startedAt, "GHMC Engineering Wing", "AUTHORITY", "STATUS_CHANGED", "Status changed to IN PROGRESS. Note: Crews assigned to this stretch."),
        ev(fixedAt, "GHMC Engineering Wing", "AUTHORITY", "FIX_PHOTO_UPLOADED", "Issue marked fixed. Awaiting citizen verification.", null),
        ev(verifiedAt, citizenName, "CITIZEN", "CITIZEN_VERIFIED", "Fix confirmed by citizen. Issue closed.", citizenId),
      ],
    });
  }

  // R2 — Sanathnagar: in progress, work photo attached
  {
    const created = daysAgo(3);
    const assignedAt = new Date(created.getTime() + 3 * HOUR);
    const startedAt = new Date(created.getTime() + DAY);
    const noteAt = new Date(created.getTime() + 2 * DAY);
    specs.push({
      key: "r2-streetlight-progress",
      title: "Streetlight pole damaged near Sanathnagar bus stand",
      description:
        "The streetlight pole opposite the Sanathnagar bus stand has a bent arm and the lamp is dead. The area is pitch dark after 8 PM and women waiting for buses have complained about safety.",
      category: "STREETLIGHT",
      severity: "MEDIUM",
      areaName: "Sanathnagar Bus Stand",
      lat: 17.436,
      lng: 78.447,
      expectConstituency: "Sanathnagar",
      image: `${IMG}/streetlight_wires.jpg`,
      workImages: [`${IMG}/work_streetlight.jpg`],
      tags: ["streetlight", "public-safety", "electricity"],
      createdAt: created,
      status: "IN_PROGRESS",
      updatedAt: noteAt,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA Talasani Srinivas Yadav informed for Sanathnagar."),
        ev(assignedAt, "CivicOS", "SYSTEM", "ASSIGNED", "Routed to Greater Hyderabad Municipal Corporation."),
        ev(startedAt, "GHMC Electrical Wing", "AUTHORITY", "STATUS_CHANGED", "Status changed to IN PROGRESS. Note: Repair crew scheduled."),
        ev(noteAt, "GHMC Electrical Wing", "AUTHORITY", "DEPARTMENT_NOTE", "Pole replacement ordered. Work expected to finish within two days. Night-crew photo attached."),
      ],
    });
  }

  // R3 — Sanathnagar: brand new report, still in assignment window
  {
    const created = daysAgo(0.3);
    specs.push({
      key: "r3-garbage-fresh",
      title: "Garbage bins overflowing near Chitrapuri temple",
      description:
        "The two public garbage bins near the Chitrapuri temple entrance have been overflowing for three days. Waste is spilling onto the road and attracting stray dogs. Nobody has collected it despite repeated complaints.",
      category: "GARBAGE",
      severity: "LOW",
      areaName: "Chitrapuri",
      lat: 17.428,
      lng: 78.442,
      expectConstituency: "Sanathnagar",
      image: `${IMG}/garbage_hyd.jpg`,
      tags: ["garbage", "sanitation", "overflowing-bin"],
      createdAt: created,
      status: "REPORTED",
      leaveUnassigned: true,
      updatedAt: created,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA Talasani Srinivas Yadav informed for Sanathnagar."),
      ],
    });
  }

  // R4 — Secunderabad: fixed by HMWSSB, awaiting citizen verification
  {
    const created = daysAgo(5);
    const assignedAt = new Date(created.getTime() + 3 * HOUR);
    const startedAt = new Date(created.getTime() + DAY);
    const fixedAt = new Date(created.getTime() + 3 * DAY);
    specs.push({
      key: "r4-water-leak-pending",
      title: "Water gushing from broken pipeline near Ravindra Nagar",
      description:
        "A water pipeline has burst near the Ravindra Nagar water tank and water is continuously gushing onto the road and into the storm drain. The road is waterlogged and pedestrians cannot cross.",
      category: "WATER_LEAKAGE",
      severity: "HIGH",
      areaName: "Ravindra Nagar",
      lat: 17.415,
      lng: 78.52,
      expectConstituency: "Secunderabad",
      image: `${IMG}/water_leak.jpg`,
      tags: ["water-leakage", "pipeline", "waterlogging"],
      createdAt: created,
      status: "RESOLVED_PENDING_VERIFICATION",
      fixPhotoUrl: `${IMG}/fix_water.jpg`,
      updatedAt: fixedAt,
      upvotes: 3,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA T. Padma Rao informed for Secunderabad."),
        ev(assignedAt, "CivicOS", "SYSTEM", "ASSIGNED", "Routed to Hyderabad Metropolitan Water Supply and Sewerage Board (HMWSSB)."),
        ev(startedAt, "HMWSSB", "AUTHORITY", "STATUS_CHANGED", "Status changed to IN PROGRESS. Note: Repair crew dispatched."),
        ev(fixedAt, "HMWSSB", "AUTHORITY", "FIX_PHOTO_UPLOADED", "Pipeline repaired and leak stopped. Awaiting citizen verification."),
      ],
    });
  }

  // R5 — Secunderabad: citizen reopened after bad fix, department retrying
  {
    const created = daysAgo(9);
    const assignedAt = new Date(created.getTime() + 4 * HOUR);
    const startedAt = new Date(created.getTime() + DAY);
    const fixedAt = new Date(created.getTime() + 5 * DAY);
    const reopenedAt = new Date(created.getTime() + 7 * DAY);
    const retryNoteAt = new Date(reopenedAt.getTime() + DAY);
    specs.push({
      key: "r5-drainage-reopened",
      title: "Stormwater drain choked near Jiyaguda",
      description:
        "The stormwater drain outside Jiyaguda is completely choked with silt and plastic waste. When it rains, water overflows into the road and shops on the ground floor get flooded. This has happened three monsoons in a row.",
      category: "DRAINAGE_SEWAGE",
      severity: "CRITICAL",
      areaName: "Jiyaguda",
      lat: 17.43,
      lng: 78.515,
      expectConstituency: "Secunderabad",
      image: `${IMG}/drain_choked.jpg`,
      workImages: [`${IMG}/work_drain.jpg`],
      fixPhotoUrl: `${IMG}/fix_drain.jpg`,
      tags: ["drainage", "flooding", "stormwater"],
      createdAt: created,
      status: "REOPENED",
      citizenVerified: false,
      updatedAt: retryNoteAt,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA T. Padma Rao informed for Secunderabad."),
        ev(assignedAt, "CivicOS", "SYSTEM", "ASSIGNED", "Routed to Greater Hyderabad Municipal Corporation."),
        ev(startedAt, "GHMC Storm Water Wing", "AUTHORITY", "STATUS_CHANGED", "Status changed to IN PROGRESS. Note: Desilting scheduled."),
        ev(fixedAt, "GHMC Storm Water Wing", "AUTHORITY", "FIX_PHOTO_UPLOADED", "Drain desilted and water flow restored. Awaiting citizen verification.", null),
        ev(reopenedAt, citizenName, "CITIZEN", "CITIZEN_REOPENED", "Reopened by citizen - fix not confirmed. Issue returned to In Progress.", citizenId),
        ev(retryNoteAt, "GHMC Storm Water Wing", "AUTHORITY", "DEPARTMENT_NOTE", "Acknowledged. Extended crew deployed to clear the downstream section this week."),
      ],
    });
  }

  // R6 — Secunderabad: full escalation → MLA ack → forward → fixed → confirmed
  {
    const created = daysAgo(14);
    const assignedAt = new Date(created.getTime() + 3 * HOUR);
    const startedAt = new Date(created.getTime() + 2 * DAY);
    const escAt = new Date(created.getTime() + 6 * DAY);
    const ackAt = new Date(escAt.getTime() + DAY);
    const fwdAt = new Date(ackAt.getTime() + 12 * HOUR);
    const fixedAt = new Date(created.getTime() + 11 * DAY);
    const verifiedAt = new Date(fixedAt.getTime() + 6 * HOUR);
    specs.push({
      key: "r6-traffic-escalated-fixed",
      title: "Traffic signal dead at Secunderabad junction for a week",
      description:
        "The traffic signal at the Secunderabad clock-tower junction has been completely dead for over a week. Two cars have collided there already and traffic police have been managing it manually during peak hours.",
      category: "TRAFFIC_SIGNAL",
      severity: "HIGH",
      areaName: "Clock Tower Junction",
      lat: 17.418,
      lng: 78.512,
      expectConstituency: "Secunderabad",
      image: `${IMG}/traffic_signal.jpg`,
      tags: ["traffic-signal", "junction", "safety"],
      createdAt: created,
      status: "CONFIRMED_FIXED",
      citizenVerified: true,
      escalated: {
        at: escAt,
        mlaDueAt: mlaResponseDueAt(escAt),
      },
      mlaAcknowledgedAt: ackAt,
      fixPhotoUrl: `${IMG}/fix_traffic.jpg`,
      updatedAt: verifiedAt,
      upvotes: 6,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA T. Padma Rao informed for Secunderabad."),
        ev(assignedAt, "CivicOS", "SYSTEM", "ASSIGNED", "Routed to Hyderabad Traffic Police."),
        ev(startedAt, "Traffic Police", "AUTHORITY", "STATUS_CHANGED", "Status changed to IN PROGRESS. Note: Signal inspection ordered."),
        ev(escAt, "CivicOS", "SYSTEM", "ESCALATED", "Issue escalated to T. Padma Rao: department deadline missed."),
        ev(escAt, "CivicOS", "SYSTEM", "MLA_NOTIFIED", "T. Padma Rao notified of the escalation."),
        ev(ackAt, "T. Padma Rao", "MLA", "MLA_ACKNOWLEDGED", "T. Padma Rao acknowledged this escalated report.", null),
        ev(fwdAt, "T. Padma Rao", "MLA", "MLA_FORWARDED", "T. Padma Rao forwarded the report to the department. Please prioritize this before the weekend rush."),
        ev(fixedAt, "Traffic Police", "AUTHORITY", "FIX_PHOTO_UPLOADED", "Signal controller replaced and tested. Awaiting citizen verification.", null),
        ev(verifiedAt, citizenName, "CITIZEN", "CITIZEN_VERIFIED", "Fix confirmed by citizen. Issue closed.", citizenId),
      ],
    });
  }

  // R7 — Uppal: escalated, MLA never responded, clock overdue
  {
    const created = daysAgo(11);
    const assignedAt = new Date(created.getTime() + 3 * HOUR);
    const startedAt = new Date(created.getTime() + DAY);
    const escAt = new Date(created.getTime() + 6 * DAY);
    const noteAt = new Date(created.getTime() + 9 * DAY);
    specs.push({
      key: "r7-roaddamage-no-ack",
      title: "Road collapsed near Uppal depot after heavy rains",
      description:
        "A section of road near the Uppal depot has collapsed and formed a deep crater. Two-wheelers are being diverted onto the footpath. This is a school route and children cross here every morning.",
      category: "ROAD_DAMAGE",
      severity: "CRITICAL",
      areaName: "Uppal Depot",
      lat: 17.4,
      lng: 78.58,
      expectConstituency: "Uppal",
      image: `${IMG}/road_collapsed.jpg`,
      workImages: [`${IMG}/work_roaddamage.jpg`],
      tags: ["road-collapse", "school-route", "critical"],
      createdAt: created,
      status: "IN_PROGRESS",
      escalated: {
        at: escAt,
        mlaDueAt: mlaResponseDueAt(escAt),
      },
      updatedAt: noteAt,
      upvotes: 8,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA Bandari Lakshma Reddy informed for Uppal."),
        ev(assignedAt, "CivicOS", "SYSTEM", "ASSIGNED", "Routed to Greater Hyderabad Municipal Corporation."),
        ev(startedAt, "GHMC Engineering Wing", "AUTHORITY", "STATUS_CHANGED", "Status changed to IN PROGRESS. Note: Emergency assessment ordered."),
        ev(escAt, "CivicOS", "SYSTEM", "ESCALATED", "Issue escalated to Bandari Lakshma Reddy: department deadline missed."),
        ev(escAt, "CivicOS", "SYSTEM", "MLA_NOTIFIED", "Bandari Lakshma Reddy notified of the escalation."),
        ev(noteAt, "GHMC Engineering Wing", "AUTHORITY", "DEPARTMENT_NOTE", "Repair crew awaiting MLA clearance for heavy machinery deployment on this stretch."),
      ],
    });
  }

  // R8 — Uppal: rejected by department, disputed by citizen, escalated
  {
    const created = daysAgo(10);
    const assignedAt = new Date(created.getTime() + 4 * HOUR);
    const startedAt = new Date(created.getTime() + DAY);
    const rejectedAt = new Date(created.getTime() + 4 * DAY);
    const disputedAt = new Date(rejectedAt.getTime() + DAY);
    specs.push({
      key: "r8-dumping-rejected-disputed",
      title: "Construction debris dumped on vacant plot off Uppal road",
      description:
        "A large heap of construction debris — broken bricks, concrete chunks and plastic — has been dumped on a vacant plot off Uppal road. It is blocking the footpath and residents are using it as a garbage tip.",
      category: "ILLEGAL_DUMPING",
      severity: "MEDIUM",
      areaName: "Vanasthalipuram",
      lat: 17.41,
      lng: 78.59,
      expectConstituency: "Uppal",
      image: `${IMG}/illegal_dump.jpg`,
      tags: ["illegal-dumping", "construction-debris", "footpath"],
      createdAt: created,
      status: "REJECTED",
      rejectionReason:
        "The reported site is on private property outside GHMC jurisdiction limits.",
      escalated: {
        at: disputedAt,
        mlaDueAt: mlaResponseDueAt(disputedAt),
      },
      updatedAt: disputedAt,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA Bandari Lakshma Reddy informed for Uppal."),
        ev(assignedAt, "CivicOS", "SYSTEM", "ASSIGNED", "Routed to Greater Hyderabad Municipal Corporation."),
        ev(startedAt, "GHMC Sanitation Wing", "AUTHORITY", "STATUS_CHANGED", "Status changed to IN PROGRESS. Note: Site inspection ordered."),
        ev(rejectedAt, "GHMC Sanitation Wing", "AUTHORITY", "REJECTED", "Issue rejected. Reason: The reported site is on private property outside GHMC jurisdiction limits."),
        ev(disputedAt, citizenName, "CITIZEN", "ESCALATED", "Issue escalated to Bandari Lakshma Reddy: department deadline missed. Citizen disputed the rejection; escalated immediately.", citizenId),
        ev(disputedAt, citizenName, "CITIZEN", "MLA_NOTIFIED", "Bandari Lakshma Reddy notified of the escalation. Citizen disputed the rejection; escalated immediately.", citizenId),
        ev(disputedAt, citizenName, "CITIZEN", "REJECTION_DISPUTED", "Citizen disputed the rejection.", citizenId),
      ],
    });
  }

  // R9 — Malakpet: proactive MLA follow-up, no escalation
  {
    const created = daysAgo(4);
    const assignedAt = new Date(created.getTime() + 2 * HOUR);
    const mlaAt = new Date(created.getTime() + DAY);
    const startedAt = new Date(created.getTime() + 2 * DAY);
    specs.push({
      key: "r9-encroachment-proactive-mla",
      title: "Shops encroaching footpath on Malakpet main road",
      description:
        "Several shops on Malakpet main road have extended their display racks and storage deep into the footpath, leaving pedestrians to walk on the road. The encroachment has been growing for months.",
      category: "ENCROACHMENT",
      severity: "MEDIUM",
      areaName: "Malakpet Main Road",
      lat: 17.37,
      lng: 78.5,
      expectConstituency: "Malakpet",
      image: `${IMG}/encroachment.jpg`,
      workImages: [`${IMG}/work_encroachment.jpg`],
      tags: ["encroachment", "footpath", "shops"],
      createdAt: created,
      status: "IN_PROGRESS",
      updatedAt: startedAt,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA Ahmed Bin Abdullah Balala informed for Malakpet."),
        ev(assignedAt, "CivicOS", "SYSTEM", "ASSIGNED", "Routed to Greater Hyderabad Municipal Corporation."),
        ev(mlaAt, "Ahmed Bin Abdullah Balala", "MLA", "MLA_FOLLOWED_UP", "Ahmed Bin Abdullah Balala followed up this report proactively. Requested an inspection team visit this week.", null),
        ev(startedAt, "GHMC Town Planning Wing", "AUTHORITY", "STATUS_CHANGED", "Status changed to IN PROGRESS. Note: Encroachment survey team deployed."),
      ],
    });
  }

  // R10 — Malkajgiri: assigned, waiting for department
  {
    const created = daysAgo(2);
    const assignedAt = new Date(created.getTime() + 3 * HOUR);
    specs.push({
      key: "r10-flooding-assigned",
      title: "Street flooded near Malkajgiri bus depot after rain",
      description:
        "After yesterday's rain the street outside the Malkajgiri bus depot is still flooded with stagnant water. The drain near the depot entrance is blocked and water has entered two ground-floor shops.",
      category: "FLOODING",
      severity: "HIGH",
      areaName: "Malkajgiri Bus Depot",
      lat: 17.445,
      lng: 78.53,
      expectConstituency: "Malkajgiri",
      image: `${IMG}/flooded_street.jpg`,
      tags: ["flooding", "waterlogging", "drainage"],
      createdAt: created,
      status: "ASSIGNED",
      updatedAt: assignedAt,
      events: [
        ev(created, citizenName, "CITIZEN", "REPORTED", undefined, citizenId),
        ev(created, "CivicOS", "SYSTEM", "MLA_INFORMED", "MLA Marri Rajashekar Reddy informed for Malkajgiri."),
        ev(assignedAt, "CivicOS", "SYSTEM", "ASSIGNED", "Routed to Greater Hyderabad Municipal Corporation."),
      ],
    });
  }

  // ---- seed ----------------------------------------------------------------
  const otherCitizens = await prisma.user.findMany({
    where: { role: "CITIZEN", id: { not: citizenId } },
    select: { id: true },
    take: 60,
  });

  const createdIds: string[] = [];

  for (const spec of specs) {
    const constituency = matchConstituency(spec.lat, spec.lng);
    if (
      !constituency ||
      constituency.acName.toLowerCase() !== spec.expectConstituency.toLowerCase()
    ) {
      throw new Error(
        `${spec.key}: coords (${spec.lat},${spec.lng}) matched "${constituency?.acName}", expected "${spec.expectConstituency}"`
      );
    }
    const mla = mlaByConstituency.get(constituency.acName.toLowerCase());
    if (!mla) throw new Error(`${spec.key}: no MLA row for ${constituency.acName}`);

    const assignment = spec.leaveUnassigned
      ? null
      : await assignReport({
          category: spec.category,
          severity: spec.severity,
          latitude: spec.lat,
          longitude: spec.lng,
          constituencyName: constituency.acName,
        });
    if (!spec.leaveUnassigned && !assignment) {
      throw new Error(`${spec.key}: assignReport returned null`);
    }

    // department SLA due date anchored to report creation, not seed time
    const baseDueAt = spec.leaveUnassigned
      ? null
      : departmentDueAt(spec.createdAt, spec.severity);

    const report = await prisma.report.create({
      data: {
        title: spec.title,
        description: spec.description,
        category: spec.category as any,
        status: spec.status,
        severity: spec.severity,
        tags: spec.tags,
        areaName: spec.areaName,
        latitude: spec.lat,
        longitude: spec.lng,
        mapAreaText: spec.areaName,
        locationText: `${spec.areaName}, Hyderabad`,
        reporterName: citizenName,
        locationSource: "GPS",
        locationAccuracyM: 8 + Math.floor(Math.random() * 30),
        assignedMlaId: mla.id,
        mlaName: mla.name,
        constituencyName: constituency.acName,
        assignedAuthorityId: assignment?.authority.id ?? null,
        assignedWing: assignment?.wing ?? null,
        assignedZone: assignment?.zone ?? null,
        routingConfidence: assignment?.routingConfidence ?? null,
        dueAt: spec.status === "CONFIRMED_FIXED" || spec.status === "REJECTED"
          ? baseDueAt
          : spec.status === "REOPENED"
            ? reopenDueAt(
                spec.events.find((e) => e.action === "CITIZEN_REOPENED")?.at ??
                  spec.createdAt
              )
            : spec.mlaAcknowledgedAt
              ? postAcknowledgmentDueAt(spec.mlaAcknowledgedAt)
              : spec.status === "REPORTED" || spec.leaveUnassigned
                ? null
                : baseDueAt,
        escalated: !!spec.escalated,
        escalatedAt: spec.escalated?.at ?? null,
        mlaDueAt: spec.escalated?.mlaDueAt ?? null,
        mlaInformedAt: spec.createdAt,
        mlaAcknowledgedAt: spec.mlaAcknowledgedAt ?? null,
        fixPhotoUrl: spec.fixPhotoUrl ?? null,
        rejectionReason: spec.rejectionReason ?? null,
        citizenVerified: spec.citizenVerified ?? null,
        upvoteCount: spec.upvotes ?? 0,
        aiConfidence: 0.86 + Math.random() * 0.11,
        categorySource: "VISION",
        needsReview: false,
        createdById: citizenId,
        reportSource: "WEB",
        createdAt: spec.createdAt,
        images: {
          create: [
            { url: spec.image, isMain: true },
            ...(spec.workImages ?? []).map((url) => ({
              url,
              isMain: false,
            })),
            ...(spec.fixPhotoUrl
              ? [{ url: spec.fixPhotoUrl, isMain: false }]
              : []),
          ],
        },
      },
    });

    // actorId for AUTHORITY events = the routed authority user; MLA events = the MLA's user account
    const authUserId = assignment?.authority.id ?? null;
    const mlaUser = await prisma.user.findFirst({
      where: { role: "AUTHORITY", authorityBody: "MLA", mlaId: mla.id },
      select: { id: true },
    });

    await prisma.issueTimeline.createMany({
      data: spec.events.map((e) => ({
        issueId: report.id,
        actorId:
          e.actorRole === "AUTHORITY"
            ? authUserId
            : e.actorRole === "MLA"
              ? (mlaUser?.id ?? null)
              : (e.actorId ?? null),
        actorName:
          e.actorRole === "AUTHORITY"
            ? (assignment?.authority.name ?? e.actorName)
            : e.actorName,
        actorRole: e.actorRole,
        action: e.action as any,
        note:
          e.action === "ASSIGNED" && e.actorRole === "SYSTEM"
            ? `Routed to ${assignment?.authority.name ?? "the department"}.`
            : e.note ?? null,
        createdAt: e.at,
      })),
    });

    // upvotes from other citizens
    if (spec.upvotes && spec.upvotes > 0 && otherCitizens.length > 0) {
      const shuffled = [...otherCitizens].sort(() => Math.random() - 0.5);
      await prisma.upvote.createMany({
        data: shuffled.slice(0, spec.upvotes).map((u) => ({
          issueId: report.id,
          userId: u.id,
        })),
      });
    }

    // backdate updatedAt to last activity (Prisma @updatedAt can't be set on create)
    await prisma.$executeRaw`UPDATE "Report" SET "updatedAt" = ${spec.updatedAt} WHERE id = ${report.id}`;

    createdIds.push(report.id);
    console.log(
      `  ✓ ${spec.key} → ${spec.status} | ${constituency.acName} | ${mla.name} | ${assignment?.authorityBody ?? "unassigned"}`
    );
  }

  console.log(`\nSeeded ${createdIds.length} demo reports.`);
  console.log("IDs:", createdIds.join(", "));
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
