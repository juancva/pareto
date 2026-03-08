# Vercel AI SDK

Use Vercel AI SDK for all LLM interactions.
Never call OpenAI/Anthropic APIs directly.

## Why

- No markup cost (direct API pricing)
- Model-agnostic: switch providers without code changes
- Built-in streaming, tool calling, structured output
- Fallback chains for reliability

## Pattern

```ts
// src/lib/ai/provider.ts
import { createOpenAI } from '@ai-sdk/openai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { customProvider } from 'ai';

export function createAIProvider(settings: AppSettings) {
  const primary = settings.ai_model || 'gpt-4o-mini';
  const fallback = settings.ai_fallback_model || 'claude-3-5-haiku-20241022';

  return customProvider({
    languageModels: {
      primary: createOpenAI({ apiKey: settings.openai_key })(primary),
      fallback: createAnthropic({ apiKey: settings.anthropic_key })(fallback),
    },
    fallbackProvider: /* fallback chain */,
  });
}
```

## Rules

- Model selection from `platform_settings` table (admin-configurable)
- Always define a fallback model from a different provider
- Use `generateText()` for single responses, `streamText()` for streaming
- Use `generateObject()` with Zod schema for structured output
- Never hardcode API keys — use environment variables
- Log token usage to `events` table for cost tracking

Ref: https://ai-sdk.dev/docs/ai-sdk-core/provider-management
