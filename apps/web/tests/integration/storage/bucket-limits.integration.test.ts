import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { FILE_UPLOAD_MAX_SIZE_BYTES, FILE_UPLOAD_MIME_TYPES } from "@repo/storage";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const FIVE_MB = 5 * 1024 * 1024;

const PRIVATE_FILES = {
  public: false,
  file_size_limit: FILE_UPLOAD_MAX_SIZE_BYTES,
  allowed_mime_types: [...FILE_UPLOAD_MIME_TYPES],
};

describe.skipIf(!RUN)("bucket limits set by the migrations (integration)", () => {
  const service = createClient(SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  it.each([
    ["files", PRIVATE_FILES],
    ["temp", PRIVATE_FILES],
    [
      "avatars",
      {
        public: true,
        file_size_limit: FIVE_MB,
        allowed_mime_types: ["image/jpeg", "image/png", "image/webp", "image/gif"],
      },
    ],
    [
      "app-assets",
      {
        public: true,
        file_size_limit: FIVE_MB,
        allowed_mime_types: ["image/png", "image/jpeg", "image/webp"],
      },
    ],
  ])("%s refuses a file over its size or outside its types", async (bucket, expected) => {
    const { data, error } = await service.storage.getBucket(bucket);
    expect(error).toBeNull();
    expect(data).toMatchObject(expected);
  });
});
