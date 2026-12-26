
import { NextRequest } from "next/server";
import type { Prisma, ReportCategory, Severity } from "@prisma/client";
import { prisma } from "@/server/db/prisma";
import { requireServerSession } from "@/server/auth/session";
import { checkRateLimit, recordPipelineRun } from "@/server/ml/run";
import { runPipelineStreaming } from "@/server/ml/run-streaming";
import { uploadImage } from "@/server/ml/storage";
import { extractGpsFromExif } from "@/server/ml/exif";

export const maxDuration = 60;

const NDJSON_HEADERS = {
  "Content-Type": "application/x-ndjson",
};

const DRAFT_EXPIRY_MINUTES = 30;

function serverErrorEvent() {
  return {
    step: "error",
    status: "failed",
    message: "Something went wrong, please try again",
    errorType: "server",
  };
}

type MlPipelineReportData = {
  title: string;
  description: string;
  category: ReportCategory;
  severity: Severity;
  tags: string[];
  aiConfidence: number;
  categorySource: string;
  needsReview: boolean;
  detections: Array<{
    label: string;
    confidence: number;
    box: {
      x: number;
      y: number;
      width: number;
      height: number;
    };
  }>;
};

type MlPipelineLocation = {
  ward?: {
    wardNo?: number;
    wardName?: string;
  };
  constituency?: {
    acName?: string;
  };
};

type MlPipelineMla = {
  name?: string;
  party?: string;
};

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
          message:
            "You can only upload 10 images per hour. Please try again later.",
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

    // ----- Image Validation -----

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
          error:
            "Invalid file type. Only JPEG, PNG, and WebP images are allowed.",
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
        let reportData: MlPipelineReportData | null = null;
        let locationData: MlPipelineLocation | null = null;
        let mlaData: MlPipelineMla | null = null;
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

            // Record rejected analyses.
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

          let imageUrl: string | null = null;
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

          // ----- Save Draft -----

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                step: "database",
                status: "running",
                message: "Saving your report for review...",
              }) + "\n"
            )
          );

          const dbStart = Date.now();

          const expiresAt = new Date(
            Date.now() + DRAFT_EXPIRY_MINUTES * 60 * 1000
          );

          // Preserve the complete original ML output and location.
          // pipelineRunId is stored so publishing can update this
          // same pipeline run rather than creating another one.
          const draft = await prisma.$transaction(async (tx) => {
            const pipelineRun = await tx.pipelineRun.create({
              data: {
                userId,
                outcome: "DRAFT",
                finalCategory: reportData!.category,
                analysis: JSON.parse(
                  JSON.stringify(reportData)
                ) as Prisma.InputJsonValue,
                detections: JSON.parse(
                  JSON.stringify(reportData!.detections)
                ) as Prisma.InputJsonValue,
              },
            });

            const payload = {
              reportData: JSON.parse(
                JSON.stringify(reportData)
              ),
              locationData: JSON.parse(
                JSON.stringify(locationData)
              ),
              mlaData: JSON.parse(
                JSON.stringify(mlaData)
              ),
              latitude: latitude ?? null,
              longitude: longitude ?? null,
              locationSource: locationSource ?? null,
              accuracyMeters: accuracyMeters ?? null,
              pipelineRunId: pipelineRun.id,
            } as Prisma.InputJsonObject;

            return tx.mlReportDraft.create({
              data: {
                userId,
                payload,
                imageUrl,
                expiresAt,
              },
            });
          });

          pipelineRecorded = true;

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                step: "database",
                status: "done",
                message: "Draft saved successfully",
                detail: "Review your report before publishing",
                ms: Date.now() - dbStart,
              }) + "\n"
            )
          );

          // ----- Final Success -----

          controller.enqueue(
            encoder.encode(
              JSON.stringify({
                step: "success",
                status: "done",
                message: "Analysis complete! Review your report.",
                data: {
                  success: true,
                  draftId: draft.id,
                  expiresAt: draft.expiresAt,
                  draft: {
                    title: reportData.title,
                    description: reportData.description,
                    category: reportData.category,
                    severity: reportData.severity,
                    tags: reportData.tags,

                    areaName:
                      locationData?.ward?.wardName || "Unknown",
                    wardName: locationData?.ward?.wardName ?? null,
                    wardNo: locationData?.ward?.wardNo ?? null,
                    constituencyName:
                      locationData?.constituency?.acName ?? null,
                    mlaName: mlaData?.name ?? null,
                    mlaParty: mlaData?.party ?? null,

                    latitude: latitude ?? null,
                    longitude: longitude ?? null,
                    locationSource: locationSource ?? null,
                    locationAccuracyM: accuracyMeters ?? null,

                    aiConfidence: reportData.aiConfidence,
                    categorySource: reportData.categorySource,
                    needsReview: reportData.needsReview,
                    detections: reportData.detections,

                    imageUrl,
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
              console.error(
                "Failed to record pipeline failure:",
                recordError
              );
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
