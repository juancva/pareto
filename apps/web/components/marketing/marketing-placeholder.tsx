/**
 * Placeholder content for marketing routes shipped with the template (features,
 * pricing, docs, changelog, support). Forks replace each page's body with real
 * content; this component exists so all five placeholders share one layout.
 */
export function MarketingPlaceholder({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="container py-20">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="text-muted-foreground mt-4 max-w-2xl">{description}</p>
    </div>
  );
}
