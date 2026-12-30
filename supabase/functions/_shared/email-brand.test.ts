import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { render } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { brand } from "./brand.ts";
import { emailBrand } from "./email-brand.ts";
import { EmailLayout } from "./email-layout.tsx";

function brandOnSite(siteUrl: string) {
  Deno.env.set("NEXT_PUBLIC_SITE_URL", siteUrl);
  return emailBrand();
}

const textOfEmailWith = (postalAddress: string) =>
  render(
    React.createElement(EmailLayout, {
      ...brandOnSite("https://app.example.com"),
      postalAddress,
      title: "Title",
      preview: "Preview",
    }),
    { plainText: true },
  );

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
    assertStringIncludes(html, brand.appName);
  }
});

Deno.test("the footer names the postal address, and leaves an empty one out", async () => {
  assertStringIncludes(await textOfEmailWith("123 Main St"), `${brand.appName}, 123 Main St.`);
  assertStringIncludes(await textOfEmailWith(""), `${brand.appName}. Need help?`);
});
