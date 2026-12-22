import { Link, Text } from "npm:@react-email/components@1.0.10";
import React from "npm:react@19.3.1";

import { styles } from "../../_shared/email-styles.ts";

export function LinkFooter({
  actionUrl,
  supportEmail,
}: {
  actionUrl: string;
  supportEmail?: string;
}) {
  return (
    <Text style={styles.footer}>
      If the button does not work, copy and paste this URL into your browser:{" "}
      <Link href={actionUrl} style={styles.link}>
        {actionUrl}
      </Link>
      {supportEmail ? (
        <>
          {" "}
          Need help?{" "}
          <Link href={`mailto:${supportEmail}`} style={styles.linkMuted}>
            {supportEmail}
          </Link>
        </>
      ) : null}
    </Text>
  );
}
