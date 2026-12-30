const SAFARI_READS_THE_FILE_AFTER_THE_CLICK_MS = 60_000;

export function downloadFile(name: string, content: Blob): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), SAFARI_READS_THE_FILE_AFTER_THE_CLICK_MS);
}
