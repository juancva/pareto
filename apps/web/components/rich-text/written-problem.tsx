interface WrittenProblemProps {
  id: string;
  children: string;
}

export function WrittenProblem({ id, children }: WrittenProblemProps) {
  return (
    <p
      id={id}
      aria-live="polite"
      className="text-destructive text-sm wrap-anywhere empty:hidden [body:has([data-variable-menu])_&]:hidden"
    >
      {children}
    </p>
  );
}
