"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Loader2, ShoppingBag } from "lucide-react";
import { ProductImageFrame } from "@/components/product-image/product-image-frame";
import { FormAlert } from "@/components/shared/form-alert";
import {
  FormSection,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/store/fields";
import { ProductMediaManager } from "@/components/products/product-media-manager";
import { PageContentEditor } from "@/components/products/page-content-editor";
import { Button } from "@/components/ui/button";
import {
  createProductAction,
  updateProductAction,
} from "@/lib/catalog/actions";
import {
  IMAGE_PRESENTATION_MODES,
  normalizeImagePresentation,
  type ImagePresentation,
} from "@/lib/catalog/image-presentation";
import type { MediaItemInput } from "@/lib/catalog/media";
import type { PageBlockInput } from "@/lib/catalog/page-blocks";
import {
  emptyProductFormValues,
  type ProductFormState,
  type ProductFormValues,
} from "@/lib/catalog/types";
import { formatCurrency } from "@/lib/currency";
import type { Locale } from "@/lib/i18n/config";
import { createTranslator, type Translator } from "@/lib/i18n/translate";

const INITIAL_STATE: ProductFormState = {
  error: null,
  notice: null,
  fieldErrors: {},
  values: emptyProductFormValues(),
};

/** Chaves tipadas por modo (MessageKey é keyof — sem template dinâmico). */
function presentationLabel(t: Translator, mode: ImagePresentation): string {
  if (mode === "marketplace") return t("products.presentation.marketplace");
  if (mode === "promotional") return t("products.presentation.promotional");
  return t("products.presentation.auto");
}

function presentationDescription(
  t: Translator,
  mode: ImagePresentation,
): string {
  if (mode === "marketplace") {
    return t("products.presentation.marketplaceDescription");
  }
  if (mode === "promotional") {
    return t("products.presentation.promotionalDescription");
  }
  return t("products.presentation.autoDescription");
}

/**
 * Formulário de produto (criação e edição — o mesmo componente).
 * Validação no cliente E no servidor; o servidor é sempre a autoridade.
 * A imagem do produto é a PRIMEIRA imagem da galeria (espelho no servidor).
 */
export function ProductForm({
  locale,
  productId,
  storeId,
  currency,
  initialValues,
  initialMedia,
  initialBlocks,
  categories,
}: {
  locale: Locale;
  /** Presente = edição; ausente = criação. */
  productId?: string;
  storeId: string;
  /** Moeda DA LOJA — só formatar o preço no preview ao vivo. */
  currency: string;
  initialValues?: Partial<ProductFormValues>;
  initialMedia?: MediaItemInput[];
  initialBlocks?: PageBlockInput[];
  categories: { id: string; name: string }[];
}) {
  const t = createTranslator(locale);
  const action = productId
    ? updateProductAction.bind(null, productId)
    : createProductAction;
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);

  const [values, setValues] = useState<ProductFormValues>(() => ({
    ...emptyProductFormValues(),
    ...initialValues,
  }));

  // Imagem primária (galeria) para o preview ao vivo — o estado da
  // galeria continua no ProductMediaManager, que reporta a primária.
  const [primaryImage, setPrimaryImage] = useState<string | null>(
    initialMedia?.find((item) => item.type === "image")?.url ??
      initialValues?.image_url ??
      null,
  );

  const presentation = normalizeImagePresentation(values.image_presentation);
  const previewPrice = Number(values.price);
  const hasPreviewPrice =
    values.price.trim() !== "" &&
    Number.isFinite(previewPrice) &&
    previewPrice >= 0;

  function update<K extends keyof ProductFormValues>(
    key: K,
    value: ProductFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  return (
    <form action={formAction} className="space-y-8" noValidate>
      {state.error && <FormAlert tone="error">{state.error}</FormAlert>}
      {state.notice && <FormAlert tone="success">{state.notice}</FormAlert>}

      <FormSection title={t("products.sectionDetails")}>
        <TextField
          className="sm:col-span-2"
          label={t("products.name")}
          name="name"
          value={values.name}
          onChange={(event) => update("name", event.target.value)}
          placeholder={t("products.namePlaceholder")}
          error={state.fieldErrors.name}
          required
        />

        <TextAreaField
          className="sm:col-span-2"
          label={t("products.description")}
          name="description"
          value={values.description}
          onChange={(event) => update("description", event.target.value)}
          placeholder={t("products.descriptionPlaceholder")}
          maxLength={1000}
          error={state.fieldErrors.description}
        />
      </FormSection>

      <FormSection title={t("products.sectionPricing")}>
        <TextField
          label={t("products.price")}
          name="price"
          value={values.price}
          onChange={(event) => update("price", event.target.value)}
          placeholder="1000.00"
          inputMode="decimal"
          error={state.fieldErrors.price}
          required
        />

        <TextField
          label={t("products.promoPrice")}
          name="promo_price"
          value={values.promo_price}
          onChange={(event) => update("promo_price", event.target.value)}
          placeholder="800.00"
          hint={t("products.promoPriceHint")}
          inputMode="decimal"
          error={state.fieldErrors.promo_price}
        />
      </FormSection>

      <FormSection title={t("products.sectionOrganization")}>
        <SelectField
          label={t("products.category")}
          name="category_id"
          value={values.category_id}
          onChange={(event) => update("category_id", event.target.value)}
          options={categories.map((category) => ({
            value: category.id,
            label: category.name,
          }))}
          placeholder={t("products.noCategory")}
          error={state.fieldErrors.category_id}
        />

        <div className="space-y-3">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              name="is_available"
              checked={values.is_available === "true"}
              onChange={(event) =>
                update("is_available", event.target.checked ? "true" : "")
              }
              className="size-4 rounded border-input accent-primary"
            />
            <span className="text-sm font-medium">{t("products.available")}</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              name="is_featured"
              checked={values.is_featured === "true"}
              onChange={(event) =>
                update("is_featured", event.target.checked ? "true" : "")
              }
              className="size-4 rounded border-input accent-primary"
            />
            <span className="text-sm font-medium">{t("products.featured")}</span>
          </label>
          <p className="text-xs text-muted-foreground">
            {t("products.featuredHint")}
          </p>
        </div>
      </FormSection>

      <FormSection title={t("products.sectionGallery")}>
        <ProductMediaManager
          locale={locale}
          storeId={storeId}
          initialItems={initialMedia ?? []}
          onPrimaryImageChange={setPrimaryImage}
        />
      </FormSection>

      {/* Apresentação: 3 modos de alto nível + preview com o MESMO
          componente real do card — nenhum controle técnico x/y/scale. */}
      <FormSection
        title={t("products.sectionPresentation")}
        description={t("products.presentation.intro")}
      >
        <div
          className="space-y-2 sm:col-span-2"
          role="radiogroup"
          aria-label={t("products.sectionPresentation")}
        >
          {IMAGE_PRESENTATION_MODES.map((mode) => (
            <label
              key={mode}
              className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition ${
                presentation === mode
                  ? "border-brand-primary bg-brand-background"
                  : "border-border hover:border-brand-primary/40"
              }`}
            >
              <input
                type="radio"
                name="image_presentation"
                value={mode}
                checked={presentation === mode}
                onChange={() => update("image_presentation", mode)}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">
                  {presentationLabel(t, mode)}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {presentationDescription(t, mode)}
                </span>
              </span>
            </label>
          ))}
        </div>

        <div className="space-y-2 border-t border-border/60 pt-4 sm:col-span-2">
          <p className="text-xs font-medium text-muted-foreground">
            {t("products.presentation.preview")}
          </p>
          <div className="w-44">
            <div className="overflow-hidden rounded-xl bg-card shadow-[0_1px_2px_rgba(15,23,42,0.05)] ring-1 ring-black/[0.06]">
              <ProductImageFrame
                src={primaryImage}
                alt={`${t("storefront.productImageAlt")}: ${values.name}`}
                mode={presentation}
                fallback={
                  <span
                    role="img"
                    aria-label={t("storefront.noImageAlt")}
                    className="flex h-full w-full items-center justify-center"
                  >
                    <ShoppingBag
                      aria-hidden="true"
                      className="size-7 text-brand-muted"
                    />
                  </span>
                }
              />
              <div className="flex flex-col gap-1 px-2 pb-2.5 pt-2">
                <p className="line-clamp-2 text-[0.8125rem] font-medium leading-snug">
                  {values.name || t("products.namePlaceholder")}
                </p>
                <p className="text-sm font-bold">
                  {hasPreviewPrice
                    ? formatCurrency(previewPrice, currency, locale)
                    : "—"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </FormSection>

      <FormSection title={t("products.sectionPageContent")}>
        <PageContentEditor
          locale={locale}
          storeId={storeId}
          initialBlocks={initialBlocks}
          galleryItems={initialMedia}
        />
      </FormSection>

      <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-6">
        <Button type="button" variant="outline" asChild>
          <Link href="/app/products">{t("common.cancel")}</Link>
        </Button>
        <Button type="submit" size="lg" disabled={pending}>
          {pending && (
            <Loader2 aria-hidden="true" data-icon="inline-start" className="animate-spin" />
          )}
          {productId ? t("products.save") : t("products.create")}
        </Button>
      </div>
    </form>
  );
}
