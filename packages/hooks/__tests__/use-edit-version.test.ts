import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useEditVersion } from "../src/use-edit-version";

describe("useEditVersion", () => {
  const start = () =>
    renderHook(({ latest, isDirty }) => useEditVersion(latest, isDirty), {
      initialProps: { latest: "v1", isDirty: false },
    });

  it("follows the latest version until the edit starts, and again after it ends", () => {
    const { result, rerender } = start();
    rerender({ latest: "v2", isDirty: false });
    expect(result.current.version).toBe("v2");
    rerender({ latest: "v2", isDirty: true });
    rerender({ latest: "v3", isDirty: true });
    expect(result.current.version).toBe("v2");
    rerender({ latest: "v3", isDirty: false });
    expect(result.current.version).toBe("v3");
  });

  it("continues from its own save when the person kept typing", () => {
    const { result, rerender } = start();
    rerender({ latest: "v1", isDirty: true });
    act(() => result.current.continueFrom("v2"));
    rerender({ latest: "v3", isDirty: true });
    expect(result.current.version).toBe("v2");
  });
});
