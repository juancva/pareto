import React from "npm:react@19.3.1";
import { renderToStaticMarkup } from "npm:react-dom@19.3.1/server";

import { emailBrand } from "../../email-brand.ts";
import { Button, Link } from "../../email-elements.tsx";
import { EmailLayout, layoutText } from "../../email-layout.tsx";
import { looks } from "../../email-styles.ts";
import type { EmailContent, EmailTemplate } from "../catalog.ts";
import type { EmailBlock, EmailInline, EmailMark } from "./document.ts";
import { fillLink } from "./links.ts";
import { type Filling, onOneLine, textOfBlocks } from "./text.ts";
import { type EmailFilling, fillSubject, valuesOfSubject, valuesOfText } from "./values.ts";
import { fillVariables } from "./variables.ts";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const NON_BREAKING_SPACE = "\u00a0";
const DOCTYPE =
  '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">';

const TAG_OF_MARK = { bold: "strong", italic: "em", underline: "u" } as const;

function renderMark(mark: EmailMark, children: React.ReactNode, { ofLink }: Filling) {
  if (mark.type !== "link") return React.createElement(TAG_OF_MARK[mark.type], null, children);
  return (
    <Link href={fillLink(mark.attrs.href, ofLink)} look={looks.writtenLink}>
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

function renderBlock(block: EmailBlock, filling: Filling, isAfterAction = false) {
  switch (block.type) {
    case "paragraph":
      return (
        <p {...(isAfterAction ? looks.small : looks.paragraph)}>
          {renderInlines(block.content, filling)}
        </p>
      );
    case "heading": {
      const Heading = block.attrs.level < 3 ? "h2" : "h3";
      return <Heading {...looks.subheading}>{renderInlines(block.content, filling)}</Heading>;
    }
    case "bulletList":
    case "orderedList":
      return React.createElement(
        block.type === "bulletList" ? "ul" : "ol",
        looks.list,
        block.content.map((item, index) =>
          React.createElement("li", { key: index }, renderBlocks(item.content, filling)),
        ),
      );
    case "blockquote":
      return React.createElement("blockquote", looks.quote, renderBlocks(block.content, filling));
    case "emailButton":
      return (
        <Button href={filling.button.href} look={looks.button}>
          {filling.fill(filling.button.label)}
        </Button>
      );
    case "emailCode":
      return <p {...looks.code}>{filling.secret}</p>;
  }
}

function renderBlocks(blocks: EmailBlock[], filling: Filling): React.ReactNode {
  const action = blocks.findIndex(({ type }) => type === "emailButton" || type === "emailCode");
  return blocks.map((block, index) => (
    <React.Fragment key={index}>
      {renderBlock(block, filling, action >= 0 && index > action)}
    </React.Fragment>
  ));
}

export function renderEmail(
  template: EmailTemplate,
  content: EmailContent,
  values: EmailFilling,
): RenderedEmail {
  const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "";
  const ofSubject = valuesOfSubject(template, siteUrl);
  const ofText = valuesOfText(template, siteUrl, values);
  const fill = (text: string) => fillVariables(text, ofText);
  const { secret = "" } = values;
  const href = content.button_url ? fillLink(content.button_url, ofSubject) : secret;
  const filling: Filling = {
    ofLink: ofSubject,
    secret,
    button: { label: content.button_label ?? "", href },
    fill,
  };
  const layout = {
    ...emailBrand(),
    title: fill(content.subject),
    preview: fill(template.preheader),
    privateLink: template.action === "link" ? secret : undefined,
  };
  const blocks = content.body.content;
  return {
    subject: fillSubject(content.subject, template, siteUrl),
    html:
      DOCTYPE +
      renderToStaticMarkup(<EmailLayout {...layout}>{renderBlocks(blocks, filling)}</EmailLayout>),
    text: layoutText({ ...layout, title: onOneLine(layout.title) }, textOfBlocks(blocks, filling)),
  };
}
