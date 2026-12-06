import { ArrowRight } from "lucide-react";
import type { Translator } from "@/lib/i18n/translate";

/** Cabeçalho de seção: título + "Ver todos" opcional (link real). */
export function SectionHeader({
  title,
  href,
  t,
}: {
  title: string;
  href?: string;
  t: Translator;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold tracking-tight sm:text-base">
        {title}
      </h2>
      {href ? (
        <a
          href={href}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-brand-primary transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        >
          {t("marketplace.seeAll")}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </a>
      ) : null}
    </div>
  );
}
