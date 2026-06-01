/**
 * EmailText: body paragraph with token-based color and base font size.
 *
 * Standard: agent-os/standards/frontend/transactional-email-templates.md
 */
import type { CSSProperties, ReactNode } from "react";
import { Text } from "@react-email/components";

import {
  COLOR_TEXT_MUTED,
  COLOR_TEXT_SECONDARY,
  FONT_SIZE_BASE,
} from "@/lib/email/styles";

export type EmailTextProps = {
  children: ReactNode;
  /**
   * When true, uses COLOR_TEXT_MUTED instead of COLOR_TEXT_SECONDARY.
   * Intended for de-emphasized copy, not for footer content (use EmailFooter).
   */
  muted?: boolean;
  /** Optional style overrides. */
  style?: CSSProperties;
};

export function EmailText({ children, muted = false, style }: EmailTextProps) {
  const baseStyle: CSSProperties = {
    fontSize: FONT_SIZE_BASE,
    lineHeight: "1.625",
    color: muted ? COLOR_TEXT_MUTED : COLOR_TEXT_SECONDARY,
    margin: "0 0 16px",
  };

  return <Text style={{ ...baseStyle, ...style }}>{children}</Text>;
}
