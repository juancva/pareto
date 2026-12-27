import { assertEquals } from "jsr:@std/assert@1";

import { readWithBodyCap } from "./body-cap.ts";

const CHUNK = new Uint8Array(10).fill(97);

function endlessRequest(headers: HeadersInit = {}) {
  const seen = { chunks: 0, cancelled: false };
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        seen.chunks += 1;
        controller.enqueue(CHUNK);
        if (seen.chunks === 100) controller.close();
      },
      cancel() {
        seen.cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  return { seen, req: new Request("http://localhost/", { method: "POST", headers, body }) };
}

Deno.test("a body declared over the cap is refused without reading it", async () => {
  const { seen, req } = endlessRequest({ "content-length": "1000" });

  assertEquals(await readWithBodyCap(req, 25), {
    ok: false,
    reason: "too_large",
    byteLength: 1000,
    cap: 25,
  });
  assertEquals(seen, { chunks: 0, cancelled: true });
});

Deno.test("a body that hides its size is read only up to the cap", async () => {
  const { seen, req } = endlessRequest();

  assertEquals((await readWithBodyCap(req, 25)).ok, false);
  assertEquals(seen, { chunks: 3, cancelled: true });
});

Deno.test("a body that understates its size is still stopped at the cap", async () => {
  const { seen, req } = endlessRequest({ "content-length": "5" });

  assertEquals((await readWithBodyCap(req, 25)).ok, false);
  assertEquals(seen.chunks, 3);
});

Deno.test("a character split between two chunks arrives whole", async () => {
  const bytes = new TextEncoder().encode("ñ🙂");
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
      controller.close();
    },
  });
  const req = new Request("http://localhost/", { method: "POST", body });

  assertEquals(await readWithBodyCap(req, bytes.byteLength), { ok: true, raw: "ñ🙂" });
});

Deno.test("a request without a body reads as empty text", async () => {
  const req = new Request("http://localhost/", { method: "POST" });
  assertEquals(await readWithBodyCap(req, 10), { ok: true, raw: "" });
});
