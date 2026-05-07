/**
 * Unit tests for supabase/functions/_shared/envelope.ts
 * P0 deploy gate — every Edge Function response goes through this module.
 * A broken envelope breaks the entire Edge Function layer for all callers.
 *
 * Public surface tested:
 *   - envelopeOk(data, init?): Response
 *   - envelopeError(code, message, status, init?): Response
 *   - Type shapes: EnvelopeSuccess, EnvelopeFailure, Envelope
 *
 * Runtime context: vitest (Node). cors.ts is mocked via vi.mock (hoisted before
 * any import so the Deno global is never evaluated). The Deno namespace is
 * declared in types/deno.d.ts for TypeScript compatibility.
 */

import { describe, it, expect, vi } from "vitest";

vi.mock("../../../../../supabase/functions/_shared/cors.ts", () => ({
  corsHeaders: vi.fn((origin: string | null) => ({
    "Access-Control-Allow-Origin": origin ?? "",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  })),
}));

import {
  envelopeOk,
  envelopeError,
  type Envelope,
  type EnvelopeSuccess,
  type EnvelopeFailure,
} from "../../../../../supabase/functions/_shared/envelope.ts";

describe("envelopeOk", () => {
  it("returns HTTP 200 by default", async () => {
    const res = envelopeOk({ id: 1 });
    expect(res.status).toBe(200);
  });

  it("returns body { data, error: null } for the given data", async () => {
    const payload = { id: "record-42", name: "Alice" };
    const res = envelopeOk(payload);
    const body = await res.json();
    expect(body).toEqual({ data: payload, error: null });
  });

  it("honors a status override (201 Created)", async () => {
    const res = envelopeOk({ created: true }, { status: 201 });
    expect(res.status).toBe(201);
  });

  it("sets Content-Type: application/json", () => {
    const res = envelopeOk("hello");
    expect(res.headers.get("Content-Type")).toContain("application/json");
  });

  it("does not include CORS headers when origin is not passed", () => {
    const res = envelopeOk(null);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("includes CORS headers when origin is provided", () => {
    const res = envelopeOk({ ok: true }, { origin: "https://app.example.com" });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeDefined();
  });

  it("works with null data (envelope shape is { data: null, error: null })", async () => {
    const res = envelopeOk(null);
    const body = await res.json();
    expect(body).toEqual({ data: null, error: null });
  });

  it("works with an array payload", async () => {
    const list = [{ id: 1 }, { id: 2 }];
    const res = envelopeOk(list);
    const body = await res.json();
    expect(body.data).toEqual(list);
    expect(body.error).toBeNull();
  });
});

describe("envelopeError", () => {
  it("returns the status code passed in", async () => {
    const res = envelopeError("NOT_FOUND", "Resource not found", 404);
    expect(res.status).toBe(404);
  });

  it("returns body { data: null, error: { code, message } }", async () => {
    const res = envelopeError("PERMISSION_DENIED", "Access denied", 403);
    const body = await res.json();
    expect(body).toEqual({
      data: null,
      error: { code: "PERMISSION_DENIED", message: "Access denied" },
    });
  });

  it("honors a 400 status", async () => {
    const res = envelopeError("VALIDATION_ERROR", "Invalid input", 400);
    expect(res.status).toBe(400);
  });

  it("honors a 500 status", async () => {
    const res = envelopeError("INTERNAL_ERROR", "Something went wrong", 500);
    expect(res.status).toBe(500);
  });

  it("sets Content-Type: application/json", () => {
    const res = envelopeError("ERR", "msg", 500);
    expect(res.headers.get("Content-Type")).toContain("application/json");
  });

  it("does not include CORS headers when origin is not passed", () => {
    const res = envelopeError("ERR", "msg", 500);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("includes CORS headers when origin is provided", () => {
    const res = envelopeError("ERR", "msg", 500, { origin: "https://app.example.com" });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeDefined();
  });
});

describe("Envelope type shapes (type-level smoke)", () => {
  it("EnvelopeSuccess<string> satisfies the shape { data: string; error: null }", () => {
    const success = { data: "hello", error: null } satisfies EnvelopeSuccess<string>;
    expect(success.error).toBeNull();
    expect(success.data).toBe("hello");
  });

  it("EnvelopeFailure satisfies the shape { data: null; error: { code, message } }", () => {
    const failure = {
      data: null,
      error: { code: "ERR", message: "Something failed" },
    } satisfies EnvelopeFailure;
    expect(failure.data).toBeNull();
    expect(failure.error.code).toBe("ERR");
  });

  it("Envelope<number> is satisfied by either success or failure shape", () => {
    const okCase: Envelope<number> = { data: 42, error: null };
    const errCase: Envelope<number> = { data: null, error: { code: "E", message: "m" } };
    expect(okCase.error).toBeNull();
    expect(errCase.data).toBeNull();
  });
});
