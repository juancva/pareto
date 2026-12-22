import { assert, assertEquals } from "jsr:@std/assert@1";

import { downloadableFileName } from "./file-name.ts";

const PDF = "application/pdf";
const bytes = (text: string) => new TextEncoder().encode(text).byteLength;

for (const name of [
  "Contrato de Año 2026 (versión final).pdf",
  'O\'Brien "draft" 100% + #3.pdf',
  "re\u0301sume\u0301.pdf",
  "résumé.pdf",
  "契約書 👩‍👩‍👧.PDF",
  "v1.2.pdf",
]) {
  Deno.test(`keeps the name exactly as the person wrote it: ${name}`, () => {
    assertEquals(downloadableFileName(name, PDF), name);
  });
}

for (const [what, raw, expected] of [
  ["a path is not a place to write to", "../../etc/passwd.pdf", ".._.._etc_passwd.pdf"],
  ["a Windows path", "C:\\temp\\a.pdf", "C:_temp_a.pdf"],
  ["a header break", "a\r\nSet-Cookie: x\0.pdf", "aSet-Cookie: x.pdf"],
  ["a reversed extension", "invoice\u202Efdp.exe", "invoicefdp.exe.pdf"],
  ["another extension", "setup.exe", "setup.exe.pdf"],
  ["half of an emoji", "a\uD83D.pdf", "a\uFFFD.pdf"],
  ["only an extension", ".pdf", "file.pdf"],
  ["only spaces", "   ", "file.pdf"],
] as const) {
  Deno.test(`makes safe: ${what}`, () => {
    assertEquals(downloadableFileName(raw, PDF), expected);
  });
}

Deno.test(
  "a photo that was compressed to another type gets the extension of what is stored",
  () => {
    assertEquals(downloadableFileName("Playa.JPG", "image/webp"), "Playa.webp");
    assertEquals(downloadableFileName("Playa.jpeg", "image/jpeg"), "Playa.jpeg");
  },
);

Deno.test("a long name is cut between characters and keeps its extension", () => {
  const name = downloadableFileName("🙂".repeat(100) + ".pdf", PDF);
  assertEquals(name, "🙂".repeat(62) + ".pdf");
  assert(bytes(name) <= 255);
});
