import { NoteEditorSkeleton } from '@/components/note-editor'
import { SaveButtonSkeleton } from '@/components/save-button'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Skeleton for a material's page (docs/architecture.md D4): the loading
 * state of `/materials/[slug]`, and of the same page on `/about/example`.
 *
 * Shaped block by block against `material-article.tsx` so the swap does not jump: the
 * hero's field (type and family line, name, CAS, formula, the three bench
 * facts, save button, and the molecule's `aspect-4/3` box beside them), the band
 * strip at its foot, the folded names-and-identifiers row, the "On this page"
 * list and the first section's rows.
 *
 * The field and the strip are the neutral fill: the family, and so the
 * colour, is not known until the material arrives.
 *
 * Every height here is a line-height off the type scale in globals.css —
 * text-sm is 1.25rem (h-5), text-xl 1.75rem (h-7), text-3xl 2.25rem (h-9),
 * text-4xl 2.5rem (h-10) — rather than an eyeballed value.
 */
export function MaterialSkeleton({
  reader = true,
}: {
  /**
   * The save button and the private note, which belong to the reader. The
   * example page on /about has neither.
   */
  reader?: boolean
}) {
  return (
    <div>
      {/* Hero: the field */}
      <div className="bg-muted">
        <div className="mx-auto w-full max-w-page px-gutter pt-8 pb-8 md:px-gutter-lg md:pt-10 md:pb-10">
          <div className="grid gap-8 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-12">
            <div className="flex min-w-0 flex-col justify-between gap-8">
              <div>
                {/* Type and families (text-sm / md:text-base) */}
                <Skeleton className="h-5 w-40 max-w-full md:h-7" />
                {/* Canonical name (text-5xl / lg:text-6xl / xl:text-7xl) */}
                <Skeleton className="mt-2 h-13 w-80 max-w-full lg:h-16 xl:h-23" />
              </div>
              <div>
                {/* CAS number (text-sm) */}
                <Skeleton className="h-5 w-40 max-w-full" />
                {/* Formula and weight (text-sm) */}
                <Skeleton className="mt-1 h-5 w-48 max-w-full" />
                {/* Bench facts (components/material/bench-facts.tsx): a rule,
                    then the limit (text-base) over the category picker (h-8),
                    the use level and the GHS codes. */}
                <div className="mt-5 space-y-2.5 border-t border-border pt-4">
                  <Skeleton className="h-7 w-64 max-w-full" />
                  <Skeleton className="h-8 w-72 max-w-full rounded-lg" />
                  <Skeleton className="h-7 w-44 max-w-full" />
                  <Skeleton className="h-7 w-56 max-w-full" />
                </div>
                {/* Save button (W5-B): the same skeleton the page's own
                    Suspense boundary falls back to. Then the compare link. */}
                <div className="mt-5 flex flex-wrap items-start gap-2">
                  {reader ? <SaveButtonSkeleton /> : null}
                  <Skeleton className="h-9 w-25 rounded-lg" />
                </div>
              </div>
            </div>
            {/* The molecule, at the box StructurePlate reserves, and the
                chemical-class toggles under it (label text-xs, chips h-8;
                components/material/class-highlights.tsx). */}
            <div className="w-full max-w-xl min-w-0 md:justify-self-end">
              <Skeleton className="aspect-4/3 w-full rounded-xl" />
              <Skeleton className="mt-4 h-4 w-32" />
              <div className="mt-2 flex flex-wrap gap-2">
                <Skeleton className="h-8 w-20 rounded-lg" />
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Scent bands: rows on a phone, a strip from md with one band open
          (SCENT BANDS in globals.css: at least this tall) */}
      <Skeleton className="h-60 w-full rounded-none" />

      <div className="mx-auto w-full max-w-page px-gutter pt-7 pb-section md:px-gutter-lg">
        {/* Names and identifiers: one folded summary row between rules */}
        <div className="mt-12 flex items-center gap-2 border-y border-border py-3">
          <Skeleton className="size-5 rounded-md" />
          <Skeleton className="h-5 w-full max-w-xl" />
        </div>

        {/* Sections — the "On this page" list (a row on a phone, a column
          from md, as in `OnThisPage`) beside the first section: its
          label (text-xs) and a heading plus a few rows. */}
        <div className="mt-14 md:grid md:grid-cols-[9rem_minmax(0,1fr)] md:gap-12">
          <div className="mb-10 flex gap-5 border-b border-border py-3 md:mb-0 md:flex-col md:gap-2 md:border-b-0 md:border-l md:py-0 md:pl-3">
            {Array.from({ length: 4 }, (_, item) => (
              <Skeleton key={item} className="h-5 w-16" />
            ))}
          </div>
          <div>
            <Skeleton className="h-4 w-20" />
            <div className="mt-6 border-b border-border pb-2">
              <Skeleton className="h-7 w-48" />
            </div>
            <div className="mt-5 space-y-4">
              {Array.from({ length: 4 }, (_, row) => (
                <div key={row} className="space-y-2">
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-5 w-4/5" />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Private note (W6-A) — the same skeleton the page's own Suspense
          boundary falls back to, so the region reserves this box whichever of
          the two is standing in. It is last on the page because it resolves to
          nothing for a signed-out reader, and a collapse with no content below
          it shifts nothing. */}
        {reader ? <NoteEditorSkeleton /> : null}
      </div>
    </div>
  )
}
