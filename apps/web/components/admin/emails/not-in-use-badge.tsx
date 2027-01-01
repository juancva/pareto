import { TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function NotInUseBadge() {
  return (
    <Badge variant="destructive">
      <TriangleAlert data-icon="inline-start" aria-hidden />
      Not in use: has an error
    </Badge>
  );
}
