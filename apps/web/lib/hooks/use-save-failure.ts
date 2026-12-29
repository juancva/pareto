"use client";

import { useState } from "react";
import { errorText } from "@repo/db/errors";
import { isConflict } from "@repo/hooks";

export function useSaveFailure(error: Error | null) {
  const [answeredConflict, setAnsweredConflict] = useState<Error | null>(null);
  const lostToNewerVersion = error !== null && isConflict(error);

  return {
    message: error && !lostToNewerVersion ? errorText(error) : null,
    conflict: {
      open: lostToNewerVersion && error !== answeredConflict,
      onOpenChange: (open: boolean) => setAnsweredConflict(open ? null : error),
    },
  };
}
