/**
 * EmailFooter: muted small-font text for footer rows inside custom layout compositions.
 *
 * Note: EmailLayout already renders a standard brand footer. Use EmailFooter only
 * when composing layouts that need extra footer copy beyond what EmailLayout provides.
 *
 * Standard: agent-os/standards/frontend/transactional-email-templates.md
 */
import type { CSSProperties, ReactNode } from "react";
import { Text } from "@react-email/components";

import { COLOR_TEXT_MUTED, FONT_SIZE_SMALL } from "@/lib/email/styles";

export type EmailFooterProps = {
  children?: ReactNode;
  /** Optional style overrides. */
  style?: CSSProperties;
};

const defaultStyle: CSSProperties = {
  fontSize: FONT_SIZE_SMALL,
  lineHeight: "20px",
  color: COLOR_TEXT_MUTED,
  margin: "0",
};

export function EmailFooter({ children, style }: EmailFooterProps) {
  return <Text style={{ ...defaultStyle, ...style }}>{children}</Text>;
}
