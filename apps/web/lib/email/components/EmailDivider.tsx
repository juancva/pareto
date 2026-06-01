/**
 * EmailDivider: thin horizontal rule using the border color token.
 *
 * Standard: agent-os/standards/frontend/transactional-email-templates.md
 */
import type { CSSProperties } from "react";
import { Hr } from "@react-email/components";

import { COLOR_BORDER } from "@/lib/email/styles";

export type EmailDividerProps = {
  /** Optional style overrides. */
  style?: CSSProperties;
};

const defaultStyle: CSSProperties = {
  borderColor: COLOR_BORDER,
  margin: "24px 0",
};

export function EmailDivider({ style }: EmailDividerProps) {
  return <Hr style={{ ...defaultStyle, ...style }} />;
}
