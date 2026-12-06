import { PackageSearch } from "lucide-react";

/**
 * Estado vazio do marketplace — mensagem honesta do contexto (busca sem
 * resultado, categoria sem produto, filtros impossíveis) + link de
 * limpeza opcional. Nunca sugere loja/produto inexistente.
 */
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl bg-brand-background px-6 py-12 text-center">
      <PackageSearch aria-hidden="true" className="size-8 text-brand-muted" />
      <p className="mt-3 max-w-md text-sm font-medium text-foreground sm:text-base">
        {title}
      </p>
      {hint ? (
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {action ? (
        <a
          href={action.href}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-brand-primary px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          {action.label}
        </a>
      ) : null}
    </div>
  );
}
