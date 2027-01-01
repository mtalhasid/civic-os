
import { NextRequest, NextResponse } from "next/server";
import {
  Prisma,
  ReportCategory,
  Severity,
} from "@prisma/client";

import { prisma } from "@/server/db/prisma";
import { requireServerSession } from "@/server/auth/session";
import { assignReport } from "@/server/routing/assignReport";
import { validateLocation } from "@/server/ml/location";
import { findMlaRecordByConstituency } from "@/server/stats/mlaStats";
import { notifyOnReportCreatedAsync } from "@/server/notifications/notifyOnReportCreated";

type DraftPayload = {
  reportData: {
    title: string;
    description: string;
    category: ReportCategory;
    severity: Severity;
    tags: string[];
    aiConfidence: number;
    categorySource: string;
    needsReview: boolean;
    detections: unknown[];
  };
  locationData: {
    ward?: {
      wardNo?: number;
      wardName?: string;
    };
    constituency?: {
      acName?: string;
    };
  } | null;
  mlaData: {
    name?: string;
    party?: string;
  } | null;
  latitude: number | null;
  longitude: number | null;
  locationSource: "GPS" | "EXIF" | "MANUAL" | null;
  accuracyMeters: number | null;
  pipelineRunId: string;
};

const CATEGORY_VALUES = Object.values(ReportCategory);
const SEVERITY_VALUES = Object.values(Severity);

function errorResponse(message: string, status: number) {
  return NextResponse.json(
    { success: false, error: message },
    { status },
  );
}

function isValidCoordinate(lat: number, lng: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export async function POST(req: NextRequest) {
  try {
    // 1. Authentication
    const session = await requireServerSession();

    if (!session?.user?.id) {
      return errorResponse("Unauthorized", 401);
    }

    const userId = session.user.id;

    // 2. Parse request
    let body: Record<string, unknown>;

    try {
      body = await req.json();
    } catch {
      return errorResponse("Invalid JSON request", 400);
    }

    const draftId =
      typeof body.draftId === "string"
        ? body.draftId.trim()
        : "";

    if (!draftId) {
      return errorResponse("Draft ID is required", 400);
    }

    // 3. Retrieve the citizen's draft
    const draft = await prisma.mlReportDraft.findFirst({
      where: {
        id: draftId,
        userId,
      },
    });

    if (!draft) {
      return errorResponse("Draft not found", 404);
    }

    if (draft.status === "PUBLISHED") {
      return errorResponse(
        "This draft has already been published",
        409,
      );
    }

    if (draft.status === "EXPIRED") {
      return errorResponse("This draft has expired", 410);
    }

    const now = new Date();

    if (draft.expiresAt <= now) {
      await prisma.mlReportDraft.updateMany({
        where: {
          id: draft.id,
          userId,
          status: "DRAFT",
        },
        data: {
          status: "EXPIRED",
        },
      });

      return errorResponse(
        "This draft has expired. Please upload again.",
        410,
      );
    }

    const payload = draft.payload as unknown as DraftPayload;
    const original = payload.reportData;

    if (
      !original ||
      !payload.pipelineRunId ||
      !original.detections
    ) {
      return errorResponse("Draft data is incomplete", 400);
    }

    // 4. Validate citizen-edited fields
    const title =
      typeof body.title === "string"
        ? body.title.trim()
        : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : "";

    const areaName =
      typeof body.areaName === "string"
        ? body.areaName.trim()
        : "";

    const category =
      typeof body.category === "string"
        ? body.category.trim()
        : "";

    const severity =
      typeof body.severity === "string"
        ? body.severity.trim()
        : "";

    if (!title || title.length > 200) {
      return errorResponse(
        "Title is required and must be under 200 characters",
        400,
      );
    }

    if (!description || description.length > 5000) {
      return errorResponse(
        "Description is required and must be under 5000 characters",
        400,
      );
    }

    // Citizens can enter their own locality or area name.
    // Constituency and authority routing are determined separately
    // using validated coordinates whenever available.
    if (!areaName || areaName.length > 150) {
      return errorResponse(
        "Area or location name is required and must be under 150 characters.",
        400,
      );
    }

    if (!CATEGORY_VALUES.includes(category as ReportCategory)) {
      return errorResponse("Invalid report category", 400);
    }

    if (!SEVERITY_VALUES.includes(severity as Severity)) {
      return errorResponse("Invalid report severity", 400);
    }

    let tags = original.tags;

    if (body.tags !== undefined) {
      if (
        !Array.isArray(body.tags) ||
        body.tags.length > 20 ||
        !body.tags.every(
          (tag) =>
            typeof tag === "string" &&
            tag.trim().length > 0 &&
            tag.trim().length <= 40,
        )
      ) {
        return errorResponse("Invalid tags", 400);
      }

      tags = [
        ...new Set(
          body.tags.map((tag: string) => tag.trim()),
        ),
      ];
    }

    // 5. Validate edited coordinates
    const latitude =
      body.latitude === null
        ? null
        : body.latitude === undefined
          ? payload.latitude
          : Number(body.latitude);

    const longitude =
      body.longitude === null
        ? null
        : body.longitude === undefined
          ? payload.longitude
          : Number(body.longitude);

    if ((latitude === null) !== (longitude === null)) {
      return errorResponse(
        "Both latitude and longitude are required together",
        400,
      );
    }

    if (
      latitude !== null &&
      longitude !== null &&
      !isValidCoordinate(latitude, longitude)
    ) {
      return errorResponse("Invalid coordinates", 400);
    }

    const coordinatesChanged =
      latitude !== payload.latitude ||
      longitude !== payload.longitude;

    let validatedLocation = null;

    if (latitude !== null && longitude !== null) {
      validatedLocation = validateLocation(
        latitude,
        longitude,
        coordinatesChanged
          ? "MANUAL"
          : payload.locationSource ?? "GPS",
        coordinatesChanged
          ? undefined
          : payload.accuracyMeters ?? undefined,
      );

      if (!validatedLocation.isValid) {
        return errorResponse(
          "The selected coordinates are outside the supported GHMC area. Please choose a valid location.",
          400,
        );
      }
    }

    const wardName =
      validatedLocation?.ward?.wardName ??
      (latitude === payload.latitude &&
      longitude === payload.longitude
        ? payload.locationData?.ward?.wardName ?? null
        : null);

    const wardNo =
      validatedLocation?.ward?.wardNo ??
      (latitude === payload.latitude &&
      longitude === payload.longitude
        ? payload.locationData?.ward?.wardNo ?? null
        : null);

    const constituencyName =
      validatedLocation?.constituency?.acName ??
      (latitude === payload.latitude &&
      longitude === payload.longitude
        ? payload.locationData?.constituency?.acName ?? null
        : null);

    // 6. Recalculate MLA and authority using final coordinates
    const mla = await findMlaRecordByConstituency(
      constituencyName,
    );

    const assignment = await assignReport({
      category,
      severity,
      latitude,
      longitude,
      constituencyName,
    });

    const locationSource =
      latitude === null
        ? "MANUAL"
        : validatedLocation?.locationSource ?? "MANUAL";

    const locationAccuracyM =
      coordinatesChanged || latitude === null
        ? null
        : payload.accuracyMeters;

    const ward = wardName
      ? await prisma.ward.findUnique({
          where: {
            name: wardName,
          },
          select: {
            id: true,
          },
        })
      : null;

    const actorName = session.user.name?.trim() || "Citizen";

    // 7. Atomically claim the draft and publish
    const result = await prisma.$transaction(
      async (tx) => {
        const claimed = await tx.mlReportDraft.updateMany({
          where: {
            id: draft.id,
            userId,
            status: "DRAFT",
            expiresAt: {
              gt: new Date(),
            },
          },
          data: {
            status: "PUBLISHED",
          },
        });

        if (claimed.count !== 1) {
          throw new Error("DRAFT_ALREADY_CLAIMED");
        }

        const report = await tx.report.create({
          data: {
            title,
            description,
            category: category as ReportCategory,
            severity: severity as Severity,
            tags,

            areaName,
            latitude,
            longitude,
            wardId: ward?.id ?? null,

            assignedMlaId: mla?.id ?? null,
            mlaName: mla?.name ?? null,
            constituencyName:
              mla?.constituency ?? constituencyName,

            assignedAuthorityId:
              assignment?.authority.id ?? null,
            dueAt: assignment?.dueAt ?? null,
            assignedWing: assignment?.wing ?? null,
            assignedZone: assignment?.zone ?? null,
            routingConfidence:
              assignment?.routingConfidence ?? null,

            createdById: userId,
            reportSource: "WEB",
            citizenPhotoUrl: draft.imageUrl,

            // Save the image in the ReportImage relation too.
            // Report cards and detail pages can read report.images.
            images: draft.imageUrl
              ? {
                  create: [
                    {
                      url: draft.imageUrl,
                      isMain: true,
                    },
                  ],
                }
              : undefined,

            // Trusted ML metadata comes only from the saved draft.
            aiConfidence: original.aiConfidence,
            categorySource: original.categorySource,
            needsReview: original.needsReview,

            locationSource,
            locationAccuracyM,

            mapAreaText: areaName,
            locationText:
              typeof body.locationText === "string"
                ? body.locationText.trim().slice(0, 300)
                : null,

            status: "REPORTED",
          },
          include: {
            createdBy: {
              select: {
                id: true,
                name: true,
                role: true,
              },
            },
            images: true,
          },
        });

        await tx.issueTimeline.create({
          data: {
            issueId: report.id,
            actorId: userId,
            actorName,
            actorRole: "CITIZEN",
            action: "REPORTED",
            note: `Reported via ML pipeline: ${original.category}`,
          },
        });

        if (mla?.name) {
          await tx.issueTimeline.create({
            data: {
              issueId: report.id,
              actorId: null,
              actorName: "CivicOS",
              actorRole: "SYSTEM",
              action: "MLA_INFORMED",
              note: `MLA ${mla.name} informed${
                constituencyName
                  ? ` for ${constituencyName}`
                  : ""
              }.`,
            },
          });
        }

        // Update the original PipelineRun rather than creating another.
        const pipelineUpdate = await tx.pipelineRun.updateMany({
          where: {
            id: payload.pipelineRunId,
            userId,
            outcome: "DRAFT",
          },
          data: {
            outcome: "ACCEPTED",
            reportId: report.id,
            finalCategory: category as ReportCategory,
          },
        });

        if (pipelineUpdate.count !== 1) {
          throw new Error("PIPELINE_RUN_NOT_FOUND");
        }

        await tx.mlReportDraft.update({
          where: {
            id: draft.id,
          },
          data: {
            publishedReportId: report.id,
          },
        });

        return report;
      },
      {
        maxWait: 10000,
        timeout: 20000,
      },
    );

    // 8. Notify only after the transaction commits.
    await notifyOnReportCreatedAsync({
      id: result.id,
      title: result.title,
      areaName: result.areaName,
      category: result.category,
      imageUrl: result.citizenPhotoUrl ?? undefined,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Report published successfully",
        reportId: result.id,
        report: result,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "DRAFT_ALREADY_CLAIMED") {
        return errorResponse(
          "This draft has already been published or expired",
          409,
        );
      }

      if (error.message === "PIPELINE_RUN_NOT_FOUND") {
        console.error(
          "[ML Publish] Pipeline run not found",
        );

        return errorResponse(
          "Unable to publish this draft. Please contact support.",
          409,
        );
      }
    }

    console.error("[ML Publish] Error:", error);

    return errorResponse(
      "Failed to publish report",
      500,
    );
  }
}
