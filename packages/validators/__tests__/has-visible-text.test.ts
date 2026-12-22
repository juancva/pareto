import { describe, expect, it } from "vitest";
import { hasVisibleText } from "../src/index";

describe("hasVisibleText", () => {
  it.each([
    "",
    "  \n ",
    "<p></p>",
    "<p><br></p>",
    "<p>&nbsp;</p>",
    "<p>\u00a0</p>",
    '<p><a href="https://example.com"></a></p>',
    '<img src="https://example.com/a.png">',
  ])("is false for %j", (html) => {
    expect(hasVisibleText(html)).toBe(false);
  });

  it.each(["Terms", "<p>1</p>", "<p>&lt;</p>", "<h1></h1><p>a</p>"])("is true for %j", (html) => {
    expect(hasVisibleText(html)).toBe(true);
  });
});
