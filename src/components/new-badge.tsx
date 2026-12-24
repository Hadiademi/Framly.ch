/** The red word "Neu" behind a title or a name. */
export function NewBadge({
  label,
  testId,
  className = "",
}: {
  label: string;
  testId?: string;
  className?: string;
}) {
  return (
    <span data-testid={testId} className={`text-[16px] font-medium text-accent ${className}`}>
      {label}
    </span>
  );
}
