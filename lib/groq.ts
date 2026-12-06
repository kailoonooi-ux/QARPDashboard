const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';

export const DEFAULT_GROQ_MODEL =
  process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b';

const PREFERRED_FALLBACK_MODELS = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b',
  'qwen/qwen3.6-27b',
];

const EXCLUDED_MODEL_PATTERNS = [
  'whisper',
  'tts',
  'orpheus',
  'playai',
  'guard',
  'safeguard',
  'embed',
  'moderation',
];

let resolvedModelCache: string | null = null;

export function isGroqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

export function getActiveGroqModel(): string {
  return resolvedModelCache || process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b';
}

export class GroqConfigError extends Error {
  constructor() {
    super(
      'GROQ_API_KEY is not configured. Add GROQ_API_KEY in Vercel Environment Variables to enable AI features.'
    );
    this.name = 'GroqConfigError';
  }
}

async function discoverFallbackModel(apiKey: string, failedModel: string): Promise<string | null> {
  try {
    const res = await fetch(GROQ_MODELS_URL, {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      data?: Array<{ id?: string; active?: boolean }>;
    };
    const activeIds = (json.data ?? [])
      .filter((m) => m.id && m.active !== false && m.id !== failedModel)
      .map((m) => m.id as string)
      .filter((id) => {
        const lower = id.toLowerCase();
        return !EXCLUDED_MODEL_PATTERNS.some((pat) => lower.includes(pat));
      });

    for (const preferred of PREFERRED_FALLBACK_MODELS) {
      if (activeIds.includes(preferred)) return preferred;
    }

    return activeIds[0] ?? null;
  } catch {
    return null;
  }
}

function extractJsonObject<T>(rawContent: string): T {
  const trimmed = rawContent.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch?.[1]) {
      return JSON.parse(fenceMatch[1].trim()) as T;
    }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('Groq returned non-JSON content.');
  }
}

async function requestGroqCompletion(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userPrompt: string
): Promise<Response> {
  return fetch(GROQ_CHAT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    cache: 'no-store',
  });
}

export async function callGroqJson<T>(systemPrompt: string, userPrompt: string): Promise<T> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new GroqConfigError();
  }

  let model = getActiveGroqModel();
  let res = await requestGroqCompletion(apiKey, model, systemPrompt, userPrompt);

  // If the configured model is deprecated or inaccessible on this account tier, auto-discover an active model
  if (!res.ok && (res.status === 404 || res.status === 400)) {
    const errText = await res.text().catch(() => '');
    const isModelUnavailable =
      errText.includes('model_not_found') ||
      errText.includes('model_decommissioned') ||
      errText.includes('does not exist');

    if (isModelUnavailable) {
      const fallback = await discoverFallbackModel(apiKey, model);
      if (fallback) {
        model = fallback;
        resolvedModelCache = fallback;
        res = await requestGroqCompletion(apiKey, model, systemPrompt, userPrompt);
      } else {
        throw new Error(`Groq API error (${res.status}): ${errText.slice(0, 260)}`);
      }
    } else {
      throw new Error(`Groq API error (${res.status}): ${errText.slice(0, 260)}`);
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Groq API error (${res.status}): ${errText.slice(0, 260)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Groq returned an empty response.');
  }

  return extractJsonObject<T>(content);
}
