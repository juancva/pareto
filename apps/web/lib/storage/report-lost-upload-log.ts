import { reportHiddenFailure } from "@/lib/errors/report-failure";

export function reportLostUploadLog(error: unknown): void {
  reportHiddenFailure("avatar.upload-log", error);
}
