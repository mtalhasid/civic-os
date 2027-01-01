import Groq from 'groq-sdk';
import { z } from 'zod';
import { ReportCategory, Severity } from '@prisma/client';
import { GROQ_CONFIG, isValidCategory } from './config';
import { COMBINED_VISION_PROMPT } from './prompts';
import type { AnalyzeResult, Detection, WeatherCondition } from './types';

let groq: Groq | null = null;

function getGroqClient() {
  if (!groq) {
    groq = new Groq({ 
      apiKey: GROQ_CONFIG.apiKey,
      maxRetries: 0,
      timeout: 15000,
    });
  }
  return groq;
}

const CombinedVisionSchema = z.object({
  is_civic_issue: z.boolean(),
  gate_reason: z.string().max(120),
  category: z.string(),
  confidence: z.number().min(0).max(1),
  title: z.string().max(80),
  description: z.string().max(400),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  tags: z.array(z.string().max(24)).min(1).max(6),
  conditions: z.array(z.string()),
});

export interface CombinedVisionResult {
  is_civic_issue: boolean;
  gate_reason: string;
  analysis: AnalyzeResult;
}

export async function analyzeImageCombined(
  imageBuffer: Buffer,
  mimeType: string,
  detections?: Detection[]
): Promise<CombinedVisionResult> {
  const imageBase64 = imageBuffer.toString('base64');
  
  const detectorHints = detections && detections.length > 0
    ? `\n\nDETECTOR HINTS: ${detections.slice(0, 3).map(d => `${d.label} (${(d.confidence * 100).toFixed(0)}%)`).join(', ')}`
    : '';

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const wallStart = Date.now();
    try {
      const response = await getGroqClient().chat.completions.create({
        model: GROQ_CONFIG.visionModel,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image_url',
                image_url: {
                  url: `data:${mimeType};base64,${imageBase64}`,
                },
              },
              {
                type: 'text',
                text: COMBINED_VISION_PROMPT + detectorHints,
              },
            ],
          },
        ],
        temperature: 0.3,
        max_tokens: 800,
        response_format: { type: 'json_object' },
      });
      
      const wallTime = Date.now() - wallStart;

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('Empty response from vision model');
      }

      const parsed = JSON.parse(content);

// Normalize AI-generated description to the schema limit.
if (typeof parsed.description === 'string' && parsed.description.length > 400) {
  const truncated = parsed.description.slice(0, 400);
  const lastSpace = truncated.lastIndexOf(' ');

  parsed.description = (
    lastSpace > 300 ? truncated.slice(0, lastSpace) : truncated
  ).trimEnd();

  console.warn(
    `[Combined Vision] Description truncated to ${parsed.description.length} characters`
  );
}

const validated = CombinedVisionSchema.parse(parsed);

      if (!isValidCategory(validated.category)) {
        console.warn(`Invalid category: ${validated.category}, defaulting to OTHER`);
        validated.category = 'OTHER';
      }

      console.log(`[Combined Vision] Groq response:`, {
        model: response.model,
        usage: response.usage,
        wallTime: `${wallTime}ms`,
        groqTotalTime: response.usage?.total_time ? `${(response.usage.total_time * 1000).toFixed(0)}ms` : 'N/A',
        is_civic: validated.is_civic_issue,
        category: validated.category,
      });

      return {
        is_civic_issue: validated.is_civic_issue,
        gate_reason: validated.gate_reason.trim(),
        analysis: {
          category: validated.category as ReportCategory,
          confidence: validated.confidence,
          title: validated.title.trim(),
          description: validated.description.trim(),
          severity: validated.severity as Severity,
          tags: validated.tags.map(tag => tag.trim()),
          conditions: validated.conditions as WeatherCondition[],
        },
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      if (lastError.message.includes('429')) {
        const retryMatch = lastError.message.match(/try again in ([\d.]+)s/);
        const retrySeconds = retryMatch ? Math.ceil(parseFloat(retryMatch[1])) : 60;
        
        throw new Error(
          `AI service is busy. Please try again in ${retrySeconds} seconds. ` +
          `(Rate limit: Too many requests in a short time)`
        );
      }
      
      if ('response' in lastError && lastError.response) {
        const resp = lastError.response as any;
        console.error(`[Combined Vision] HTTP Error:`, {
          status: resp.status,
          statusText: resp.statusText,
          headers: {
            'x-ratelimit-limit': resp.headers?.get?.('x-ratelimit-limit'),
            'x-ratelimit-remaining': resp.headers?.get?.('x-ratelimit-remaining'),
            'x-ratelimit-reset': resp.headers?.get?.('x-ratelimit-reset'),
            'retry-after': resp.headers?.get?.('retry-after'),
          },
        });
      }
      
      console.error(`Combined vision attempt ${attempt} failed:`, lastError.message);

      if (attempt < 2 && (error instanceof z.ZodError || error instanceof SyntaxError)) {
        await new Promise(resolve => setTimeout(resolve, 500));
        continue;
      }

      break;
    }
  }

  throw new Error(
    `Vision analysis failed: ${lastError?.message || 'Unknown error'}`
  );
}

export async function analyzeImage(
  imageBuffer: Buffer,
  mimeType: string,
  detections?: Detection[]
): Promise<AnalyzeResult> {
  const combined = await analyzeImageCombined(imageBuffer, mimeType, detections);
  return combined.analysis;
}
