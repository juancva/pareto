/**
 * Unit tests for the HTML sanitizers (DOMPurify wrappers).
 *
 * Priority: P0 (this is the ONLY XSS guard on stored legal-page content; an admin
 * cookie used to write a script payload directly via the upsert RPC is neutralized
 * here, and the same subset is re-applied at render time by HtmlRenderer).
 *
 * Covers `sanitizeLegalPageHtml` (the strict legal-page whitelist used in
 * lib/actions/admin/upsert-legal-page.ts) and `sanitizeHtml` (the permissive
 * render-time pass used in components/html-renderer.tsx).
 *
 * Environment: jsdom (vitest default). isomorphic-dompurify bundles its own jsdom,
 * so it runs without extra setup.
 */

import { describe, it, expect } from "vitest";

import { sanitizeHtml, sanitizeLegalPageHtml } from "@/lib/sanitize-html";

describe("sanitizeLegalPageHtml: allowed content passes through", () => {
  it("keeps whitelisted block + inline tags", () => {
    const html = "<h2>Title</h2><p>Body <strong>bold</strong> <em>italic</em> <u>under</u></p>";
    expect(sanitizeLegalPageHtml(html)).toBe(html);
  });

  it("keeps lists and blockquote", () => {
    const html =
      "<ul><li>one</li><li>two</li></ul><ol><li>a</li></ol><blockquote>quote</blockquote>";
    expect(sanitizeLegalPageHtml(html)).toBe(html);
  });

  it("keeps an https anchor with its href", () => {
    const out = sanitizeLegalPageHtml('<a href="https://example.com">link</a>');
    expect(out).toContain('href="https://example.com"');
    expect(out).toContain("link");
  });

  it("keeps a mailto anchor", () => {
    const out = sanitizeLegalPageHtml('<a href="mailto:legal@example.com">mail</a>');
    expect(out).toContain('href="mailto:legal@example.com"');
  });
});

describe("sanitizeLegalPageHtml: dangerous content is stripped", () => {
  it("strips <script> entirely (tag and contents)", () => {
    const out = sanitizeLegalPageHtml('<p>ok</p><script>alert("xss")</script>');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("alert");
    expect(out).toContain("<p>ok</p>");
  });

  it("strips <iframe>", () => {
    const out = sanitizeLegalPageHtml('<iframe src="https://evil.test"></iframe><p>ok</p>');
    expect(out).not.toContain("<iframe");
    expect(out).toContain("<p>ok</p>");
  });

  it("strips <style>", () => {
    const out = sanitizeLegalPageHtml("<style>body{display:none}</style><p>ok</p>");
    expect(out).not.toContain("<style");
    expect(out).not.toContain("display:none");
  });

  it("strips <form> and inputs", () => {
    const out = sanitizeLegalPageHtml(
      '<form action="/steal"><input name="card" /></form><p>ok</p>',
    );
    expect(out).not.toContain("<form");
    expect(out).not.toContain("<input");
    expect(out).toContain("<p>ok</p>");
  });

  it("strips on* event-handler attributes but keeps the tag", () => {
    const out = sanitizeLegalPageHtml('<p onclick="steal()">hi</p>');
    expect(out).not.toContain("onclick");
    expect(out).not.toContain("steal");
    expect(out).toContain("hi");
  });

  it("strips a javascript: URI from href (drops the href, keeps the anchor text)", () => {
    const out = sanitizeLegalPageHtml('<a href="javascript:alert(1)">x</a>');
    expect(out).not.toContain("javascript:");
    expect(out).toContain("x");
  });

  it("strips a data: URI from href", () => {
    const out = sanitizeLegalPageHtml('<a href="data:text/html,<script>alert(1)</script>">x</a>');
    expect(out).not.toContain("data:");
    expect(out).not.toContain("alert");
  });

  it("strips unknown attributes (class, id, style) from allowed tags", () => {
    const out = sanitizeLegalPageHtml('<p class="evil" id="x" style="color:red">hi</p>');
    expect(out).not.toContain("class=");
    expect(out).not.toContain("id=");
    expect(out).not.toContain("style=");
    expect(out).toContain("hi");
  });

  it("strips non-whitelisted tags but keeps their text content", () => {
    const out = sanitizeLegalPageHtml("<div><span>text</span></div>");
    expect(out).not.toContain("<div");
    expect(out).not.toContain("<span");
    expect(out).toContain("text");
  });
});

describe("sanitizeHtml: permissive render-time pass", () => {
  it("strips <script> while keeping safe markup", () => {
    const out = sanitizeHtml('<p>safe</p><script>alert("xss")</script>');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("alert");
    expect(out).toContain("<p>safe</p>");
  });

  it("strips on* event handlers", () => {
    const out = sanitizeHtml('<img src="x" onerror="steal()">');
    expect(out).not.toContain("onerror");
    expect(out).not.toContain("steal");
  });
});
