
/**
 * ML Pipeline Upload API
 *
 * POST /api/ml/upload
 * Returns streaming NDJSON progress events and a final result.
 */

import { NextRequest } from "next/server";
import { requireServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, recordPipelineRun } from "@/ml/pipeline/run";
import { runPipelineStreaming } from "@/ml/pipeline/run-streaming";
import { uploadImage } from "@/ml/pipeline/storage";
import { extractGpsFromExif } from "@/ml/pipeline/exif";
import { notifyOnReportCreatedAsync } from "@/lib/notifications/notifyOnReportCreated";
import { findMlaRecordByConstituency } from "@/lib/stats/mlaStats";
import { assignReport } from "@/lib/routing/assignReport";

export const maxDuration = 60;

const NDJSON_HEADERS = {
  "Content-Type": "application/x-ndjson",
};

function serverErrorEvent() {
  return {
    step: "error",
    status: "failed",
    message: "Something went wrong, please try again",
    errorType: "server",
  };
}

export async function POST(req: NextRequest) {
  try {
    // ----- Authentication -----

    const session = await requireServerSession();

    if (!session?.user?.id) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }) + "\n",
        { status: 401, headers: NDJSON_HEADERS }
      );
    }

    const userId = session.user.id;

    // ----- Rate Limiting -----

    const rateLimit = await checkRateLimit(userId);

    if (!rateLimit.allowed) {
      return new Response(
        JSON.stringify({
          error: "Rate limit exceeded",
          message: "You can only upload 10 images per hour. Please try again later.",
          resetAt: rateLimit.resetAt.toISOString(),
        }) + "\n",
        {
          status: 429,
          headers: {
            ...NDJSON_HEADERS,
            "X-RateLimit-Limit": "10",
            "X-RateLimit-Remaining": "0",
            "X-RateLimit-Reset": rateLimit.resetAt.toISOString(),
          },
        }
      );
    }

    // ----- Parse Form Data -----

    const formData = await req.formData();
    const imageFile = formData.get("image") as File | null;

    if (!imageFile) {
      return new Response(
        JSON.stringify({ error: "No image file provided" }) + "\n",
        { status: 400, headers: NDJSON_HEADERS }
      );
    }

    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(imageFile.type)) {
      return new Response(
        JSON.stringify({
          error: "Invalid file type. Only JPEG, PNG, and WebP images are allowed.",
        }) + "\n",
        { status: 400, headers: NDJSON_HEADERS }
      );
    }

    const maxSize = 10 * 1024 * 1024;

    if (imageFile.size > maxSize) {
      return new Response(
        JSON.stringify({
          error: "File too large. Maximum size is 10MB.",
        }) + "\n",
        { status: 400, headers: NDJSON_HEADERS }
      );
    }

    const arrayBuffer = await imageFile.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuffer);

    // ----- Location Data -----

    let latitude = formData.get("latitude")
      ? Number(formData.get("latitude"))
      : undefined;

    let longitude = formData.get("longitude")
      ? Number(formData.get("longitude"))
      : undefined;

    let locationSource =
      (formData.get("locationSource") as
        | "GPS"
        | "EXIF"
        | "MANUAL") || undefined;

    const accuracyMeters = formData.get("accuracyMeters")
      ? Number(formData.get("accuracyMeters"))
      : undefined;

    if (latitude === undefined || longitude === undefined) {
      const exifGps = await extractGpsFromExif(imageBuffer);

      if (exifGps) {
        latitude = exifGps.latitude;
        longitude = exifGps.longitude;
        locationSource = "EXIF";
      }
    }

    // ----- Streaming Pipeline -----

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        let reportData: any = null;
        let locationData: any = null;
        let mlaData: any = null;
        let pipelineRecorded = false;

        try {
          for await (const event of runPipelineStreaming({
            imageBuffer,
            mimeType: imageFile.type,
            userId,
            latitude,
            longitude,
            locationSource,
            accuracyMeters,
          })) {
            controller.enqueue(
              encoder.encode(JSON.stringify(event) + "\n")
            );

            if (event.data?.reportData) {
              reportData = event.data.reportData;
            }

            if (event.data?.location) {
              locationData = event.data.location;
            }

            if (event.data?.mla) {
              mlaData = event.data.mla;
            }

            // Stop on either a genuine rejection or a server failure.
            if (event.status === "failed") {
              await recordPipelineRun(userId, false);
              pipelineRecorded = true;
              controller.close();
              return;
            }
          }

          if (!reportData) {
            await recordPipelineRun(userId, false);
            pipelineRecorded = true;

            controller.enqueue(
              encoder.encode(
                JSON.stringify(serverErrorEvent()) + "\n"
              )
            );

            controller.close();
            return;
          }

          // ----- Upload Image -----

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                step: "upload",
                status: "running",
                message: "Saving photo...",
              }) + "\n"
            )
          );

          let imageUrl: string | undefined;
          const uploadStart = Date.now();

          if (process.env.BLOB_READ_WRITE_TOKEN) {
            try {
              const uploadResult = await uploadImage(
                imageBuffer,
                imageFile.type,
                userId
              );

              imageUrl = uploadResult.url;

              controller.enqueue(
                encoder.encode(
                  JSON.stringify({
                    step: "upload",
                    status: "done",
                    message: "Photo saved",
                    ms: Date.now() - uploadStart,
                  }) + "\n"
                )
              );
            } catch (uploadError) {
              console.error("Failed to upload image:", uploadError);

              controller.enqueue(
                encoder.encode(
                  JSON.stringify({
                    step: "upload",
                    status: "done",
                    message: "Photo upload skipped",
                    detail: "Continuing without image storage",
                  }) + "\n"
                )
              );
            }
          } else {
            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  step: "upload",
                  status: "done",
                  message: "Photo upload unavailable",
                  detail: "Storage not configured",
                }) + "\n"
              )
            );
          }

          // ----- Create Report -----

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                step: "database",
                status: "running",
                message: "Publishing report...",
              }) + "\n"
            )
          );

          const dbStart = Date.now();
          const dbMla = await findMlaRecordByConstituency(
            locationData?.constituency?.acName
          );

          const assignment = await assignReport({
            category: reportData.category,
            severity: reportData.severity,
            latitude,
            longitude,
            constituencyName: locationData?.constituency?.acName ?? null,
          });

          const publishedAt = new Date();
          const resolvedMlaName = dbMla?.name ?? mlaData?.name ?? null;

          const report = await prisma.report.create({
            data: {
              title: reportData.title,
              description: reportData.description,
              category: reportData.category as any,
              severity: reportData.severity as any,
              tags: reportData.tags,

              areaName: locationData?.ward?.wardName || "Unknown",
              assignedMlaId: dbMla?.id ?? null,
              constituencyName:
                dbMla?.constituency ?? locationData?.constituency?.acName,
              mlaName: resolvedMlaName,
              assignedAuthorityId: assignment?.authority.id ?? null,
              dueAt: assignment?.dueAt ?? null,
              assignedWing: assignment?.wing ?? null,
              assignedZone: assignment?.zone ?? null,
              routingConfidence: assignment?.routingConfidence ?? null,
              mlaInformedAt: resolvedMlaName ? publishedAt : null,
              latitude,
              longitude,
              locationSource: locationSource as any,
              locationAccuracyM: accuracyMeters,

              aiConfidence: reportData.aiConfidence,
              categorySource: reportData.categorySource as any,
              needsReview: reportData.needsReview,

              createdById: userId,
              reportSource: "WEB",

              images: imageUrl
                ? {
                    create: [
                      {
                        url: imageUrl,
                        isMain: true,
                      },
                    ],
                  }
                : undefined,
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

          await prisma.issueTimeline.create({
            data: {
              issueId: report.id,
              actorId: userId,
              actorName: session.user.name || "Citizen",
              actorRole: "CITIZEN",
              action: "REPORTED",
              note: `Reported via ML pipeline: ${reportData.category}`,
            },
          });

          if (resolvedMlaName) {
            await prisma.issueTimeline.create({
              data: {
                issueId: report.id,
                actorId: null,
                actorName: "CivicOS",
                actorRole: "SYSTEM",
                action: "MLA_INFORMED",
                note: `MLA ${resolvedMlaName} informed${
                  report.constituencyName
                    ? ` for ${report.constituencyName}`
                    : ""
                }.`,
              },
            });
          }

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                step: "assign",
                status: "done",
                message: "Department assigned",
                detail: assignment?.authority.name ?? "No authority seeded",
                ms: Date.now() - dbStart,
              }) + "\n"
            )
          );

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                step: "mla",
                status: "done",
                message: "MLA informed",
                detail: resolvedMlaName ?? "No MLA mapped",
                ms: Date.now() - dbStart,
              }) + "\n"
            )
          );

          await recordPipelineRun(userId, true, report.id);
          pipelineRecorded = true;

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                step: "database",
                status: "done",
                message: "Report published",
                detail: `Created report #${report.id}`,
                ms: Date.now() - dbStart,
              }) + "\n"
            )
          );

          notifyOnReportCreatedAsync(report).catch((err) => {
            console.error("Failed to send notification:", err);
          });

          // ----- Final Success -----

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                step: "success",
                status: "done",
                message: "Report created successfully!",
                data: {
                  success: true,
                  reportId: report.id,
                  report: {
                    id: report.id,
                    title: report.title,
                    description: report.description,
                    category: report.category,
                    severity: report.severity,
                    areaName: report.areaName,
                    constituencyName: report.constituencyName,
                    mlaName: report.mlaName,
                    wardName: locationData?.ward?.wardName,
                    wardNo: locationData?.ward?.wardNo,
                    aiConfidence: report.aiConfidence,
                    needsReview: report.needsReview,
                    imageUrl,
                    tags: reportData.tags,
                    createdAt: report.createdAt,
                  },
                },
              }) + "\n"
            )
          );

          controller.close();
        } catch (error) {
          console.error("ML upload stream failed:", error);

          if (!pipelineRecorded) {
            try {
              await recordPipelineRun(userId, false);
            } catch (recordError) {
              console.error("Failed to record pipeline failure:", recordError);
            }
          }

          controller.enqueue(
            encoder.encode(
              JSON.stringify(serverErrorEvent()) + "\n"
            )
          );

          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        ...NDJSON_HEADERS,
        "Transfer-Encoding": "chunked",
        "X-RateLimit-Remaining": String(rateLimit.remaining - 1),
        "X-RateLimit-Reset": rateLimit.resetAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("ML Upload Error:", error);

    return new Response(
      JSON.stringify(serverErrorEvent()) + "\n",
      {
        status: 500,
        headers: NDJSON_HEADERS,
      }
    );
  }
}
