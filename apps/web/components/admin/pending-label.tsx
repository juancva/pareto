import { Spinner } from "@/components/ui/spinner";

export function PendingLabel({ label }: { label: string }) {
  return (
    <>
      <Spinner className="mr-2" aria-hidden="true" />
      {label}
    </>
  );
}
