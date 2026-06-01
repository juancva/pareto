/**
 * EmailButton: primary CTA button for transactional emails.
 *
 * Standard: agent-os/standards/frontend/transactional-email-templates.md
 * Rule: one <EmailButton> per email. Secondary links go in <EmailText> or <EmailFooter>.
 */
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@react-email/components";

import {
  BORDER_RADIUS_BUTTON,
  COLOR_BUTTON_BG,
  COLOR_BUTTON_TEXT,
  FONT_SIZE_BASE,
} from "@/lib/email/styles";

export type EmailButtonProps = {
  /** Destination URL. Required. */
  href: string;
  children: ReactNode;
  /** Optional style overrides. Applied on top of token defaults. */
  style?: CSSProperties;
};

const defaultStyle: CSSProperties = {
  backgroundColor: COLOR_BUTTON_BG,
  borderRadius: BORDER_RADIUS_BUTTON,
  color: COLOR_BUTTON_TEXT,
  display: "block",
  fontSize: FONT_SIZE_BASE,
  fontWeight: "bold",
  padding: "12px 24px",
  textAlign: "center",
  textDecoration: "none",
  boxSizing: "border-box",
};

export function EmailButton({ href, children, style }: EmailButtonProps) {
  return (
    <Button href={href} style={{ ...defaultStyle, ...style }}>
      {children}
    </Button>
  );
}
