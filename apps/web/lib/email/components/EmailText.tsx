import type { CSSProperties, ReactNode } from "react";
import { Text } from "@react-email/components";

import { COLOR_TEXT_MUTED, COLOR_TEXT_SECONDARY, FONT_SIZE_BASE } from "@/lib/email/styles";

export type EmailTextProps = {
  children: ReactNode;
  muted?: boolean;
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
