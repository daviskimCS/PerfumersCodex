'use client'

import { useId, useState, useTransition, type SubmitEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  compareHref,
  MAX_COMPARED,
  MIN_COMPARED,
  readCompared,
} from '@/lib/compare/address'
import { cn } from '@/lib/utils'

import { focusHeading } from './focus'

export interface MaterialName {
  slug: string
  canonicalName: string
}

/**
 * Chooses what /compare compares: two fields to start a comparison, one to
 * add to it.
 *
 * A plain GET form, so it works before the page's scripts have arrived. After
 * that it goes to the same page under the one tidy address (`compareHref`),
 * and the old columns stay until the new ones are ready.
 *
 * Native selects, for their keyboard handling, their type-ahead and a
 * phone's own wheel. Nothing happens until the button is pressed: moving
 * through a closed select with the arrow keys changes it at every step.
 */
export function MaterialChooser({
  names,
  compared,
}: {
  /** The materials on offer. */
  names: MaterialName[]
  /** The slugs on the page now, at most three. */
  compared: string[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [repeated, setRepeated] = useState(false)
  const errorId = useId()
  const adding = compared.length >= MIN_COMPARED

  // Read from the form, not from state: a field changed before the page
  // hydrated is right there and nowhere else.
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const { slugs } = readCompared(
      new FormData(event.currentTarget).getAll('m').map(String)
    )
    const enough = slugs.length >= MIN_COMPARED
    setRepeated(!enough)
    if (!enough) return
    // The form is about to leave the page, and focus with it.
    if (!adding || slugs.length === MAX_COMPARED) focusHeading()
    startTransition(() => router.push(compareHref(slugs), { scroll: !adding }))
  }

  return (
    <form
      action="/compare"
      onSubmit={submit}
      onChange={() => setRepeated(false)}
      aria-busy={pending || undefined}
      className={
        adding
          ? 'flex flex-wrap items-end gap-2'
          : 'flex w-72 max-w-full flex-col gap-4 text-left'
      }
    >
      {adding ? (
        <>
          <input type="hidden" name="m" value={compared.join(',')} />
          <MaterialSelect label="Add a material" names={names} />
        </>
      ) : (
        <>
          <MaterialSelect
            label="First material"
            names={names}
            defaultValue={compared[0]}
          />
          <MaterialSelect
            label="Second material"
            names={names}
            invalid={repeated}
            errorId={errorId}
          />
          {repeated ? (
            <p
              id={errorId}
              role="alert"
              className="-mt-2 text-sm text-destructive"
            >
              Choose two different materials.
            </p>
          ) : null}
        </>
      )}
      <Button
        type="submit"
        size="lg"
        variant={adding ? 'outline' : 'default'}
        className={cn(!adding && 'self-start')}
      >
        {adding
          ? pending
            ? 'Adding…'
            : 'Add'
          : pending
            ? 'Comparing…'
            : 'Compare'}
      </Button>
    </form>
  )
}

function MaterialSelect({
  label,
  names,
  defaultValue = '',
  invalid = false,
  errorId,
}: {
  label: string
  names: MaterialName[]
  defaultValue?: string
  invalid?: boolean
  errorId?: string
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <select
          id={id}
          name="m"
          required
          autoComplete="off"
          defaultValue={defaultValue}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          // 16px on touch, as in components/ui/input.tsx. The open list is
          // painted in the options' own colours on some desktops.
          className="h-9 w-full min-w-0 cursor-pointer appearance-none truncate rounded-lg border border-input bg-transparent pr-8 pl-2.5 text-base transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring aria-invalid:border-destructive md:pointer-fine:text-sm dark:bg-input/30 [&>option]:bg-popover [&>option]:text-popover-foreground"
        >
          {/* Not disabled: when the chosen name leaves the list, because the
              page now shows it, the browser falls back to the first option
              that can be chosen. */}
          <option value="">Choose a material</option>
          {names.map(({ slug, canonicalName }) => (
            <option key={slug} value={slug}>
              {canonicalName}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
    </div>
  )
}
