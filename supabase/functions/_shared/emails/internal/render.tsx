import { Button, Heading, Link, render, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";
import "npm:react-dom@19.3.1";

import { emailBrand } from "../../email-brand.ts";
import { EmailLayout } from "../../email-layout.tsx";
import { styles } from "../../email-styles.ts";
import { LinkFooter } from "../../link-footer.tsx";
import { withoutLinks } from "../../without-links.ts";
import type { EmailContent, EmailTemplate } from "../catalog.ts";
import type { EmailBlock, EmailInline, EmailMark } from "./document.ts";
import { fillLink } from "./links.ts";
import { valuesOf } from "./values.ts";
import { fillVariables } from "./variables.ts";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

interface Filling {
  appUrl: string;
  secret: string;
  label: string;
  fill: (text: string) => string;
}

const NON_BREAKING_SPACE = "\u00a0";

const TAG_OF_MARK = { bold: "strong", italic: "em", underline: "u" } as const;

function renderMark(mark: EmailMark, children: React.ReactNode, { appUrl }: Filling) {
  if (mark.type !== "link") return React.createElement(TAG_OF_MARK[mark.type], null, children);
  return (
    <Link href={fillLink(mark.attrs.href, appUrl)} style={styles.link}>
      {children}
    </Link>
  );
}

function renderInlines(inlines: EmailInline[] | undefined, filling: Filling) {
  if (!inlines) return NON_BREAKING_SPACE;
  return inlines.map((inline, index) => (
    <React.Fragment key={index}>
      {inline.type === "hardBreak"
        ? React.createElement("br")
        : (inline.marks ?? []).reduce<React.ReactNode>(
            (children, mark) => renderMark(mark, children, filling),
            filling.fill(inline.text),
          )}
    </React.Fragment>
  ));
}

function renderBlock(block: EmailBlock, filling: Filling) {
  switch (block.type) {
    case "paragraph":
      return <Text style={styles.paragraph}>{renderInlines(block.content, filling)}</Text>;
    case "heading":
      return (
        <Heading as={block.attrs.level < 3 ? "h2" : "h3"} style={styles.subheading}>
          {renderInlines(block.content, filling)}
        </Heading>
      );
    case "bulletList":
    case "orderedList":
      return React.createElement(
        block.type === "bulletList" ? "ul" : "ol",
        { style: styles.list },
        block.content.map((item, index) =>
          React.createElement("li", { key: index }, renderBlocks(item.content, filling)),
        ),
      );
    case "blockquote":
      return React.createElement(
        "blockquote",
        { style: styles.quote },
        renderBlocks(block.content, filling),
      );
    case "emailButton":
      return (
        <Button href={filling.secret} style={styles.button}>
          {filling.fill(filling.label)}
        </Button>
      );
    case "emailCode":
      return (
        <Text style={{ ...styles.code, fontSize: "24px", padding: "12px 24px" }}>
          {filling.secret}
        </Text>
      );
  }
}

function renderBlocks(blocks: EmailBlock[], filling: Filling): React.ReactNode {
  return blocks.map((block, index) => (
    <React.Fragment key={index}>{renderBlock(block, filling)}</React.Fragment>
  ));
}

export async function renderEmail(
  template: EmailTemplate,
  content: EmailContent,
  secret: string,
): Promise<RenderedEmail> {
  const brand = emailBrand();
  const values = valuesOf(template, Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "");
  const fill = (text: string) =>
    fillVariables(text, { ...values, app_name: withoutLinks(values.app_name) });
  const email = (
    <EmailLayout
      {...brand}
      title={fill(content.subject)}
      preview={fill(template.preheader)}
      footer={
        template.action === "link" ? (
          <LinkFooter actionUrl={secret} supportEmail={brand.supportEmail} />
        ) : undefined
      }
    >
      {renderBlocks(content.body.content, {
        appUrl: values.app_url,
        secret,
        label: content.button_label ?? "",
        fill,
      })}
    </EmailLayout>
  );
  return {
    subject: fillVariables(content.subject, values).replace(/\p{Cc}+/gu, " "),
    html: await render(email),
    text: await render(email, { plainText: true }),
  };
}
