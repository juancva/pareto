const PATTERNS: Array<{ test: (err: unknown) => boolean; message: string }> = [
  {
    test: (err) =>
      hasErrorCode(err, "42501") ||
      containsMessage(err, "RLS") ||
      containsMessage(err, "row-level security"),
    message: "You don't have permission to perform this action.",
  },
  {
    test: (err) =>
      containsMessage(err, "Bucket not found") || containsMessage(err, "bucket not found"),
    message: "Storage is unavailable. Please try again later.",
  },
  {
    test: (err) =>
      containsMessage(err, "Payload too large") ||
      containsMessage(err, "payload too large") ||
      containsMessage(err, "Entity Too Large") ||
      isStatusCode(err, 413),
    message: "The file is too large. Please use a smaller file.",
  },
  {
    test: (err) =>
      err instanceof TypeError ||
      containsMessage(err, "Failed to fetch") ||
      containsMessage(err, "NetworkError") ||
      containsMessage(err, "network error"),
    message: "Network error. Check your connection and try again.",
  },
  {
    test: (err) => containsMessage(err, "timed out") || containsMessage(err, "Upload timed out"),
    message: "The upload timed out. Please try again.",
  },
];

function hasErrorCode(err: unknown, code: string): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: unknown }).code === code
  );
}

function containsMessage(err: unknown, substr: string): boolean {
  if (typeof err === "string") return err.includes(substr);
  if (err instanceof Error) return err.message.includes(substr);
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message).includes(substr);
  }
  return false;
}

function isStatusCode(err: unknown, code: number): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    (err as { status: unknown }).status === code
  );
}

export function toUploadUserMessage(error: unknown): string {
  for (const { test, message } of PATTERNS) {
    if (test(error)) return message;
  }
  return "Upload failed. Please try again.";
}
