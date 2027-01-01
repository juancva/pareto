import { brand } from "../brand.ts";

type Answer = () => Response | Promise<Response>;

export const UNUSABLE_TEXTS: Record<string, Answer> = {
  "a read that never answers": () => new Promise<Response>(() => {}),
  "a read that fails": () => Response.json({ message: "down" }, { status: 400 }),
  "a text that is not valid": () =>
    Response.json([
      { subject: "{{old_name}}", body: { type: "doc" }, button_label: null, button_url: null },
    ]),
};

export const ONLY_IN_THE_EDIT = "Only the edited text says this.";

export async function whileTheFirstRenderFails<T>(run: () => Promise<T>): Promise<T> {
  const { postalAddress } = brand;
  let renders = 0;
  Object.defineProperty(brand, "postalAddress", {
    configurable: true,
    get: () => {
      renders += 1;
      if (renders === 1) throw new Error("the render failed");
      return postalAddress;
    },
  });
  try {
    return await run();
  } finally {
    Object.defineProperty(brand, "postalAddress", { value: postalAddress, writable: true });
  }
}
