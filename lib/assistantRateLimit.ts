
import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

const RATE_LIMIT = 20;
const RATE_WINDOW = "1 m";

const localCounts = new Map<
  string,
  { count: number; resetAt: number }
>();

let redisLimiter: Ratelimit | null = null;

function getRedisLimiter() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) return null;

  if (!redisLimiter) {
    const redis = new Redis({ url, token });

    redisLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(
        RATE_LIMIT,
        RATE_WINDOW,
      ),
      prefix: "civicos:assistant",
      analytics: false,
    });
  }

  return redisLimiter;
}

function checkLocalLimit(key: string) {
  const now = Date.now();

  for (const [storedKey, value] of localCounts) {
    if (value.resetAt <= now) {
      localCounts.delete(storedKey);
    }
  }

  const current = localCounts.get(key);

  if (!current || current.resetAt <= now) {
    localCounts.set(key, {
      count: 1,
      resetAt: now + 60_000,
    });

    return true;
  }

  if (current.count >= RATE_LIMIT) return false;

  current.count += 1;
  return true;
}

export async function checkAssistantRateLimit(
  key: string,
): Promise<boolean> {
  try {
    const limiter = getRedisLimiter();

    if (!limiter) {
      console.warn(
        "CivicOS assistant: Upstash is not configured. Using local rate limiting.",
      );

      return checkLocalLimit(key);
    }

    const result = await limiter.limit(key);

    return result.success;
  } catch (error) {
    console.error(
      "CivicOS Upstash rate limiter error:",
      error,
    );

    // Temporary fallback if Redis is unavailable.
    return checkLocalLimit(key);
  }
}
