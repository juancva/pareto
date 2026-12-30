import { Button, Heading, Link, render, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";
import "npm:react-dom@19.3.1";

import { emailBrand } from "../../email-brand.ts";
import { EmailLayout } from "../../email-layout.tsx";
import { BUTTON_CLASS, styles } from "../../email-styles.ts";
import type { EmailContent, EmailTemplate } from "../catalog.ts";
import type { EmailBlock, EmailInline, EmailMark } from "./document.ts";
import { fillLink } from "./links.ts";
import { type EmailFilling, valuesOfSubject, valuesOfText } from "./values.ts";
import { fillVariables } from "./variables.ts";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

interface Filling {
  ofLink: Parameters<typeof fillLink>[1];
  secret: string;
  button: { label: string; href: string };
  fill: (text: string) => string;
}

const NON_BREAKING_SPACE = "\u00a0";
const ONLY_VISIBLE_SPACES = " \t\r\n\f";

const TAG_OF_MARK = { bold: "strong", italic: "em", underline: "u" } as const;

function renderMark(mark: EmailMark, children: React.ReactNode, { ofLink }: Filling) {
  if (mark.type !== "link") return React.createElement(TAG_OF_MARK[mark.type], null, children);
  return (
    <Link href={fillLink(mark.attrs.href, ofLink)} style={styles.writtenLink}>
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
        <Button href={filling.button.href} className={BUTTON_CLASS} style={styles.button}>
          {filling.fill(filling.button.label)}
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
  values: EmailFilling,
): Promise<RenderedEmail> {
  const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "";
  const ofSubject = valuesOfSubject(template, siteUrl);
  const ofText = valuesOfText(template, siteUrl, values);
  const fill = (text: string) => fillVariables(text, ofText);
  const { secret = "" } = values;
  const href = content.button_url ? fillLink(content.button_url, ofSubject) : secret;
  const email = (
    <EmailLayout
      {...emailBrand()}
      title={fill(content.subject)}
      preview={fill(template.preheader)}
      privateLink={template.action === "link" ? secret : undefined}
    >
      {renderBlocks(content.body.content, {
        ofLink: ofSubject,
        secret,
        button: { label: content.button_label ?? "", href },
        fill,
      })}
    </EmailLayout>
  );
  return {
    subject: fillVariables(content.subject, ofSubject).replace(/\p{Cc}+/gu, " "),
    html: await render(email),
    text: await render(email, {
      plainText: true,
      htmlToTextOptions: { whitespaceCharacters: ONLY_VISIBLE_SPACES },
    }),
  };
}
