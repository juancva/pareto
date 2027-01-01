import React from "npm:react@19.3.1";

import { BUTTON_PADDING, looks } from "./email-styles.ts";

interface Look {
  className?: string;
  style: React.CSSProperties;
}

type WithChildren<P = object> = P & { children?: React.ReactNode };

const PREVIEW_LENGTH = 150;
const INVISIBLE = "\u00a0\u200c\u200b\u200d\u200e\u200f\ufeff";

const HIDDEN: React.CSSProperties = {
  display: "none",
  overflow: "hidden",
  lineHeight: "1px",
  opacity: 0,
  maxHeight: 0,
  maxWidth: 0,
};

const TABLE = {
  border: 0,
  width: "100%",
  cellPadding: "0",
  cellSpacing: "0",
  role: "presentation",
  align: "center",
} as const;

const WIDEST_OUTLOOK_SPACE_PX = 10;
const PERCENT_OF_A_PX = 50;
const POINTS_OF_A_PX = 3 / 4;

const outlookSpaceCount = Math.ceil(BUTTON_PADDING.horizontal / WIDEST_OUTLOOK_SPACE_PX);
const OUTLOOK_SPACES = "&#8202;".repeat(outlookSpaceCount);
const OUTLOOK_SPACE_WIDTH = (BUTTON_PADDING.horizontal / outlookSpaceCount) * PERCENT_OF_A_PX;
const OUTLOOK_RAISE = BUTTON_PADDING.vertical * POINTS_OF_A_PX;

const OUTLOOK_LABEL = {
  display: "inline-block",
  maxWidth: "100%",
  lineHeight: "120%",
  msoPaddingAlt: "0px",
  msoTextRaise: `${OUTLOOK_RAISE}px`,
};

const outlookOnly = (html: string) => (
  <span dangerouslySetInnerHTML={{ __html: `<!--[if mso]>${html}<![endif]-->` }} />
);

function Preview({ text }: { text: string }) {
  const shown = [...text].slice(0, PREVIEW_LENGTH);
  return (
    <div style={HIDDEN} data-skip-in-text="true">
      {shown.join("")}
      <div>{INVISIBLE.repeat(PREVIEW_LENGTH - shown.length)}</div>
    </div>
  );
}

export function Page({ preview, children }: WithChildren<{ preview: string }>) {
  const { className, style } = looks.body;
  const { backgroundColor } = style;
  return (
    <body className={className} style={{ backgroundColor, margin: 0, padding: 0 }}>
      <Preview text={preview} />
      <table {...TABLE}>
        <tbody>
          <tr>
            <td style={style}>{children}</td>
          </tr>
        </tbody>
      </table>
    </body>
  );
}

export function Column({ children }: WithChildren) {
  return (
    <table {...TABLE} style={looks.container.style}>
      <tbody>
        <tr>
          <td>{children}</td>
        </tr>
      </tbody>
    </table>
  );
}

export function Link({ href, look, children }: WithChildren<{ href: string; look: Look }>) {
  return (
    <a href={href} target="_blank" {...look}>
      {children}
    </a>
  );
}

export function Button({ href, children }: WithChildren<{ href: string }>) {
  return (
    <Link href={href} look={looks.button}>
      {outlookOnly(
        `<i style="mso-font-width:${OUTLOOK_SPACE_WIDTH}%;mso-text-raise:${2 * OUTLOOK_RAISE}" hidden>${OUTLOOK_SPACES}</i>`,
      )}
      <span style={OUTLOOK_LABEL}>{children}</span>
      {outlookOnly(
        `<i style="mso-font-width:${OUTLOOK_SPACE_WIDTH}%" hidden>${OUTLOOK_SPACES}&#8203;</i>`,
      )}
    </Link>
  );
}
