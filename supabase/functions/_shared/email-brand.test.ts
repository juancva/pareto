import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import React from "npm:react@19.3.1";
import { renderToStaticMarkup } from "npm:react-dom@19.3.1/server";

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

function emailWith(postalAddress: string, privateLink?: string): string {
  const layout = {
    ...brandOnSite("https://app.example.com"),
    postalAddress,
    privateLink,
    title: "Title",
    preview: "Preview",
  };
  return renderToStaticMarkup(React.createElement(EmailLayout, layout));
}

Deno.test("the logo and the font come from the site", () => {
  const { logoUrl, fontUrl } = brandOnSite("https://app.example.com/");
  assertEquals(logoUrl, `https://app.example.com${brand.emailLogoPath}`);
  assertEquals(fontUrl, `https://app.example.com${EMAIL_FONT.path}`);
});

Deno.test(
  "the logo and the font come from EMAIL_ASSETS_URL when the site is behind a login",
  () => {
    const folder = "https://project.supabase.co/storage/v1/object/public/app-assets";
    try {
      for (const address of [folder, `${folder}/`]) {
        Deno.env.set("EMAIL_ASSETS_URL", address);
        const { logoUrl, fontUrl } = brandOnSite("https://app.example.com");
        assertEquals(logoUrl, `${folder}${brand.emailLogoPath}`);
        assertEquals(fontUrl, `${folder}${EMAIL_FONT.path}`);
      }
    } finally {
      Deno.env.delete("EMAIL_ASSETS_URL");
    }
  },
);

Deno.test("an environment without a site URL shows the name in place of the logo", () => {
  for (const siteUrl of ["", "not an address"]) {
    const withoutLogo = brandOnSite(siteUrl);
    assertEquals(withoutLogo.logoUrl, undefined);
    const html = renderToStaticMarkup(
      React.createElement(EmailLayout, { ...withoutLogo, title: "Title", preview: "Preview" }),
    );
    assertEquals(/<img|@font-face/.test(html), false);
    assertStringIncludes(html.slice(0, html.indexOf("<h1")), withoutLinks(brand.appName));
  }
});

Deno.test("an email carries its font and its dark colors", () => {
  const html = emailWith("");
  assertStringIncludes(html, "@font-face");
  assertStringIncludes(html, "prefers-color-scheme: dark");
});

Deno.test("the footer leaves an empty postal address out", () => {
  assertStringIncludes(emailWith(""), `${withoutLinks(brand.appName)} · Need help?`);
});

Deno.test("an email with a private link prints it and the postal address", () => {
  const html = emailWith("123 Main St", PRIVATE_LINK);
  assertStringIncludes(html, "Button not working? Open this link: ");
  assertStringIncludes(html, `href="${PRIVATE_LINK}"`);
  assertStringIncludes(html, `${withoutLinks(brand.appName)}, 123 Main St ·`);
});
