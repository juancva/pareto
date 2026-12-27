import { Loader2 } from "lucide-react";

export function SavingLabel() {
  return (
    <>
      <Loader2 className="mr-2 size-4 animate-spin" />
      Saving...
    </>
  );
}
