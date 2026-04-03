"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FileUpload } from "@/components/file-upload";
import { confirmFileUpload } from "@/lib/storage/file-actions";
import { Badge } from "@/components/ui/badge";

interface UploadedFile {
  fileId: string;
  path: string;
  confirmed: boolean;
}

/** Test tab for exercising the FileUpload component in a real authenticated context. */
export function FilesTab() {
  const [uploads, setUploads] = useState<UploadedFile[]>([]);
  const [confirmStatus, setConfirmStatus] = useState<string | null>(null);

  const handleUploadComplete = (result: { fileId: string; path: string }) => {
    setUploads((prev) => [...prev, { ...result, confirmed: false }]);
  };

  const handleConfirm = async (fileId: string) => {
    setConfirmStatus(`Confirming ${fileId.slice(0, 8)}…`);
    const result = await confirmFileUpload(fileId, "documents", crypto.randomUUID());
    if (result.error) {
      setConfirmStatus(`Error: ${result.error.message}`);
    } else {
      setConfirmStatus("Confirmed!");
      setUploads((prev) => prev.map((u) => (u.fileId === fileId ? { ...u, confirmed: true } : u)));
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>File upload</CardTitle>
          <CardDescription>
            Test the file upload component. Files are uploaded to the &quot;files&quot; bucket via
            signed URLs.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FileUpload entityType="documents" onUploadComplete={handleUploadComplete} />
        </CardContent>
      </Card>

      {uploads.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Uploaded files</CardTitle>
            <CardDescription>
              Files uploaded this session. Click &quot;Confirm&quot; to test the confirmation flow.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {uploads.map((file) => (
                <li
                  key={file.fileId}
                  className="bg-muted flex items-center justify-between rounded-md p-3 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate font-mono text-xs">{file.fileId}</p>
                    <p className="text-muted-foreground truncate text-xs">{file.path}</p>
                  </div>
                  {file.confirmed ? (
                    <Badge variant="default" className="ml-3 shrink-0">
                      Confirmed
                    </Badge>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleConfirm(file.fileId)}
                      className="text-primary ml-3 shrink-0 text-xs underline"
                    >
                      Confirm
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {confirmStatus && <p className="text-muted-foreground mt-3 text-xs">{confirmStatus}</p>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
