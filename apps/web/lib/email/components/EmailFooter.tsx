import type { CSSProperties, ReactNode } from "react";
import { Text } from "@react-email/components";

import { COLOR_TEXT_MUTED, FONT_SIZE_SMALL } from "@/lib/email/styles";

export type EmailFooterProps = {
  children?: ReactNode;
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
