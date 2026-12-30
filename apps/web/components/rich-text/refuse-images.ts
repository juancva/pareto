import { Extension } from "@tiptap/react";
import { Plugin } from "@tiptap/pm/state";

import { toast } from "@/components/ui/sonner";

function refuseImages(data: DataTransfer | null): boolean {
  if (!data) return false;
  const html = data.getData("text/html");
  const isImageFile = !html && [...data.files].some(({ type }) => type.startsWith("image/"));
  if (isImageFile || /<img\b/i.test(html)) {
    toast.error("Images are not allowed in emails.", { id: "email-image" });
  }
  return isImageFile;
}

export const RefuseImages = Extension.create({
  name: "refuseImages",
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        handlePaste: (_view, { clipboardData }) => refuseImages(clipboardData),
        handleDrop: (_view, { dataTransfer }) => refuseImages(dataTransfer),
      },
    }),
  ],
});
