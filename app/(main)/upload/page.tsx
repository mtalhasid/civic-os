
"use client";

import { useState, useRef, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  Camera,
  Upload,
  Loader2,
  CheckCircle2,
  XCircle,
  Info,
  Sparkles,
  ChevronDown,
  ChevronUp,
  MapPin,
  Crosshair,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { uploadMlImage } from "@/lib/api/client";
import { GHMC_AREAS } from "@/lib/locations/constituencies";

const ClientMap = dynamic(
  () => import("@/app/_components/maps/ClientMap"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center text-sm text-gray-500">
        Loading OpenStreetMap...
      </div>
    ),
  },
);

interface PipelineEvent {
  step: string;
  status: "running" | "done" | "failed";
  message: string;
  detail?: string;
  errorType?: "rejection" | "server";
  ms?: number;
  data?: any;
}

interface StepDisplay {
  key: string;
  status: "running" | "done" | "failed";
  message: string;
  detail?: string;
  ms?: number;
}

interface ReviewForm {
  title: string;
  description: string;
  category: string;
  severity: string;
  tags: string;
  areaName: string;
  latitude: string;
  longitude: string;
  locationText: string;
}

interface MapLocation {
  lat: number;
  lng: number;
}

const INITIAL_REVIEW: ReviewForm = {
  title: "",
  description: "",
  category: "OTHER",
  severity: "MEDIUM",
  tags: "",
  areaName: "",
  latitude: "",
  longitude: "",
  locationText: "",
};

const CATEGORIES = [
  "POTHOLES",
  "GARBAGE",
  "WATER_LEAKAGE",
  "DRAINAGE_SEWAGE",
  "STREETLIGHT",
  "ROAD_DAMAGE",
  "ILLEGAL_DUMPING",
  "STRAY_ANIMALS",
  "TRAFFIC_SIGNAL",
  "ENCROACHMENT",
  "BUILDING",
  "FLOODING",
  "OTHER",
];

const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

export default function MLUploadPage() {
  const { status } = useSession();
  const router = useRouter();

  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const [steps, setSteps] = useState<StepDisplay[]>([]);
  const [result, setResult] = useState<any>(null);
  const [review, setReview] = useState<ReviewForm>(INITIAL_REVIEW);

  const [areaSearch, setAreaSearch] = useState("");
  const [showAreaSuggestions, setShowAreaSuggestions] = useState(false);

  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [mapSelection, setMapSelection] =
    useState<MapLocation | null>(null);
  const [locating, setLocating] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [errorType, setErrorType] = useState<"rejection" | "server">(
    "server",
  );
  const [publishError, setPublishError] = useState<string | null>(null);

  const [elapsedTime, setElapsedTime] = useState(0);
  const [showDetails, setShowDetails] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const filteredAreas = GHMC_AREAS
    .filter((area) =>
      area.toLowerCase().includes(areaSearch.trim().toLowerCase()),
    )
    .slice(0, 12);

  useEffect(() => {
    if (status === "unauthenticated") {
      signIn("google", { callbackUrl: "/upload" });
    }
  }, [status]);

  useEffect(() => {
    if (!image) {
      setPreview(null);
      return;
    }

    const url = URL.createObjectURL(image);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [image]);

  useEffect(() => {
    if (uploading) {
      startTimeRef.current = Date.now();

      timerRef.current = setInterval(() => {
        setElapsedTime(Date.now() - startTimeRef.current);
      }, 100);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [uploading]);

  const formatTime = (ms: number) => (ms / 1000).toFixed(1);

  const updatePipelineStep = (event: PipelineEvent) => {
    setSteps((prev) => {
      const existing = prev.findIndex((step) => step.key === event.step);

      const newStep: StepDisplay = {
        key: event.step,
        status: event.status,
        message: event.message,
        detail: event.status === "failed" ? undefined : event.detail,
        ms: event.ms,
      };

      if (existing >= 0) {
        const updated = [...prev];
        updated[existing] = newStep;
        return updated;
      }

      return [...prev, newStep];
    });
  };

  const handleFileSelect = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be less than 10MB");
      return;
    }

    setImage(file);
    setResult(null);
    setReview({ ...INITIAL_REVIEW });
    setAreaSearch("");
    setShowAreaSuggestions(false);
    setPublishError(null);
    setError(null);
    setErrorType("server");
    setSteps([]);
    setElapsedTime(0);
    setShowDetails(false);
    setShowLocationPicker(false);
    setMapSelection(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  };

  const handleCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
    e.target.value = "";
  };

  const getCurrentLocation = (): Promise<{
    latitude: number;
    longitude: number;
    accuracy: number;
  }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation not supported"));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
          });
        },
        (geoError) => reject(geoError),
        {
          enableHighAccuracy: true,
          timeout: 10000,
        },
      );
    });
  };

  const openLocationPicker = () => {
    const latitude =
      review.latitude.trim() !== "" ? Number(review.latitude) : null;

    const longitude =
      review.longitude.trim() !== "" ? Number(review.longitude) : null;

    if (
      latitude !== null &&
      longitude !== null &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    ) {
      setMapSelection({ lat: latitude, lng: longitude });
    } else {
      setMapSelection(null);
    }

    setShowLocationPicker(true);
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser.");
      return;
    }

    setLocating(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setMapSelection({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });

        setLocating(false);
        toast.success("Your current location has been found.");
      },
      (geoError) => {
        setLocating(false);

        if (geoError.code === geoError.PERMISSION_DENIED) {
          toast.error(
            "Location permission denied. Please allow location access in your browser.",
          );
        } else if (geoError.code === geoError.TIMEOUT) {
          toast.error("Location request timed out. Please try again.");
        } else {
          toast.error("Unable to determine your current location.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
    );
  };

  const confirmMapLocation = () => {
    if (!mapSelection) {
      toast.error("Please select a location on the map first.");
      return;
    }

    if (
      !Number.isFinite(mapSelection.lat) ||
      !Number.isFinite(mapSelection.lng) ||
      mapSelection.lat < -90 ||
      mapSelection.lat > 90 ||
      mapSelection.lng < -180 ||
      mapSelection.lng > 180
    ) {
      toast.error("The selected coordinates are invalid.");
      return;
    }

    setReview((prev) => ({
      ...prev,
      latitude: mapSelection.lat.toFixed(7),
      longitude: mapSelection.lng.toFixed(7),
    }));

    setShowLocationPicker(false);
    toast.success("Location coordinates updated successfully.");
  };

  const handlePipelineSuccess = (data: any) => {
    const draft = data.draft ?? data;

    if (!data.draftId) {
      throw new Error(
        "The analysis response did not contain a draft ID.",
      );
    }

    setResult({
      draftId: data.draftId,
      expiresAt: data.expiresAt,
      draft,
    });

    setReview({
      title: draft.title ?? "",
      description: draft.description ?? "",
      category: draft.category ?? "OTHER",
      severity: draft.severity ?? "MEDIUM",
      tags: Array.isArray(draft.tags) ? draft.tags.join(", ") : "",

      // The citizen must explicitly select a GHMC area.
      areaName: "",

      latitude: draft.latitude != null ? String(draft.latitude) : "",
      longitude: draft.longitude != null ? String(draft.longitude) : "",

      // Additional location details remain editable by the citizen.
      locationText: draft.locationText ?? "",
    });

    setAreaSearch("");
    setShowAreaSuggestions(false);
    setPublishError(null);
    setShowDetails(false);
    setShowLocationPicker(false);
    setMapSelection(null);

    toast.success(
      "Analysis complete! Review your report before publishing.",
    );
  };

  const handleStreamFailure = (event: PipelineEvent) => {
    const type =
      event.errorType === "rejection" ? "rejection" : "server";

    const message =
      event.message ||
      (type === "rejection"
        ? "Image rejected"
        : "Something went wrong, please try again");

    setErrorType(type);
    setError(message);
    toast.error(message);
  };

  const handleSubmit = async () => {
    if (!image || uploading || publishing) return;

    setUploading(true);
    setSteps([]);
    setError(null);
    setErrorType("server");
    setResult(null);
    setReview({ ...INITIAL_REVIEW });
    setAreaSearch("");
    setShowAreaSuggestions(false);
    setPublishError(null);
    setElapsedTime(0);

    try {
      let location: {
        latitude: number;
        longitude: number;
        accuracy: number;
      } | null = null;

      try {
        location = await getCurrentLocation();
      } catch (locError) {
        console.warn("Could not get location:", locError);
      }

      const formData = new FormData();
      formData.append("image", image);

      if (location) {
        formData.append("latitude", String(location.latitude));
        formData.append("longitude", String(location.longitude));
        formData.append("locationSource", "GPS");
        formData.append("accuracyMeters", String(location.accuracy));
      }

      const response = await uploadMlImage(formData);

      if (!response.ok || !response.body) {
        let message = "Upload request failed";

        try {
          const data = await response.json();
          message = data.error || data.message || message;
        } catch {
          // Keep the fallback message.
        }

        throw new Error(message);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";
      let streamFailed = false;
      let streamSucceeded = false;

      const processEvent = (event: PipelineEvent) => {
        updatePipelineStep(event);

        if (event.step === "success" && event.data) {
          streamSucceeded = true;
          handlePipelineSuccess(event.data);
        }

        if (event.status === "failed") {
          streamFailed = true;
          handleStreamFailure(event);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;

          try {
            const event: PipelineEvent = JSON.parse(line);
            processEvent(event);
          } catch (parseError) {
            console.error("Failed to parse pipeline event:", parseError);
          }

          if (streamFailed) break;
        }

        if (streamFailed) {
          await reader.cancel();
          break;
        }
      }

      buffer += decoder.decode();

      if (!streamFailed && buffer.trim()) {
        try {
          const event: PipelineEvent = JSON.parse(buffer);
          processEvent(event);
        } catch (parseError) {
          console.error("Failed to parse final pipeline event:", parseError);
        }
      }

      if (!streamFailed && !streamSucceeded) {
        throw new Error("Pipeline ended without a result");
      }
    } catch (err) {
      console.error("Upload request failed:", err);

      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong, please try again";

      setErrorType("server");
      setError(message);
      toast.error(message);
    } finally {
      setUploading(false);
    }
  };

  const handlePublish = async () => {
    if (!result?.draftId || publishing || uploading) return;

    const title = review.title.trim();
    const description = review.description.trim();
    const areaName = review.areaName.trim();

    if (!title || !description || !areaName) {
      setPublishError(
        "Title, description, and area name are required.",
      );
      return;
    }

    if (!GHMC_AREAS.includes(areaName)) {
      setPublishError(
        "Please select a valid GHMC area from the suggestions.",
      );
      return;
    }

    if (title.length > 200) {
      setPublishError("Title must not exceed 200 characters.");
      return;
    }

    if (description.length < 10) {
      setPublishError(
        "Description must contain at least 10 characters.",
      );
      return;
    }

    if (!CATEGORIES.includes(review.category)) {
      setPublishError("Please select a valid report category.");
      return;
    }

    if (!SEVERITIES.includes(review.severity)) {
      setPublishError("Please select a valid severity.");
      return;
    }

    const latitude =
      review.latitude.trim() === "" ? null : Number(review.latitude);

    const longitude =
      review.longitude.trim() === "" ? null : Number(review.longitude);

    if (
      (latitude === null) !== (longitude === null) ||
      (latitude !== null && !Number.isFinite(latitude)) ||
      (longitude !== null && !Number.isFinite(longitude)) ||
      (latitude !== null && (latitude < -90 || latitude > 90)) ||
      (longitude !== null && (longitude < -180 || longitude > 180))
    ) {
      setPublishError(
        "Please enter valid latitude and longitude coordinates.",
      );
      return;
    }

    const tags = review.tags
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);

    setPublishing(true);
    setPublishError(null);

    try {
      const response = await fetch("/api/v1/ml/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          draftId: result.draftId,
          title,
          description,
          category: review.category,
          severity: review.severity,
          tags,
          areaName,
          latitude,
          longitude,
          locationText: review.locationText.trim(),
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error ||
            data.message ||
            (response.status === 410
              ? "This draft has expired. Please analyze your image again."
              : "Could not publish your report. Please try again."),
        );
      }

      const reportId =
        data.report?.id ?? data.reportId ?? data.id;

      if (!reportId) {
        throw new Error(
          "The server did not return a report ID. Check your reports before retrying.",
        );
      }

      toast.success("Your report has been published!");
      router.push(`/reports/${reportId}`);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not publish your report.";

      setPublishError(message);
      toast.error(message);
    } finally {
      setPublishing(false);
    }
  };

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div
        className="flex min-h-screen items-center justify-center"
        style={{ background: "var(--bg)" }}
      >
        <div className="text-center">
          <Loader2 className="mx-auto mb-4 h-12 w-12 animate-spin text-[var(--primary)]" />
          <p className="text-sm font-bold text-[var(--text-heading)]">
            {status === "loading"
              ? "Loading..."
              : "Redirecting to login..."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      <div className="mx-auto w-full max-w-2xl px-4 py-8">
        {/* Header */}
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-extrabold text-[var(--text-heading)] sm:text-4xl">
            Quick Report
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Snap a photo. Our AI will analyze the civic issue for you.
          </p>
        </div>

        {/* Upload Area */}
        {!image && (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            className="mb-6 overflow-hidden rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center transition-colors hover:border-[var(--primary)]"
          >
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-[var(--primary-light)] text-[var(--primary)]">
              <Camera size={36} />
            </div>

            <h3 className="mb-2 text-lg font-bold text-[var(--text-heading)]">
              Take or upload a photo
            </h3>

            <p className="mb-6 text-sm text-[var(--text-muted)]">
              Snap a photo of the civic issue (pothole, garbage,
              broken streetlight, etc.)
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
              <label className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-bold text-white shadow-lg transition-transform hover:scale-105">
                <Camera size={18} />
                Take Photo
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={handleCapture}
                />
              </label>

              <label className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-6 text-sm font-bold text-[var(--text-heading)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]">
                <Upload size={18} />
                Choose File
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handleCapture}
                />
              </label>
            </div>

            <p className="mt-4 text-xs text-[var(--text-muted)]">
              Max 10MB • JPEG, PNG, WebP
            </p>
          </div>
        )}

        {/* Image Preview and Upload Progress */}
        {preview && !result && !error && (
          <div className="mb-6 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            <img
              src={preview}
              alt="Civic issue preview"
              className="h-64 w-full object-cover sm:h-96"
            />

            <div className="p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-[var(--text-heading)]">
                    {image?.name}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {((image?.size || 0) / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>

                {!uploading && (
                  <button
                    onClick={() => {
                      setImage(null);
                      setSteps([]);
                      setError(null);
                      setResult(null);
                      setReview({ ...INITIAL_REVIEW });
                      setAreaSearch("");
                      setShowAreaSuggestions(false);
                      setPublishError(null);
                    }}
                    className="rounded-lg bg-[var(--bg)] px-4 py-2 text-xs font-bold text-[var(--text-muted)] transition-colors hover:text-[var(--text-heading)]"
                  >
                    Change
                  </button>
                )}
              </div>

              {uploading && steps.length > 0 && (
                <div className="mb-4 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-[var(--text-heading)]">
                      Processing... {formatTime(elapsedTime)}s
                    </span>
                  </div>

                  <div
                    className="space-y-2"
                    aria-live="polite"
                    aria-atomic="false"
                  >
                    <AnimatePresence mode="popLayout">
                      {steps.map((step, index) => (
                        <motion.div
                          key={step.key}
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.3,
                            delay: 0.05 * index,
                          }}
                          className="flex items-start gap-3 rounded-lg bg-[var(--bg)] p-3"
                        >
                          <div className="mt-0.5 shrink-0">
                            {step.status === "running" && (
                              <Loader2
                                size={16}
                                className="animate-spin text-[var(--primary)]"
                              />
                            )}
                            {step.status === "done" && (
                              <CheckCircle2
                                size={16}
                                className="text-emerald-600"
                              />
                            )}
                            {step.status === "failed" && (
                              <XCircle
                                size={16}
                                className="text-red-600"
                              />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-sm font-medium ${
                                step.status === "running"
                                  ? "animate-pulse text-[var(--text-heading)]"
                                  : "text-[var(--text-heading)]"
                              }`}
                              style={{
                                animation:
                                  step.status === "running" &&
                                  typeof window !== "undefined" &&
                                  window.matchMedia(
                                    "(prefers-reduced-motion: no-preference)",
                                  ).matches
                                    ? "shimmer 2s infinite"
                                    : "none",
                              }}
                            >
                              {step.message}
                            </p>
                            {step.detail && (
                              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                {step.detail}
                              </p>
                            )}
                          </div>

                          {step.ms !== undefined && (
                            <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                              {step.ms}ms
                            </span>
                          )}
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                </div>
              )}

              {!uploading && steps.length === 0 && (
                <button
                  onClick={handleSubmit}
                  disabled={uploading}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-sm font-bold text-white shadow-lg transition-transform hover:scale-[1.02] disabled:opacity-60"
                >
                  <Sparkles size={18} />
                  Analyze Image
                </button>
              )}

              {!uploading && steps.length > 0 && !error && !result && (
                <div className="mt-4 flex items-start gap-2 rounded-lg bg-[var(--bg)] p-3">
                  <Info
                    size={16}
                    className="mt-0.5 shrink-0 text-[var(--primary)]"
                  />
                  <p className="text-xs text-[var(--text-muted)]">
                    Your image has been analyzed. Review the generated
                    information before publishing your report.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ML Draft Review Form */}
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="overflow-hidden rounded-2xl border border-[var(--primary)]/20 bg-[var(--surface)]"
          >
            <div className="border-b border-[var(--primary)]/20 bg-[var(--primary-light)] px-6 py-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[var(--primary)]" />
                <div>
                  <h3 className="font-bold text-[var(--text-heading)]">
                    AI Analysis Complete
                  </h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Review and edit the generated information before
                    publishing your civic report.
                  </p>
                  {result.expiresAt && (
                    <p className="mt-2 text-xs font-semibold text-amber-700">
                      Draft expires:{" "}
                      {new Date(result.expiresAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-5 p-6">
              {/* Title */}
              <div>
                <label className="mb-2 block text-sm font-bold text-[var(--text-heading)]">
                  Report Title *
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={review.title}
                  onChange={(e) =>
                    setReview((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text-heading)] outline-none focus:border-[var(--primary)]"
                  placeholder="Enter a clear report title"
                />
              </div>

              {/* Description */}
              <div>
                <label className="mb-2 block text-sm font-bold text-[var(--text-heading)]">
                  Description *
                </label>
                <textarea
                  rows={5}
                  value={review.description}
                  onChange={(e) =>
                    setReview((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  className="w-full resize-y rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text-heading)] outline-none focus:border-[var(--primary)]"
                  placeholder="Describe the civic issue..."
                />
              </div>

              {/* Category and Severity */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-bold text-[var(--text-heading)]">
                    Category *
                  </label>
                  <select
                    value={review.category}
                    onChange={(e) =>
                      setReview((prev) => ({
                        ...prev,
                        category: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text-heading)] outline-none focus:border-[var(--primary)]"
                  >
                    {CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-bold text-[var(--text-heading)]">
                    Severity *
                  </label>
                  <select
                    value={review.severity}
                    onChange={(e) =>
                      setReview((prev) => ({
                        ...prev,
                        severity: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text-heading)] outline-none focus:border-[var(--primary)]"
                  >
                    {SEVERITIES.map((severity) => (
                      <option key={severity} value={severity}>
                        {severity}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Searchable GHMC Area Autocomplete */}
              <div>
                <label
                  htmlFor="areaName"
                  className="mb-2 block text-sm font-bold text-[var(--text-heading)]"
                >
                  Area / Location Name *
                </label>

                <div className="relative">
                  <div className="relative">
                    <MapPin
                      size={18}
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                    />

                    <input
                      id="areaName"
                      type="text"
                      value={areaSearch}
                      autoComplete="off"
                      required
                      aria-autocomplete="list"
                      aria-expanded={
                        showAreaSuggestions && areaSearch.trim().length > 0
                      }
                      aria-controls="ghmc-area-suggestions"
                      onFocus={() => setShowAreaSuggestions(true)}
                      onChange={(e) => {
                        const value = e.target.value;

                        setAreaSearch(value);
                        setShowAreaSuggestions(true);

                        // Typing invalidates the previous selection.
                        setReview((prev) => ({
                          ...prev,
                          areaName: "",
                        }));

                        setPublishError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setShowAreaSuggestions(false);
                        }

                        if (
                          e.key === "Enter" &&
                          showAreaSuggestions &&
                          filteredAreas.length > 0
                        ) {
                          e.preventDefault();

                          const selectedArea = filteredAreas[0];

                          setAreaSearch(selectedArea);
                          setReview((prev) => ({
                            ...prev,
                            areaName: selectedArea,
                          }));

                          setShowAreaSuggestions(false);
                          setPublishError(null);
                        }
                      }}
                      placeholder="Search area (e.g. Mehdipatnam)"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] py-3 pl-11 pr-11 text-sm text-[var(--text-heading)] outline-none transition-colors focus:border-[var(--primary)]"
                    />

                    {areaSearch && (
                      <button
                        type="button"
                        aria-label="Clear area search"
                        onClick={() => {
                          setAreaSearch("");
                          setReview((prev) => ({
                            ...prev,
                            areaName: "",
                          }));
                          setShowAreaSuggestions(true);
                          setPublishError(null);
                        }}
                        className="absolute right-3 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--border)]"
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  {showAreaSuggestions && areaSearch.trim().length > 0 && (
                    <div
                      id="ghmc-area-suggestions"
                      role="listbox"
                      className="absolute z-30 mt-2 max-h-64 w-full overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-xl"
                    >
                      {filteredAreas.length > 0 ? (
                        filteredAreas.map((area) => (
                          <button
                            key={area}
                            type="button"
                            role="option"
                            aria-selected={review.areaName === area}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setAreaSearch(area);
                              setReview((prev) => ({
                                ...prev,
                                areaName: area,
                              }));
                              setShowAreaSuggestions(false);
                              setPublishError(null);
                            }}
                            className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition-colors hover:bg-[var(--primary-light)] ${
                              review.areaName === area
                                ? "bg-[var(--primary-light)] font-semibold text-[var(--primary)]"
                                : "text-[var(--text-heading)]"
                            }`}
                          >
                            <MapPin
                              size={15}
                              className="shrink-0 text-[var(--primary)]"
                            />
                            <span className="flex-1">{area}</span>
                            {review.areaName === area && (
                              <CheckCircle2
                                size={16}
                                className="shrink-0 text-[var(--primary)]"
                              />
                            )}
                          </button>
                        ))
                      ) : (
                        <p className="px-3 py-4 text-center text-sm text-[var(--text-muted)]">
                          No matching GHMC areas found.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-2 flex items-start gap-2">
                  {review.areaName ? (
                    <>
                      <CheckCircle2
                        size={14}
                        className="mt-0.5 shrink-0 text-emerald-600"
                      />
                      <p className="text-xs font-medium text-emerald-700">
                        Selected area: {review.areaName}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      Start typing to search Hyderabad and GHMC areas, then
                      select a suggestion.
                    </p>
                  )}
                </div>
              </div>

              {/* Additional Location Details */}
              <div>
                <label className="mb-2 block text-sm font-bold text-[var(--text-heading)]">
                  Additional Location Details
                </label>
                <input
                  type="text"
                  value={review.locationText}
                  onChange={(e) =>
                    setReview((prev) => ({
                      ...prev,
                      locationText: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text-heading)] outline-none focus:border-[var(--primary)]"
                  placeholder="Landmark, street, or nearby building"
                />
              </div>

              {/* Coordinates */}
              <div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-bold text-[var(--text-heading)]">
                      Latitude
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={review.latitude}
                      onChange={(e) =>
                        setReview((prev) => ({
                          ...prev,
                          latitude: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text-heading)] outline-none focus:border-[var(--primary)]"
                      placeholder="Latitude"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-bold text-[var(--text-heading)]">
                      Longitude
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={review.longitude}
                      onChange={(e) =>
                        setReview((prev) => ({
                          ...prev,
                          longitude: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text-heading)] outline-none focus:border-[var(--primary)]"
                      placeholder="Longitude"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <button
                    type="button"
                    onClick={openLocationPicker}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--primary)] bg-[var(--primary-light)] px-4 text-sm font-bold text-[var(--primary)] transition-colors hover:bg-[var(--primary)] hover:text-white"
                  >
                    <MapPin size={18} />
                    Choose Location on Map
                  </button>
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    Select the exact location of the civic issue on
                    OpenStreetMap. You can click the map or drag the marker.
                  </p>
                </div>
              </div>

              {/* Tags */}
              <div>
                <label className="mb-2 block text-sm font-bold text-[var(--text-heading)]">
                  Tags
                </label>
                <input
                  type="text"
                  value={review.tags}
                  onChange={(e) =>
                    setReview((prev) => ({
                      ...prev,
                      tags: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm text-[var(--text-heading)] outline-none focus:border-[var(--primary)]"
                  placeholder="pothole, road, safety (comma separated)"
                />
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Separate multiple tags with commas.
                </p>
              </div>

              {/* Read-only AI Metadata */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Sparkles size={16} className="text-[var(--primary)]" />
                  <h4 className="text-sm font-bold text-[var(--text-heading)]">
                    AI Analysis Metadata
                  </h4>
                  <span className="ml-auto rounded-full bg-[var(--primary-light)] px-2 py-1 text-[10px] font-bold text-[var(--primary)]">
                    READ ONLY
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-xs text-[var(--text-muted)]">
                        AI Confidence
                      </span>
                      <span className="text-xs font-bold text-[var(--text-heading)]">
                        {typeof result.draft.aiConfidence === "number"
                          ? `${(
                              result.draft.aiConfidence * 100
                            ).toFixed(0)}%`
                          : "Unavailable"}
                      </span>
                    </div>

                    {typeof result.draft.aiConfidence === "number" && (
                      <div className="h-2 overflow-hidden rounded-full bg-[var(--border)]">
                        <div
                          className="h-full rounded-full bg-[var(--primary)]"
                          style={{
                            width: `${Math.max(
                              0,
                              Math.min(
                                100,
                                result.draft.aiConfidence * 100,
                              ),
                            )}%`,
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[var(--text-muted)]">
                        Category Source
                      </p>
                      <p className="mt-1 font-semibold text-[var(--text-heading)]">
                        {result.draft.categorySource || "Unavailable"}
                      </p>
                    </div>

                    <div>
                      <p className="text-[var(--text-muted)]">
                        Needs Review
                      </p>
                      <p className="mt-1 font-semibold text-[var(--text-heading)]">
                        {result.draft.needsReview ? "Yes" : "No"}
                      </p>
                    </div>

                    <div>
                      <p className="text-[var(--text-muted)]">
                        Location Source
                      </p>
                      <p className="mt-1 font-semibold text-[var(--text-heading)]">
                        {result.draft.locationSource || "Unavailable"}
                      </p>
                    </div>

                    <div>
                      <p className="text-[var(--text-muted)]">
                        Location Accuracy
                      </p>
                      <p className="mt-1 font-semibold text-[var(--text-heading)]">
                        {typeof result.draft.locationAccuracyM === "number"
                          ? `${result.draft.locationAccuracyM.toFixed(1)} m`
                          : "Unavailable"}
                      </p>
                    </div>
                  </div>

                  {Array.isArray(result.draft.detections) &&
                    result.draft.detections.length > 0 && (
                      <div className="border-t border-[var(--border)] pt-3">
                        <p className="mb-2 text-xs font-semibold text-[var(--text-muted)]">
                          Detected Objects
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {result.draft.detections.map(
                            (detection: any, index: number) => (
                              <span
                                key={`${
                                  detection.class ??
                                  detection.label ??
                                  "object"
                                }-${index}`}
                                className="rounded-full bg-[var(--primary-light)] px-3 py-1 text-xs font-medium text-[var(--primary)]"
                              >
                                {detection.class ??
                                  detection.label ??
                                  "Detected object"}
                              </span>
                            ),
                          )}
                        </div>
                      </div>
                    )}
                </div>
              </div>

              {/* Pipeline Details */}
              {steps.length > 0 && (
                <div className="border-t border-[var(--border)] pt-4">
                  <button
                    type="button"
                    onClick={() => setShowDetails(!showDetails)}
                    className="flex w-full items-center justify-between text-xs font-semibold uppercase text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                  >
                    Pipeline Details
                    {showDetails ? (
                      <ChevronUp size={14} />
                    ) : (
                      <ChevronDown size={14} />
                    )}
                  </button>

                  <AnimatePresence>
                    {showDetails && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="mt-3 space-y-2 overflow-hidden"
                      >
                        {steps.map((step) => (
                          <div
                            key={step.key}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="text-[var(--text-muted)]">
                              {step.message}
                            </span>
                            {step.ms !== undefined && (
                              <span className="font-mono text-[var(--text-muted)]">
                                {step.ms}ms
                              </span>
                            )}
                          </div>
                        ))}

                        <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 text-xs font-bold">
                          <span className="text-[var(--text-heading)]">
                            Total analysis time
                          </span>
                          <span className="font-mono text-[var(--text-heading)]">
                            {formatTime(elapsedTime)}s
                          </span>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {/* Publish Error */}
              {publishError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-700"
                >
                  {publishError}
                </div>
              )}

              {/* Publish Button */}
              <button
                type="button"
                onClick={handlePublish}
                disabled={publishing || uploading}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-sm font-bold text-white shadow-lg transition-all hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {publishing ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Publishing Report...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={18} />
                    Publish Report
                  </>
                )}
              </button>

              <p className="text-center text-xs text-[var(--text-muted)]">
                Your report will be submitted to the appropriate
                authority after publishing.
              </p>
            </div>
          </motion.div>
        )}

        {/* Upload Error */}
        {error && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="overflow-hidden rounded-2xl border border-red-500/20 bg-red-500/5"
          >
            <div className="border-b border-red-500/20 bg-red-500/10 px-6 py-4">
              <div className="flex items-center gap-3">
                <XCircle className="h-6 w-6 text-red-600" />
                <div>
                  <h3 className="font-bold text-red-900">
                    {errorType === "rejection"
                      ? "Image rejected"
                      : "Something went wrong, please try again"}
                  </h3>
                  <p className="text-xs text-red-700">
                    {errorType === "rejection"
                      ? "Please upload a valid civic issue photo from within GHMC."
                      : "Our service could not process your request. Please try again."}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6">
              <p className="text-sm text-[var(--text-heading)]">
                {error}
              </p>
              <button
                onClick={() => {
                  setImage(null);
                  setError(null);
                  setErrorType("server");
                  setSteps([]);
                  setResult(null);
                  setReview({ ...INITIAL_REVIEW });
                  setAreaSearch("");
                  setShowAreaSuggestions(false);
                  setPublishError(null);
                }}
                className="mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-bold text-[var(--text-heading)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
              >
                Try Another Photo
              </button>
            </div>
          </motion.div>
        )}
      </div>

      {/* OpenStreetMap Location Picker Modal */}
      <AnimatePresence>
        {showLocationPicker && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 sm:p-6"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setShowLocationPicker(false);
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="location-picker-title"
              className="flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-[var(--surface)] shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-light)] text-[var(--primary)]">
                    <MapPin size={21} />
                  </div>
                  <div>
                    <h2
                      id="location-picker-title"
                      className="text-base font-bold text-[var(--text-heading)] sm:text-lg"
                    >
                      Choose Issue Location
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Click on the map or move the marker to the exact spot.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowLocationPicker(false)}
                  aria-label="Close location picker"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--bg)] hover:text-[var(--text-heading)]"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg)] px-4 py-3 sm:px-6">
                <p className="text-xs text-[var(--text-muted)]">
                  Select the actual location of the problem, not necessarily
                  your current location.
                </p>
                <button
                  type="button"
                  onClick={useCurrentLocation}
                  disabled={locating}
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[var(--primary)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--primary)] transition-colors hover:bg-[var(--primary-light)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {locating ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Crosshair size={15} />
                  )}
                  {locating ? "Locating..." : "Use My Current Location"}
                </button>
              </div>

              <div className="relative h-[45vh] min-h-[300px] w-full sm:h-[55vh]">
                <ClientMap
                  marker={mapSelection}
                  onMarkerChange={setMapSelection}
                />
              </div>

              <div className="border-t border-[var(--border)] bg-[var(--bg)] px-4 py-4 sm:px-6">
                {mapSelection ? (
                  <div className="mb-4 grid grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Selected Latitude
                      </p>
                      <p className="mt-1 break-all font-mono text-sm font-bold text-[var(--text-heading)]">
                        {mapSelection.lat.toFixed(7)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Selected Longitude
                      </p>
                      <p className="mt-1 break-all font-mono text-sm font-bold text-[var(--text-heading)]">
                        {mapSelection.lng.toFixed(7)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="mb-4 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-700">
                    No location selected yet. Click anywhere on the map to
                    place the marker.
                  </p>
                )}

                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setShowLocationPicker(false)}
                    className="h-11 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-bold text-[var(--text-heading)] transition-colors hover:border-[var(--primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={confirmMapLocation}
                    disabled={!mapSelection}
                    className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <CheckCircle2 size={17} />
                    Confirm Location
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <style jsx>{`
        @keyframes shimmer {
          0%,
          100% {
            opacity: 1;
          }
          50% {
            opacity: 0.7;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          * {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }
      `}</style>
    </div>
  );
}
