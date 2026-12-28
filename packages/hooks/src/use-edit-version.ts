"use client";

import { useState } from "react";

export function useEditVersion(latest: string, isDirty: boolean) {
  const [version, setVersion] = useState(latest);
  if (!isDirty && version !== latest) setVersion(latest);
  return { version, continueFrom: setVersion };
}
