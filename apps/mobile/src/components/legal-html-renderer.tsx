/**
 * Renderer for the constrained HTML subset used by legal pages.
 *
 * The web app stores HTML produced by a Tiptap editor and run through
 * sanitizeLegalPageHtml (apps/web/lib/sanitize-html.ts). That whitelist
 * is locked to:
 *   h1-h6, p, strong, em, u, a, ul, ol, li, blockquote, br
 * plus the `href` attribute on `<a>`.
 *
 * We parse with htmlparser2 (maintained, ~25KB, pure JS) and render
 * with the native Text/View components used elsewhere in the app, so
 * typography matches design tokens and dark mode works for free.
 *
 * Why a custom renderer instead of react-native-render-html:
 *   - The tag surface is tiny and stable (13 tags).
 *   - react-native-render-html last shipped in 2022 (fails the <=6mo
 *     dependency freshness rule).
 *   - We get full control over token mapping with no transitive deps.
 */
import { Parser, type Handler } from "htmlparser2";
import React, { useMemo } from "react";
import { Linking, View } from "react-native";

import { Text } from "@/components/ui/text";

type Block =
  | { kind: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; children: Inline[] }
  | { kind: "paragraph"; children: Inline[] }
  | { kind: "blockquote"; children: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] };

type Inline =
  | { kind: "text"; value: string; bold?: boolean; italic?: boolean; underline?: boolean }
  | { kind: "link"; href: string; children: Inline[] }
  | { kind: "break" };

interface ParsedDoc {
  blocks: Block[];
}

const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);
const BLOCK_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6", "p", "blockquote", "ul", "ol"]);
const SAFE_HREF_SCHEME = /^(https?:|mailto:)/i;

function parseLegalHtml(html: string): ParsedDoc {
  const blocks: Block[] = [];

  let currentBlock: Block | null = null;
  let currentListItem: Inline[] | null = null;
  // Stack of inline marks active at the current cursor position.
  const inlineStack: { tag: string; href?: string; children: Inline[] }[] = [];

  function inlineTarget(): Inline[] {
    if (inlineStack.length > 0) {
      return inlineStack[inlineStack.length - 1].children;
    }
    if (currentListItem) return currentListItem;
    if (currentBlock && currentBlock.kind !== "list") return currentBlock.children;
    // Implicit paragraph for stray text.
    const para: Block = { kind: "paragraph", children: [] };
    blocks.push(para);
    currentBlock = para;
    return para.children;
  }

  function pushBlock(block: Block) {
    blocks.push(block);
    currentBlock = block;
  }

  const handler: Partial<Handler> = {
    onopentag(name, attribs) {
      const tag = name.toLowerCase();
      // Block-level open: close any pending implicit paragraph before pushing
      // the new block. Otherwise an implicit paragraph created by stray text
      // remains as currentBlock and the inline-target heuristic mis-routes
      // subsequent text into it.
      if (BLOCK_TAGS.has(tag)) currentBlock = null;
      if (HEADING_TAGS.has(tag)) {
        const level = Number(tag.slice(1)) as 1 | 2 | 3 | 4 | 5 | 6;
        pushBlock({ kind: "heading", level, children: [] });
        return;
      }
      if (tag === "p") {
        pushBlock({ kind: "paragraph", children: [] });
        return;
      }
      if (tag === "blockquote") {
        pushBlock({ kind: "blockquote", children: [] });
        return;
      }
      if (tag === "ul" || tag === "ol") {
        pushBlock({ kind: "list", ordered: tag === "ol", items: [] });
        return;
      }
      if (tag === "li") {
        currentListItem = [];
        return;
      }
      if (tag === "br") {
        inlineTarget().push({ kind: "break" });
        return;
      }
      if (tag === "strong" || tag === "em" || tag === "u") {
        inlineStack.push({ tag, children: [] });
        return;
      }
      if (tag === "a") {
        // Read href directly from attribs (the onopentag arg). The previous
        // onattribute handler is fragile: htmlparser2 fires attribute events
        // for malformed inputs in ways that can mis-attribute href to a
        // sibling/child frame. attribs is the canonical source.
        const rawHref = (attribs?.href ?? "").trim();
        // Defense-in-depth: web sanitizer already filters schemes, but reject
        // unsafe schemes at parse time so a hostile payload renders as plain
        // text instead of a tappable underlined "link" with a silent no-op.
        const href = SAFE_HREF_SCHEME.test(rawHref) ? rawHref : "";
        inlineStack.push({ tag: "a", href, children: [] });
        return;
      }
    },
    ontext(text) {
      if (!text) return;
      inlineTarget().push({ kind: "text", value: text });
    },
    onclosetag(name) {
      const tag = name.toLowerCase();
      if (tag === "li") {
        if (currentBlock && currentBlock.kind === "list" && currentListItem) {
          currentBlock.items.push(currentListItem);
        }
        currentListItem = null;
        return;
      }
      if (tag === "strong" || tag === "em" || tag === "u") {
        const popped = inlineStack.pop();
        if (!popped) return;
        const marks = {
          bold: popped.tag === "strong",
          italic: popped.tag === "em",
          underline: popped.tag === "u",
        };
        const target = inlineTarget();
        for (const child of popped.children) {
          if (child.kind === "text") {
            target.push({
              kind: "text",
              value: child.value,
              bold: child.bold || marks.bold,
              italic: child.italic || marks.italic,
              underline: child.underline || marks.underline,
            });
          } else {
            target.push(child);
          }
        }
        return;
      }
      if (tag === "a") {
        const popped = inlineStack.pop();
        if (!popped) return;
        inlineTarget().push({
          kind: "link",
          href: popped.href ?? "",
          children: popped.children,
        });
        return;
      }
      if (HEADING_TAGS.has(tag) || tag === "p" || tag === "blockquote" || tag === "ul" || tag === "ol") {
        currentBlock = null;
      }
    },
  };

  const parser = new Parser(handler, { decodeEntities: true });
  parser.write(html);
  parser.end();

  return { blocks };
}

function safeOpen(href: string) {
  if (!href) return;
  if (!/^(https?:|mailto:)/i.test(href)) return;
  void Linking.openURL(href).catch(() => {});
}

function InlineRun({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((node, idx) => {
        if (node.kind === "break") {
          return <Text key={idx}>{"\n"}</Text>;
        }
        if (node.kind === "link") {
          // Empty href = parse-time scheme rejection. Render as plain Text so
          // assistive tech does not announce a non-functional "link".
          if (!node.href) {
            return (
              <Text key={idx}>
                <InlineRun nodes={node.children} />
              </Text>
            );
          }
          return (
            <Text
              key={idx}
              className="text-primary underline"
              accessibilityRole="link"
              onPress={() => safeOpen(node.href)}
            >
              <InlineRun nodes={node.children} />
            </Text>
          );
        }
        const className = [
          node.bold ? "font-semibold" : "",
          node.italic ? "italic" : "",
          node.underline ? "underline" : "",
        ]
          .filter(Boolean)
          .join(" ");
        return (
          <Text key={idx} className={className || undefined}>
            {node.value}
          </Text>
        );
      })}
    </>
  );
}

const HEADING_VARIANT = {
  1: "h1",
  2: "h2",
  3: "h3",
  4: "h4",
  5: "h4",
  6: "h4",
} as const;

function BlockNode({ block, index }: { block: Block; index: number }) {
  if (block.kind === "heading") {
    return (
      <Text
        variant={HEADING_VARIANT[block.level]}
        className={index === 0 ? "text-left" : "mt-6 text-left"}
      >
        <InlineRun nodes={block.children} />
      </Text>
    );
  }
  if (block.kind === "paragraph") {
    return (
      <Text variant="p">
        <InlineRun nodes={block.children} />
      </Text>
    );
  }
  if (block.kind === "blockquote") {
    return (
      <Text variant="blockquote">
        <InlineRun nodes={block.children} />
      </Text>
    );
  }
  return (
    <View className="mt-3 flex flex-col gap-2 pl-4">
      {block.items.map((item, i) => (
        <View key={i} className="flex flex-row gap-2">
          <Text className="text-foreground">
            {block.ordered ? `${i + 1}.` : "•"}
          </Text>
          <Text className="flex-1 leading-7">
            <InlineRun nodes={item} />
          </Text>
        </View>
      ))}
    </View>
  );
}

interface LegalHtmlRendererProps {
  html: string;
}

export function LegalHtmlRenderer({ html }: LegalHtmlRendererProps) {
  const doc = useMemo(() => parseLegalHtml(html), [html]);
  return (
    <View className="flex flex-col">
      {doc.blocks.map((block, i) => (
        <BlockNode key={i} block={block} index={i} />
      ))}
    </View>
  );
}
