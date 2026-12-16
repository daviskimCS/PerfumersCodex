/**
 * Which odor words are forms of one word, so the bands on a material page
 * show them once (maker's decision, 2026-12-15).
 *
 * A line here holds the noun, its adjective, its plural, its "-like" form and
 * its spelling variants: "musk" and "musky", "oakmoss" and "oak moss". It
 * never holds two different smells, nor a word with a qualifier: "lemon peel"
 * is not "lemon", "ambergris" is not "amber", "slightly animalic" is not
 * "animalic". Those stay apart because joining them would be describing the
 * smell, which is the maker's alone (AGENTS.md).
 *
 * THE MAKER OWNS THIS LIST. Nothing is matched by rule: a word in no line
 * stands by itself, so a new one is never joined by accident. Write words in
 * lower case. The first on each line is the one `lib/odor-colors.ts` colors;
 * which form a band prints depends on the material's sources
 * (`combineCitedOdors`).
 */
export const WORD_FORMS: readonly (readonly string[])[] = [
  // Citrus, flowers, fruit
  ['lemon', 'lemon-like'],
  ['rose', 'rosy', 'rose-like'],
  ['jasmine', 'jasmin', 'jasmin-like'],
  ['fruity', 'fruit-like'],
  ['peach', 'peach-like'],
  ['melon', 'melon-like', 'melon like'],

  // Green, water, air
  ['grassy', 'grass'],
  ['herbal', 'herbaceous'],
  ['moss', 'mossy'],
  ['oakmoss', 'oak moss'],
  ['marine', 'marine-like'],
  ['aldehydic', 'aldehyde'],

  // Wood, amber, sweet things
  ['woody', 'wood'],
  ['amber', 'ambery', 'amber like'],
  ['vanilla', 'vanilla-like'],
  ['vanilla pod', 'vanilla pods'],
  ['caramel', 'caramellic'],
  ['honey', 'honeyed', 'honey-like'],
  ['almond', 'almondy'],
  ['new mown hay', 'newly mowed hay'],
  ['sweet hay', 'sweet hay-like'],
  ['coumarin', 'coumarinic'],

  // Spice, leather, smoke
  ['pepper', 'peppery'],
  ['clove', 'cloves', 'clove-like'],
  ['leather', 'leathery'],
  ['tobacco', 'tobacco-like'],
  ['smoky', 'smoke', 'smoked'],

  // Musk and animal
  ['musk', 'musky'],
  ['animal', 'animalic'],
]

const FIRST_FORM = new Map(
  WORD_FORMS.flatMap((forms) => forms.map((form) => [form, forms[0]] as const))
)

/** The word a folded term is a form of; itself when it is in no line. */
export function wordOf(term: string): string {
  return FIRST_FORM.get(term) ?? term
}
