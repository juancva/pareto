import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { render } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { brand } from "./brand.ts";
import { emailBrand } from "./email-brand.ts";
import { EmailLayout } from "./email-layout.tsx";
import { EMAIL_FONT } from "./email-styles.ts";
import { withoutLinks } from "./without-links.ts";

function brandOnSite(siteUrl: string) {
  Deno.env.set("NEXT_PUBLIC_SITE_URL", siteUrl);
  return emailBrand();
}

const PRIVATE_LINK = "https://app.example.com/confirm?token_hash=abc";

async function textOfEmailWith(postalAddress: string, privateLink?: string) {
  const text = await render(
    React.createElement(EmailLayout, {
      ...brandOnSite("https://app.example.com"),
      postalAddress,
      privateLink,
      title: "Title",
      preview: "Preview",
    }),
    { plainText: true, htmlToTextOptions: { whitespaceCharacters: " \n" } },
  );
  return text.replace(/\s+/g, " ");
}

for (const siteUrl of ["https://app.example.com", "https://app.example.com/"]) {
  Deno.test(`builds the logo address from the site URL ${siteUrl}`, () => {
    assertEquals(brandOnSite(siteUrl).logoUrl, `https://app.example.com${brand.emailLogoPath}`);
  });
}

Deno.test("an environment without a site URL shows the name in place of the logo", async () => {
  for (const siteUrl of ["", "not an address"]) {
    const withoutLogo = brandOnSite(siteUrl);
    assertEquals(withoutLogo.logoUrl, undefined);
    const html = await render(
      React.createElement(EmailLayout, { ...withoutLogo, title: "Title", preview: "Preview" }),
    );
    assertEquals(html.includes("<img"), false);
    assertStringIncludes(html.slice(0, html.indexOf("<h1")), withoutLinks(brand.appName));
  }
});

Deno.test("the font comes from the site, and an environment without a site has none", async () => {
  const cssOn = (siteUrl: string) =>
    render(
      React.createElement(EmailLayout, {
        ...brandOnSite(siteUrl),
        title: "Title",
        preview: "Preview",
      }),
    );
  assertStringIncludes(
    await cssOn("https://app.example.com"),
    `url(https://app.example.com${EMAIL_FONT.path})`,
  );
  assertEquals((await cssOn("")).includes("@font-face"), false);
});

Deno.test("in dark mode the cell that holds the text turns dark too", async () => {
  const html = await render(
    React.createElement(EmailLayout, { ...emailBrand(), title: "Title", preview: "Preview" }),
  );
  assertStringIncludes(html, '<td style="background-color:#ffffff');
  assertStringIncludes(html, ".email-page td { background-color:");
});

Deno.test("the footer names the postal address, and leaves an empty one out", async () => {
  assertStringIncludes(
    await textOfEmailWith("123 Main St"),
    `${withoutLinks(brand.appName)}, 123 Main St ·`,
  );
  assertStringIncludes(await textOfEmailWith(""), `${withoutLinks(brand.appName)} · Need help?`);
});

Deno.test("an email with a private link prints it, and the postal address too", async () => {
  const text = await textOfEmailWith("123 Main St", PRIVATE_LINK);
  assertStringIncludes(text, PRIVATE_LINK);
  assertStringIncludes(text, `${withoutLinks(brand.appName)}, 123 Main St ·`);
});

function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
  const [lighter = 0, darker = 0] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

Deno.test("the footer can be read on the background it lies on", async () => {
  assertEquals(contrast("#000000", "#ffffff"), 21);
  for (const privateLink of [undefined, PRIVATE_LINK]) {
    const html = await render(
      React.createElement(EmailLayout, {
        ...brandOnSite("https://app.example.com"),
        title: "Title",
        preview: "Preview",
        privateLink,
      }),
    );
    const card = html.slice(html.lastIndexOf("background-color:"));
    const background = card.match(/#[0-9a-f]{6}/)?.[0] ?? "";
    const footer = html.slice(html.lastIndexOf("<hr"));
    const colors = [...footer.matchAll(/[";]color:(#[0-9a-f]{6})/g)].map(([, color = ""]) => color);
    assertEquals(colors.length, privateLink ? 4 : 2);
    for (const color of colors) assertEquals(contrast(color, background) >= 4.5, true, color);
  }
});
