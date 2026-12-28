import { NotFoundView } from "@/components/not-found-view";

export default function NotFound() {
  return (
    <main id="main-content">
      <NotFoundView backHref="/" backLabel="Back to home" />
    </main>
  );
}
