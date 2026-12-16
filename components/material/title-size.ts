/**
 * The type size of a material's name in the hero, as classes off the type
 * scale. A name never breaks inside a word, so the longest word decides what
 * fits the column beside the molecule, and a name long enough to wrap to
 * three lines steps down so it does not push the bands off the screen.
 *
 * Hyphens count as breaks because browsers break there: "gamma-Undecalactone"
 * has to fit "Undecalactone", not the whole of it.
 */
export function titleSizeClass(name: string): string {
  const longest = Math.max(
    ...name.split(/[\s-]+/).map((word) => word.length),
    0
  )
  if (longest <= 11 && name.length <= 18) {
    return 'text-5xl lg:text-6xl xl:text-7xl'
  }
  if (longest <= 12) return 'text-4xl sm:text-5xl lg:text-6xl'
  return 'text-4xl lg:text-5xl'
}
