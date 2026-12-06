/**
 * Miga de pão (breadcrumbs) do marketplace — navegação real com links
 * (não texto puro), `aria-label` e `aria-current` no item atual.
 * O JSON-LD correspondente é montado na PÁGINA (só com os itens
 * realmente desenhados aqui — regra de ouro do `JsonLd`).
 */

export type BreadcrumbItem = {
  label: string;
  href?: string; // ausente = item atual
};

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[0.6875rem] text-muted-foreground sm:text-xs">
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
            {index > 0 ? (
              <span aria-hidden="true" className="text-brand-muted">
                /
              </span>
            ) : null}
            {item.href ? (
              <a
                href={item.href}
                className="transition hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
              >
                {item.label}
              </a>
            ) : (
              <span aria-current="page" className="text-foreground">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
