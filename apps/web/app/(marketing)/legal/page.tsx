import { redirect } from "next/navigation";

// S6-F05: /legal route group has child routes (terms, privacy) and a layout
// but no index page. Visiting /legal directly would render an empty <main>.
// Default to terms (forks customize: change to whatever their legal landing is).
export default function LegalIndex() {
  redirect("/legal/terms");
}
