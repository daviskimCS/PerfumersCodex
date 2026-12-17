import { HEADING_ID } from './focus'

/**
 * The top of /compare, the same whichever materials are chosen, so the page
 * and its loading state share it.
 */
export function CompareHeading() {
  return (
    <>
      <h1
        id={HEADING_ID}
        tabIndex={-1}
        className="rounded-sm text-3xl outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
      >
        Compare materials
      </h1>
      <p className="mt-3 max-w-measure text-muted-foreground">
        Two to four published materials side by side, each figure and word with
        its source: A4 is source 4 of the material in column A.
      </p>
    </>
  )
}
