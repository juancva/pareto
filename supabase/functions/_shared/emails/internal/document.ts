import { isRecord } from "../../is-record.ts";
import { linkAsSaved } from "./links.ts";

export type EmailMark =
  { type: "bold" | "italic" | "underline" } | { type: "link"; attrs: { href: string } };

export type EmailInline =
  { type: "text"; text: string; marks?: EmailMark[] } | { type: "hardBreak" };

export type EmailBlock =
  | { type: "paragraph"; content?: EmailInline[] }
  | { type: "heading"; attrs: { level: number }; content?: EmailInline[] }
  | { type: "bulletList" | "orderedList"; content: EmailListItem[] }
  | { type: "blockquote"; content: EmailBlock[] }
  | { type: "emailButton" }
  | { type: "emailCode" };

export type EmailListItem = {
  type: "listItem";
  content: EmailBlock[];
};

export type EmailDocument = {
  type: "doc";
  content: EmailBlock[];
};

type Refuse = (message: string) => void;

const HEADING_LEVELS = [1, 2, 3, 4, 5, 6];

function refuseNode(node: unknown, refuse: Refuse): [] {
  const type = isRecord(node) && typeof node.type === "string" ? node.type : "This content";
  refuse(type === "image" ? "Images are not allowed in emails." : `${type} is not allowed here.`);
  return [];
}

function readEach<T>(content: unknown, read: (node: unknown) => T[]): T[] {
  return Array.isArray(content) ? content.flatMap(read) : [];
}

function readMarks(marks: unknown, refuse: Refuse): EmailMark[] {
  const read = readEach<EmailMark>(marks, (mark) => {
    if (!isRecord(mark)) return refuseNode(mark, refuse);
    const { type, attrs } = mark;
    if (type === "bold" || type === "italic" || type === "underline") return [{ type }];
    if (type === "link" && isRecord(attrs) && typeof attrs.href === "string") {
      return [{ type, attrs: { href: linkAsSaved(attrs.href) } }];
    }
    return refuseNode(mark, refuse);
  });
  return read.sort((one, other) => one.type.localeCompare(other.type));
}

function readInline(node: unknown, refuse: Refuse): EmailInline[] {
  if (isRecord(node) && node.type === "hardBreak") return [{ type: "hardBreak" }];
  if (!isRecord(node) || node.type !== "text" || typeof node.text !== "string") {
    return refuseNode(node, refuse);
  }
  const marks = readMarks(node.marks, refuse);
  return [{ type: "text", text: node.text, ...(marks.length > 0 && { marks }) }];
}

function readListItem(node: unknown, refuse: Refuse): EmailListItem[] {
  if (!isRecord(node) || node.type !== "listItem") return refuseNode(node, refuse);
  return [{ type: "listItem", content: readBlocks(node.content, refuse) }];
}

function readBlock(node: unknown, refuse: Refuse): EmailBlock[] {
  if (!isRecord(node)) return refuseNode(node, refuse);
  const inlines = readEach(
    node.type === "paragraph" || node.type === "heading" ? node.content : [],
    (child) => readInline(child, refuse),
  );
  const written = inlines.length > 0 && { content: inlines };
  switch (node.type) {
    case "paragraph":
      return [{ type: node.type, ...written }];
    case "heading": {
      const level = isRecord(node.attrs) ? node.attrs.level : undefined;
      const known = HEADING_LEVELS.find((allowed) => allowed === level);
      return known
        ? [{ type: node.type, attrs: { level: known }, ...written }]
        : refuseNode(node, refuse);
    }
    case "bulletList":
    case "orderedList":
      return [
        { type: node.type, content: readEach(node.content, (item) => readListItem(item, refuse)) },
      ];
    case "blockquote":
      return [{ type: node.type, content: readBlocks(node.content, refuse) }];
    case "emailButton":
    case "emailCode":
      return [{ type: node.type }];
    default:
      return refuseNode(node, refuse);
  }
}

function readBlocks(content: unknown, refuse: Refuse): EmailBlock[] {
  return readEach(content, (node) => readBlock(node, refuse));
}

export function normalizeDocument(value: unknown, refuse: Refuse): EmailDocument {
  if (!isRecord(value) || value.type !== "doc") refuseNode(value, refuse);
  return { type: "doc", content: readBlocks(isRecord(value) ? value.content : [], refuse) };
}

type EmailNode = EmailBlock | EmailListItem | EmailInline;

export function everyNode(nodes: readonly EmailNode[]): EmailNode[] {
  return nodes.flatMap((node) => [
    node,
    ...("content" in node && node.content ? everyNode(node.content) : []),
  ]);
}
