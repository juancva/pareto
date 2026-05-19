/**
 * Tests for /api/ai/chat route handler.
 *
 * @priority P1 - PR gate (AI feature backend, no payment/auth impact)
 * @type Unit
 * @critical-path No - feature is template baseline, no UI consumer yet
 * @runtime ~50ms
 * @dependencies app/api/ai/chat/route.ts, lib/security/rate-limit, lib/supabase/server
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ── Hoisted mock factories ─────────────────────────────────────────────────────
// vi.hoisted runs before any import so these refs are available to vi.mock factories.

const { mockGetUser, mockLogError, mockLogAIUsage, mockCheckRateLimit, mockStreamText } =
  vi.hoisted(() => ({
    mockGetUser: vi.fn(),
    mockLogError: vi.fn(),
    mockLogAIUsage: vi.fn(),
    mockCheckRateLimit: vi.fn(),
    mockStreamText: vi.fn(),
  }));

// ── Module mocks ───────────────────────────────────────────────────────────────

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    auth: { getUser: mockGetUser },
  }),
}));

vi.mock("@/lib/logging", () => ({
  logError: mockLogError,
  logAIUsage: mockLogAIUsage,
}));

vi.mock("@/lib/security/rate-limit", () => ({
  checkRateLimit: mockCheckRateLimit,
}));

vi.mock("@openrouter/ai-sdk-provider", () => ({
  createOpenRouter: vi.fn().mockReturnValue((_modelId: string) => ({ id: "mock-model" })),
}));

vi.mock("ai", () => ({
  streamText: mockStreamText,
}));

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Build a minimal Request for the POST handler */
function makeRequest(body: unknown, options: { headers?: Record<string, string> } = {}): Request {
  return new Request("http://localhost:3000/api/ai/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** Valid messages payload that satisfies the route's schema */
const VALID_MESSAGES = [{ role: "user", content: "Hello, can you help me?" }];

/** A fake stream response returned by the mocked streamText result */
function makeFakeStreamResponse(): Response {
  return new Response("data: hello\n\n", {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

// ── Test setup ─────────────────────────────────────────────────────────────────

describe("POST /api/ai/chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default: both rate limits allow through
    mockCheckRateLimit.mockReturnValue({
      allowed: true,
      remaining: 19,
      resetAt: Date.now() + 60_000,
    });

    // Default: valid authenticated user
    mockGetUser.mockResolvedValue({ data: { user: { id: "user-abc123" } } });

    // Default: streamText returns a result with toUIMessageStreamResponse
    mockStreamText.mockReturnValue({
      toUIMessageStreamResponse: vi.fn().mockReturnValue(makeFakeStreamResponse()),
    });

    // Ensure OPENROUTER_API_KEY is set so the model is available by default
    process.env.OPENROUTER_API_KEY = "sk-or-test-key";
  });

  afterEach(() => {
    // Reset module cache so getModel()'s cachedClient is cleared between tests
    // that toggle OPENROUTER_API_KEY. This prevents a cached client from a
    // previous test leaking into a test that expects a 503.
    vi.resetModules();
  });

  // ── 1. Missing API key → 503 ─────────────────────────────────────────────────

  describe("missing OPENROUTER_API_KEY", () => {
    it("returns 503 with AI service unavailable error when key is absent", async () => {
      // Clear module cache so getModel() re-evaluates without a cached client
      vi.resetModules();
      // Re-apply mocks that vi.resetModules() wiped from the module registry.
      // We do NOT re-run vi.mock() here (it only fires at module load). Instead we
      // import the route fresh inside the test using a dynamic import AFTER
      // setting process.env, so the route's lazy getModel() picks up the empty key.

      const savedKey = process.env.OPENROUTER_API_KEY;
      process.env.OPENROUTER_API_KEY = "";

      try {
        // Re-import AFTER clearing the module cache and the key
        const { POST } = await import("@/app/api/ai/chat/route");
        const response = await POST(makeRequest({ messages: VALID_MESSAGES }));

        expect(response.status).toBe(503);
        const body = await response.json();
        expect(body.error).toBe("AI service unavailable");
      } finally {
        process.env.OPENROUTER_API_KEY = savedKey;
      }
    });

    it("calls logError when the API key is missing", async () => {
      vi.resetModules();
      const savedKey = process.env.OPENROUTER_API_KEY;
      process.env.OPENROUTER_API_KEY = "";

      try {
        const { POST } = await import("@/app/api/ai/chat/route");
        await POST(makeRequest({ messages: VALID_MESSAGES }));
        expect(mockLogError).toHaveBeenCalledWith(
          "api/ai/chat",
          "OPENROUTER_API_KEY missing",
          expect.objectContaining({ user_id: expect.any(String) }),
        );
      } finally {
        process.env.OPENROUTER_API_KEY = savedKey;
      }
    });
  });

  // ── 2. No authenticated session → 401 ────────────────────────────────────────

  describe("unauthenticated request", () => {
    it("returns 401 when Supabase returns no user", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });

      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ messages: VALID_MESSAGES }));

      expect(response.status).toBe(401);
      const body = await response.json();
      expect(body.error).toBe("Unauthorized");
    });

    it("calls logError on unauthorized request", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });

      const { POST } = await import("@/app/api/ai/chat/route");
      await POST(makeRequest({ messages: VALID_MESSAGES }));

      expect(mockLogError).toHaveBeenCalledWith(
        "api/ai/chat",
        "Unauthorized chat request",
        expect.objectContaining({ has_auth_header: expect.any(Boolean) }),
      );
    });

    it("includes has_auth_header=true in logError when Authorization header is present", async () => {
      mockGetUser.mockResolvedValue({ data: { user: null } });

      const { POST } = await import("@/app/api/ai/chat/route");
      await POST(
        makeRequest(
          { messages: VALID_MESSAGES },
          { headers: { Authorization: "Bearer invalid.jwt.token" } },
        ),
      );

      expect(mockLogError).toHaveBeenCalledWith(
        "api/ai/chat",
        "Unauthorized chat request",
        expect.objectContaining({ has_auth_header: true }),
      );
    });
  });

  // ── 3. Rate limit exceeded → 429 ─────────────────────────────────────────────

  describe("rate limiting", () => {
    it("returns 429 when IP-level pre-auth rate limit fires", async () => {
      // First checkRateLimit call (IP-based) fails
      mockCheckRateLimit.mockReturnValueOnce({
        allowed: false,
        remaining: 0,
        resetAt: Date.now() + 30_000,
      });

      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ messages: VALID_MESSAGES }));

      expect(response.status).toBe(429);
      const body = await response.json();
      expect(body.error).toBe("Too many requests");
    });

    it("includes Retry-After header on IP rate limit response", async () => {
      const resetAt = Date.now() + 45_000;
      mockCheckRateLimit.mockReturnValueOnce({ allowed: false, remaining: 0, resetAt });

      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ messages: VALID_MESSAGES }));

      expect(response.headers.get("Retry-After")).toBeTruthy();
    });

    it("returns 429 when per-user rate limit fires (after auth)", async () => {
      // IP rate limit passes, user rate limit fails
      mockCheckRateLimit
        .mockReturnValueOnce({ allowed: true, remaining: 59, resetAt: Date.now() + 60_000 })
        .mockReturnValueOnce({ allowed: false, remaining: 0, resetAt: Date.now() + 30_000 });

      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ messages: VALID_MESSAGES }));

      expect(response.status).toBe(429);
      const body = await response.json();
      expect(body.error).toMatch(/too many requests/i);
    });

    it("includes X-RateLimit-Remaining header on per-user 429 response", async () => {
      const resetAt = Date.now() + 60_000;
      mockCheckRateLimit
        .mockReturnValueOnce({ allowed: true, remaining: 59, resetAt })
        .mockReturnValueOnce({ allowed: false, remaining: 0, resetAt });

      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ messages: VALID_MESSAGES }));

      expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
    });
  });

  // ── 4. Malformed body → 400 ───────────────────────────────────────────────────

  describe("malformed request body", () => {
    it("returns 400 for non-JSON body", async () => {
      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(
        new Request("http://localhost:3000/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "text/plain" },
          body: "this is not json {{{{",
        }),
      );

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe("Invalid JSON body");
    });

    it("returns 400 when messages field is missing", async () => {
      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ prompt: "hello" }));

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe("messages array is required");
    });

    it("returns 400 when messages is not an array", async () => {
      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ messages: "not an array" }));

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe("messages array is required");
    });

    it("returns 400 when messages is null", async () => {
      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ messages: null }));

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe("messages array is required");
    });

    it("calls logError on invalid JSON body", async () => {
      const { POST } = await import("@/app/api/ai/chat/route");
      await POST(
        new Request("http://localhost:3000/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{ broken json",
        }),
      );

      expect(mockLogError).toHaveBeenCalledWith(
        "api/ai/chat",
        "Invalid JSON body",
        expect.any(Object),
      );
    });
  });

  // ── 5. Oversized payload → 413 ────────────────────────────────────────────────

  describe("payload size limits", () => {
    it("returns 413 when body exceeds 64 KB", async () => {
      // Build a body that is just over the 64_000 byte cap
      const largeContent = "a".repeat(65_000);
      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(
        makeRequest({ messages: [{ role: "user", content: largeContent }] }),
      );

      expect(response.status).toBe(413);
      const body = await response.json();
      expect(body.error).toBe("Request payload too large");
    });

    it("returns 413 when messages array exceeds MAX_MESSAGES (50)", async () => {
      const tooManyMessages = Array.from({ length: 51 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "assistant",
        content: `Message ${i}`,
      }));

      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ messages: tooManyMessages }));

      expect(response.status).toBe(413);
      const body = await response.json();
      expect(body.error).toMatch(/messages cannot exceed 50/);
    });
  });

  // ── 6. Happy path → 200 ───────────────────────────────────────────────────────

  describe("successful streaming response", () => {
    it("returns 200 with stream response on valid request", async () => {
      const fakeResponse = makeFakeStreamResponse();
      mockStreamText.mockReturnValue({
        toUIMessageStreamResponse: vi.fn().mockReturnValue(fakeResponse),
      });

      const { POST } = await import("@/app/api/ai/chat/route");
      const response = await POST(makeRequest({ messages: VALID_MESSAGES }));

      expect(response.status).toBe(200);
    });

    it("calls streamText with the provided messages", async () => {
      mockStreamText.mockReturnValue({
        toUIMessageStreamResponse: vi.fn().mockReturnValue(makeFakeStreamResponse()),
      });

      const { POST } = await import("@/app/api/ai/chat/route");
      await POST(makeRequest({ messages: VALID_MESSAGES }));

      expect(mockStreamText).toHaveBeenCalledWith(
        expect.objectContaining({
          messages: VALID_MESSAGES,
          system: expect.any(String),
          model: expect.anything(),
        }),
      );
    });

    it("does not call logError on the happy path", async () => {
      mockStreamText.mockReturnValue({
        toUIMessageStreamResponse: vi.fn().mockReturnValue(makeFakeStreamResponse()),
      });

      const { POST } = await import("@/app/api/ai/chat/route");
      await POST(makeRequest({ messages: VALID_MESSAGES }));

      expect(mockLogError).not.toHaveBeenCalled();
    });

    it("passes Bearer token to supabase.auth.getUser when Authorization header is present", async () => {
      mockStreamText.mockReturnValue({
        toUIMessageStreamResponse: vi.fn().mockReturnValue(makeFakeStreamResponse()),
      });

      const { POST } = await import("@/app/api/ai/chat/route");
      await POST(
        makeRequest(
          { messages: VALID_MESSAGES },
          { headers: { Authorization: "Bearer eyJmakeJWT" } },
        ),
      );

      expect(mockGetUser).toHaveBeenCalledWith("eyJmakeJWT");
    });
  });

  // ── 7. No network calls verification ─────────────────────────────────────────

  describe("mock isolation (no real network calls)", () => {
    it("never makes a real HTTP request to OpenRouter", async () => {
      // If mocks are properly in place, streamText uses the mock and
      // global fetch is never called with an OpenRouter URL.
      const fetchSpy = vi.spyOn(globalThis, "fetch");

      const { POST } = await import("@/app/api/ai/chat/route");
      await POST(makeRequest({ messages: VALID_MESSAGES }));

      const openrouterCalls = fetchSpy.mock.calls.filter(([url]) =>
        String(url).includes("openrouter"),
      );
      expect(openrouterCalls).toHaveLength(0);

      fetchSpy.mockRestore();
    });
  });
});
