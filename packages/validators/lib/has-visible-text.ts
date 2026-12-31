const TAGS_AND_SPACES = /<[^<>]*>|&nbsp;|\s/g;

export function hasVisibleText(html: string): boolean {
  return html.replace(TAGS_AND_SPACES, "") !== "";
}
