/**
 * Which odor words are forms of one word, so the bands on a material page
 * show them once (maker's decision, 2026-12-15).
 *
 * A line here holds the noun, its adjective, its plural, its "-like" form and
 * its spelling variants: "musk" and "musky", "oakmoss" and "oak moss"; and,
 * rarely, a second name for exactly the same thing ("floral", "flowery";
 * "cedar", "cedar wood": maker's decision 2026-12-21). It never holds two
 * different smells: "lemon peel" is not "lemon", "ambergris" is not "amber",
 * "burnt wood" is not "woody". Those stay apart because joining them would be
 * describing the smell, which is the maker's alone (AGENTS.md).
 *
 * THE MAKER OWNS THIS LIST. Nothing is matched by rule: a word in no line
 * stands by itself, so a new one is never joined by accident. Write words in
 * lower case. The first on each line is the one `lib/odor-colors.ts` colors;
 * which form a band prints depends on the material's sources
 * (`combineCitedOdors`). The odor map and `/materials?word=` read the list
 * too, so a line added here also brings materials together there.
 */
export const WORD_FORMS: readonly (readonly string[])[] = [
  // Citrus, flowers, fruit
  ['lemon', 'lemon-like'],
  ['floral', 'flowery'],
  ['rose', 'rosy', 'rose-like'],
  ['jasmine', 'jasmin', 'jasmin-like'],
  ['fruity', 'fruit-like'],
  ['peach', 'peach-like'],
  ['apple', 'apple-like'],
  ['black currant', 'blackcurrant'],
  ['melon', 'melon-like', 'melon like'],
  ['floral-green', 'green floral'],

  // Green, water, air
  ['grassy', 'grass'],
  ['herbal', 'herbaceous'],
  ['moss', 'mossy'],
  ['oakmoss', 'oak moss'],
  ['marine', 'marine-like'],
  ['aldehydic', 'aldehyde'],

  // Wood, amber, sweet things
  ['woody', 'wood'],
  ['cedar', 'cedar wood'],
  ['amber', 'ambery', 'amber like'],
  ['woody-ambery', 'amber woody', 'wood-amber'],
  ['vanilla', 'vanilla-like'],
  ['vanilla pod', 'vanilla pods', 'vanilla bean'],
  ['caramel', 'caramellic'],
  ['honey', 'honeyed', 'honey-like'],
  ['almond', 'almondy'],
  ['new mown hay', 'newly mowed hay'],
  ['sweet hay', 'sweet hay-like'],
  ['coumarin', 'coumarinic'],
  ['cinnamon', 'cinnamic'],

  // Spice, leather, smoke
  ['pepper', 'peppery'],
  ['clove', 'cloves', 'clove-like'],
  ['leather', 'leathery'],
  ['tobacco', 'tobacco-like', 'tabacco'],
  ['smoky', 'smoke', 'smoked'],

  // Musk, animal and powder
  ['musk', 'musky'],
  ['animal', 'animalic'],
  ['soapy', 'soap'],
]

/**
 * Words printed with their strength, and the plain word whose band they join:
 * how strongly a source smells it is not another smell. One of these names a
 * band only when no source prints the plain word, so a source that says
 * "green" is never shown as saying "intensely green". The quote keeps the
 * strength either way. A qualifier that changes the smell ("red rose", "cut
 * grass", "warm herbaceous") does not belong here.
 */
export const STRENGTH_FORMS: Readonly<Record<string, string>> = {
  'mild citrusy': 'citrus',
  'intensely green': 'green',
  'sl. green': 'green',
  'delicately aromatic': 'aromatic',
  'soft woody': 'woody',
  'soft mossy': 'moss',
  'slightly-vetiver': 'vetiver',
  'slightly musk': 'musk',
  'slightly animalic': 'animal',
  'slightly soapy': 'soapy',
  'mild sweet': 'sweet',
}

const FIRST_FORM = new Map<string, string>([
  ...WORD_FORMS.flatMap((forms) =>
    forms.map((form) => [form, forms[0]] as const)
  ),
  ...Object.entries(STRENGTH_FORMS),
])

/** Whether a folded term is a word with its strength, not the plain word. */
export function statesStrength(term: string): boolean {
  return Object.hasOwn(STRENGTH_FORMS, term)
}

/** The word a folded term is a form of; itself when it is in no line. */
export function wordOf(term: string): string {
  return FIRST_FORM.get(term) ?? term
}
