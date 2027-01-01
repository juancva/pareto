import type { EmailBlock, EmailInline } from "./document.ts";
import { fillLink } from "./links.ts";

export interface Filling {
  ofLink: Parameters<typeof fillLink>[1];
  secret: string;
  button: { label: string; href: string };
  fill: (text: string) => string;
}

type LinkedText = { text: string; href?: string };

const withSingleSpaces = (text: string) => text.replace(/[ \t\r\n\f]+/g, " ");

export const onOneLine = (text: string) => withSingleSpaces(text).trim();

const hrefOf = (inline: EmailInline) =>
  inline.type === "text"
    ? inline.marks?.find((mark) => mark.type === "link")?.attrs.href
    : undefined;

function joinTextOfSameLink(inlines: EmailInline[], { fill }: Filling): LinkedText[] {
  return inlines.reduce<LinkedText[]>((runs, inline) => {
    const text = inline.type === "hardBreak" ? "\n" : withSingleSpaces(fill(inline.text));
    const href = hrefOf(inline);
    const last = runs.at(-1);
    return last && last.href === href
      ? [...runs.slice(0, -1), { href, text: last.text + text }]
      : [...runs, { href, text }];
  }, []);
}

const addressAsText = (href: string) => href.replace(/^mailto:/, "");

function textOfInlines(
  inlines: EmailInline[] = [],
  filling: Filling,
  write = (text: string) => text,
): string {
  return joinTextOfSameLink(inlines, filling)
    .map(({ text, href }, index, runs) => {
      const address = href && addressAsText(fillLink(href, filling.ofLink));
      if (!address) return write(text);
      const touchesNextWord = /^[\p{L}\p{N}]/u.test(runs[index + 1]?.text ?? "");
      const written = text.trim() === address ? text : `${write(text)} ${address}`;
      return touchesNextWord ? `${written} ` : written;
    })
    .join("")
    .split("\n")
    .map(onOneLine)
    .join("\n")
    .trim();
}

const startingWith = (first: string, rest: string, text: string) =>
  first + text.replaceAll("\n", `\n${rest}`);

function textOfBlock(block: EmailBlock, filling: Filling): string {
  switch (block.type) {
    case "paragraph":
      return textOfInlines(block.content, filling);
    case "heading":
      return textOfInlines(block.content, filling, (text) => text.toUpperCase());
    case "bulletList":
    case "orderedList":
      return block.content
        .map((item, index) => {
          const marker = block.type === "bulletList" ? "* " : `${index + 1}. `;
          return startingWith(
            marker,
            " ".repeat(marker.length),
            textOfBlocks(item.content, filling),
          );
        })
        .join("\n");
    case "blockquote":
      return startingWith("> ", "> ", textOfBlocks(block.content, filling));
    case "emailButton":
      return `${onOneLine(filling.fill(filling.button.label))} ${addressAsText(filling.button.href)}`;
    case "emailCode":
      return filling.secret;
  }
}

export const textOfBlocks = (blocks: EmailBlock[], filling: Filling): string =>
  blocks
    .map((block) => textOfBlock(block, filling))
    .filter(Boolean)
    .join("\n\n");
