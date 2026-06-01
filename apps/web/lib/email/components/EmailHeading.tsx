/**
 * EmailHeading: section heading using COLOR_TEXT_PRIMARY and heading weight.
 *
 * Standard: agent-os/standards/frontend/transactional-email-templates.md
 */
import type { CSSProperties, ReactNode } from "react";
import { Heading } from "@react-email/components";

import { COLOR_TEXT_PRIMARY } from "@/lib/email/styles";

export type EmailHeadingProps = {
  children: ReactNode;
  /** Optional style overrides. */
  style?: CSSProperties;
};

const defaultStyle: CSSProperties = {
  fontSize: "24px",
  fontWeight: "bold",
  color: COLOR_TEXT_PRIMARY,
  margin: "0 0 16px",
};

export function EmailHeading({ children, style }: EmailHeadingProps) {
  return (
    <Heading as="h1" style={{ ...defaultStyle, ...style }}>
      {children}
    </Heading>
  );
}
