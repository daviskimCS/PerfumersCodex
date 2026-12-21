import { foldOdorTerm } from '@/lib/cited-odors'
import { wordOf } from '@/lib/odor-words'

/**
 * The colours of a material page: one per olfactive family, for the field
 * behind the name and the molecule, and one per word a source uses, for the
 * bands and the marked quotes.
 *
 * A COLOUR HERE IS DECORATION, NEVER A CLAIM. No source says a smell has a
 * colour, so nothing on the page may depend on one: every band prints its
 * word and its citation numbers, and the page says what a band's width
 * means, never what its colour does. Words with no object to borrow a colour
 * from ("clean", "dry", "warm") are grey on purpose. Two words in one group
 * below share a hue because they look alike, which is not a statement that
 * they mean the same smell. Forms of one word (`lib/odor-words.ts`) share a
 * band, so they share one colour, listed under the first form.
 *
 * ON A MATERIAL'S PAGE a word far in hue from the field loses part of its
 * chroma (`beside`), so one brick-red band does not shout across a lemon
 * page. It is the same word in the same hue, only quieter; everywhere else,
 * and on a page whose family has no colour, a word has its one colour.
 *
 * DARK MODE keeps these colours, a little dimmer (`DARK_FIELD`, `DARK_TERM`),
 * and never darkens them to match the page: a dark yellow is olive, and a
 * lemon page turned mustard (maker's decision 2026-12-20). So a field or a
 * band is a light piece on a dark page, with the same ink it has in light
 * mode. Do not bring back a darkened field as the default: the test refuses
 * a yellow that loses its lightness. A reader may choose a dimmer field for
 * themself (`familyField`'s `day` and `night` levels).
 *
 * THE MAKER OWNS THESE TABLES. To change a colour, edit its line. A colour is
 * OKLCH: lightness 0 to 1, chroma (0 is grey), hue in degrees. Contrast looks
 * after itself: `swatch` nudges the lightness until the text on it passes.
 * A word that is in no group gets a neutral grey, so new data never breaks a
 * page; add it to a group when it deserves better.
 *
 * Pure and database-free, so Vitest checks every colour's contrast.
 */

type Oklch = readonly [lightness: number, chroma: number, hue: number]

/** A fill and the one text colour used on it. Hex, both. */
export interface Swatch {
  fill: string
  ink: string
}

export interface ThemedSwatch {
  light: Swatch
  dark: Swatch
}

/** A family's field: the swatch, plus the molecule's line colour on it. */
export interface FieldSwatch extends Swatch {
  line: string
}

// The page's own --foreground in each theme (app/globals.css).
const INK = '#1a1713'
const PAPER = '#efedeb'

/** WCAG AA for text. Aimed a little over, so rounding cannot undercut it. */
const TEXT_CONTRAST = 4.6
/** SC 1.4.11, for the molecule's bonds. */
const LINE_CONTRAST = 3.1

const FAMILY_COLORS: Record<string, Oklch> = {
  aldehydic: [0.87, 0.035, 265],
  amber: [0.77, 0.14, 72],
  animalic: [0.47, 0.07, 15],
  balsamic: [0.57, 0.1, 42],
  citrus: [0.88, 0.17, 100],
  floral: [0.81, 0.1, 2],
  fruity: [0.76, 0.13, 25],
  green: [0.76, 0.14, 138],
  'leather-tobacco': [0.45, 0.06, 50],
  musk: [0.83, 0.05, 325],
  sandalwood: [0.82, 0.065, 68],
  spicy: [0.65, 0.16, 35],
  tea: [0.72, 0.085, 112],
  watery: [0.79, 0.095, 222],
  woody: [0.66, 0.09, 52],
}

/** A family with no colour yet, or a material with no family. */
const NEUTRAL: Oklch = [0.84, 0.02, 70]

/**
 * Words by colour. Neighbours in a group step slightly in lightness, so two
 * bands side by side ("cherry", "berry") stay two bands.
 */
const TERM_GROUPS: readonly (readonly [Oklch, readonly string[]])[] = [
  // Citrus
  [
    [0.88, 0.17, 96],
    ['fresh citrus', 'citrus', 'citrus peel'],
  ],
  [
    [0.92, 0.16, 104],
    ['lemon peel', 'lemon'],
  ],
  [[0.85, 0.17, 122], ['lime']],
  [[0.8, 0.12, 132], ['verbena']],
  [
    [0.82, 0.16, 82],
    [
      'zesty citrus',
      'bergamot',
      'zesty-bergamot/mandarin',
      'kiwi',
      'orange',
      'orange peel',
      'pineapple',
    ],
  ],
  [
    [0.79, 0.15, 68],
    ['agrumic', 'mandarin'],
  ],

  // Floral
  [
    [0.81, 0.1, 2],
    [
      'floral',
      'clean floral',
      'fresh floral',
      'narcotic-floral',
      'erogenic-floral',
      'erogenic',
      'floral-orange',
      'waxy-floral',
    ],
  ],
  [
    [0.72, 0.14, 8],
    ['rose', 'red rose', 'rose petals', 'geranium'],
  ],
  [
    [0.96, 0, 100],
    ['jasmine', 'tuberose'],
  ],
  [
    [0.9, 0.1, 130],
    ['muguet', 'floral-green', 'green floral'],
  ],
  [[0.76, 0.1, 345], ['cyclamen']],
  [
    [0.72, 0.1, 305],
    ['violet', 'lavender', 'lilac', 'orris', 'heliotrope flower', 'linalool'],
  ],

  // Fruit
  [
    [0.7, 0.13, 25],
    ['fruity', 'tropical'],
  ],
  [
    [0.83, 0.125, 60],
    ['peach', 'apricot'],
  ],
  [[0.84, 0.1, 52], ['melon']],
  [
    [0.6, 0.17, 18],
    [
      'berry',
      'raspberry',
      'red fruit',
      'strawberry',
      'cherry',
      'raspberry jam',
      'strawberry jam',
      'jam',
    ],
  ],
  [
    [0.49, 0.11, 330],
    ['grape', 'plum', 'black currant', 'dried fruit', 'blackberry', 'cassis'],
  ],
  [
    [0.83, 0.14, 118],
    ['apple', 'pear'],
  ],
  [[0.9, 0.12, 98], ['banana']],

  // Green
  [
    [0.76, 0.14, 138],
    ['green', 'grassy-green'],
  ],
  [
    [0.68, 0.14, 135],
    ['grassy', 'green grass', 'cut grass', 'vegetable'],
  ],
  [
    [0.6, 0.12, 145],
    ['leafy', 'foliage', 'ivy', 'fig leaf', 'galbanum'],
  ],
  [[0.82, 0.105, 146], ['cucumber']],
  [
    [0.66, 0.08, 130],
    ['herbal', 'weedy', 'warm herbaceous', 'arnica', 'bay', 'aromatic'],
  ],
  [
    [0.68, 0.09, 155],
    ['terpenic', 'pine'],
  ],
  [
    [0.5, 0.07, 130],
    ['moss', 'oakmoss'],
  ],
  [
    [0.71, 0.105, 112],
    ['tea', 'green tea', 'slightly-vetiver'],
  ],

  // Water and air
  [[0.62, 0.11, 232], ['marine']],
  [[0.79, 0.095, 215], ['watery']],
  [
    [0.88, 0.045, 245],
    ['ozone', 'fresh air'],
  ],
  [[0.87, 0.035, 265], ['aldehydic']],

  // Wood and earth
  [
    [0.66, 0.09, 52],
    ['woody', 'powdery-woody', 'dry woods'],
  ],
  [
    [0.6, 0.11, 42],
    ['cedar', 'cedar wood', 'guaiacwood'],
  ],
  [
    [0.82, 0.065, 68],
    ['sandalwood', 'creamy sandalwood', 'amyris'],
  ],
  [[0.76, 0.08, 78], ['sawdust']],
  [
    [0.47, 0.06, 48],
    ['old wood', 'agarwood', 'cortex'],
  ],
  [[0.4, 0.045, 55], ['earthy']],

  // Amber, resin and balsam
  [
    [0.77, 0.14, 72],
    [
      'amber',
      'woody-ambery',
      'amber woody',
      'wood-amber',
      'powdery amber',
      'ambery/vanillic',
    ],
  ],
  [[0.8, 0.03, 85], ['ambergris']],
  [
    [0.58, 0.11, 62],
    ['resinous', 'labdanum', 'oriental'],
  ],
  [
    [0.57, 0.1, 42],
    ['balsamic', 'balsamic-vanilla'],
  ],

  // Sweet things
  [
    [0.91, 0.07, 92],
    ['vanilla', 'vanilla pod', 'creamy', 'lactonic'],
  ],
  [
    [0.66, 0.12, 62],
    ['caramel', 'toffee', 'maple syrup-like', 'gourmand'],
  ],
  [[0.82, 0.15, 80], ['honey']],
  [
    [0.42, 0.06, 40],
    ['chocolate', 'rum'],
  ],
  [
    [0.89, 0.06, 350],
    ['cotton candy', 'sugar'],
  ],
  [
    [0.79, 0.07, 72],
    ['almond', 'nutty', 'tonka'],
  ],
  [[0.94, 0.015, 90], ['coconut']],
  [
    [0.83, 0.1, 94],
    ['hay', 'new mown hay', 'sweet hay', 'coumarin'],
  ],

  // Spice
  [
    [0.72, 0.11, 45],
    ['spicy', 'cinnamon', 'cinnamyl'],
  ],
  [[0.7, 0.14, 14], ['pepper']],
  [
    [0.52, 0.11, 35],
    ['clove', 'allspice'],
  ],

  // Smoke, leather and tobacco
  [[0.45, 0.06, 50], ['leather']],
  [
    [0.54, 0.08, 62],
    ['tobacco', 'damp cigar tobacco', 'dry leafy'],
  ],
  [[0.585, 0.2, 35], ['black tea']],
  [
    [0.34, 0.012, 60],
    ['smoky', 'burnt', 'burnt wood', 'tar-like'],
  ],

  // Musk, animal and powder
  [
    [0.83, 0.05, 325],
    ['musk', 'ambrette', 'ambrette seed', 'ambrette seeds oil'],
  ],
  [
    [0.39, 0.065, 51],
    ['animal', 'fecal', 'castoreum'],
  ],
  [
    [0.89, 0.035, 10],
    ['powdery', 'soapy'],
  ],

  // No colour of their own: greys, spread from light to dark
  [
    [0.95, 0.012, 70],
    ['fresh', 'smooth', 'sharp', 'refreshing'],
  ],
  [
    [0.9, 0.012, 70],
    ['clean', 'soft', 'cologne', 'natural'],
  ],
  [
    [0.86, 0.012, 70],
    ['sweet', 'old paper', 'seedy'],
  ],
  [
    [0.82, 0.012, 70],
    ['dry', 'dusty', 'waxy', 'astringent'],
  ],
  [
    [0.76, 0.012, 70],
    ['warm', 'ketonic', 'fatty', 'oily', 'greasy'],
  ],
  [
    [0.68, 0.012, 70],
    ['velvety', 'rich', 'metallic', 'pungent'],
  ],
  [
    [0.5, 0.012, 70],
    ['phenolic', 'moth ball', 'naphthelene', 'unpleasant'],
  ],
]

/**
 * What a colour keeps of its lightness and its chroma on a dark page. Small
 * on purpose: yellow turns to mustard from about a tenth less lightness.
 */
const DARK_FIELD = { lightness: 0.95, chroma: 0.97 }
const DARK_TERM = { lightness: 0.9, chroma: 0.95 }

/**
 * A word beside a field: further than `NEAR` degrees of hue from it, the word
 * gives up chroma, down to half at the far side of the wheel, and gains a
 * little lightness so it stays a colour and not a mud. Greys have no hue to
 * measure and stay as they are.
 */
const NEAR = 45
const FADE_OVER = 150
const GREY_BELOW = 0.04

function beside([lightness, chroma, hue]: Oklch, fieldHue: number): Oklch {
  if (chroma <= GREY_BELOW) return [lightness, chroma, hue]
  const apart = Math.abs(hue - fieldHue) % 360
  const distance = Math.min(apart, 360 - apart)
  if (distance <= NEAR) return [lightness, chroma, hue]
  const kept = Math.max(0.5, 1 - (distance - NEAR) / FADE_OVER)
  return [Math.min(0.95, lightness + (1 - kept) * 0.08), chroma * kept, hue]
}

/** How far each word in a group steps from the group's own lightness. */
const STEPS = [0, 0.04, -0.04, 0.07, -0.07, 0.02, -0.02, 0.055]

function termColors(): Map<string, Oklch> {
  const colors = new Map<string, Oklch>()
  for (const [[lightness, chroma, hue], terms] of TERM_GROUPS) {
    terms.forEach((term, index) => {
      colors.set(term, [
        Math.min(0.96, lightness + STEPS[index % STEPS.length]),
        chroma,
        hue,
      ])
    })
  }
  return colors
}

const TERM_COLORS = termColors()

/** Every word with a colour of its own, for tests and for the maker. */
export const COLORED_TERMS: readonly string[] = TERM_GROUPS.flatMap(
  ([, terms]) => terms
)
export const COLORED_FAMILIES: readonly string[] = Object.keys(FAMILY_COLORS)

function toLinearRgb([lightness, chroma, hue]: Oklch): number[] {
  const a = chroma * Math.cos((hue * Math.PI) / 180)
  const b = chroma * Math.sin((hue * Math.PI) / 180)
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

/** OKLCH to hex, giving up chroma where sRGB cannot show the colour. */
function toHex([lightness, chroma, hue]: Oklch): string {
  let c = chroma
  let rgb = toLinearRgb([lightness, c, hue])
  while (c > 0 && rgb.some((v) => v < -0.0001 || v > 1.0001)) {
    c = Math.max(0, c - 0.002)
    rgb = toLinearRgb([lightness, c, hue])
  }
  return `#${rgb
    .map((value) => {
      const v = Math.min(1, Math.max(0, value))
      const encoded =
        v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
      return Math.round(encoded * 255)
        .toString(16)
        .padStart(2, '0')
    })
    .join('')}`
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.1 contrast ratio between two hex colours. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

/**
 * A fill at (or just beside) the asked-for lightness, with whichever of the
 * two inks reads better on it. Mid-tones pass with neither, so those move
 * away from the middle until one does.
 */
function swatch([lightness, chroma, hue]: Oklch): Swatch {
  const step = lightness > 0.5 ? 0.005 : -0.005
  for (let l = lightness; ; l += step) {
    const fill = toHex([l, chroma, hue])
    const ink = contrast(fill, INK) >= contrast(fill, PAPER) ? INK : PAPER
    if (contrast(fill, ink) >= TEXT_CONTRAST || l <= 0 || l >= 1) {
      return { fill, ink }
    }
  }
}

/** The molecule's bonds: the field's own hue, as far from it as 3:1 needs. */
function field(color: Oklch, lineLightness: number): FieldSwatch {
  const base = swatch(color)
  const [, chroma, hue] = color
  const step = base.ink === INK ? -0.01 : 0.01
  const start = base.ink === INK ? lineLightness : Math.max(lineLightness, 0.8)
  for (let l = start; l > 0.05 && l < 1; l += step) {
    const line = toHex([l, Math.min(chroma * 0.7, 0.09), hue])
    if (contrast(line, base.fill) >= LINE_CONTRAST) return { ...base, line }
  }
  return { ...base, line: base.ink }
}

/**
 * How strong a material's field is, which a reader may choose for themself,
 * once for day and once for night (`lib/material-color.ts`, maker's decision
 * 2026-12-21). `full` is what everyone gets until they choose.
 *
 * By day a quieter field is a paler one: it moves toward the page and gives
 * up chroma, and never darkens, so a yellow stays a yellow. By night `soft`
 * and `low` are the same light piece, dimmer, and a yellow does turn khaki
 * there: that is the reader's own choice, never the default. `tint` is a
 * field close to the page with a little of the family's hue.
 */
const DAY_PALER = { soft: 0.3, low: 0.6 }
const DAY_CHROMA = { soft: 0.75, low: 0.5 }
const DAY_TOWARD = 0.93
const NIGHT_DIMMER = {
  soft: { lightness: 0.85, chroma: 0.85 },
  low: { lightness: 0.72, chroma: 0.7 },
}

export interface FieldLevels {
  soft: FieldSwatch
  low: FieldSwatch
  tint: FieldSwatch
}

/** The field for a material's first family, as the page lists them. */
export function familyField(slug: string | undefined): {
  light: FieldSwatch
  dark: FieldSwatch
  day: FieldLevels
  night: FieldLevels
} {
  const [lightness, chroma, hue] = FAMILY_COLORS[slug ?? ''] ?? NEUTRAL
  const paler = (level: 'soft' | 'low'): FieldSwatch =>
    field(
      [
        lightness + Math.max(0, DAY_TOWARD - lightness) * DAY_PALER[level],
        chroma * DAY_CHROMA[level],
        hue,
      ],
      0.42
    )
  const dimmer = (level: 'soft' | 'low'): FieldSwatch =>
    field(
      [
        lightness * NIGHT_DIMMER[level].lightness,
        chroma * NIGHT_DIMMER[level].chroma,
        hue,
      ],
      0.4
    )
  return {
    light: field([lightness, chroma, hue], 0.42),
    dark: field(
      [lightness * DARK_FIELD.lightness, chroma * DARK_FIELD.chroma, hue],
      0.4
    ),
    day: {
      soft: paler('soft'),
      low: paler('low'),
      tint: field([0.9, Math.min(chroma * 0.3, 0.035), hue], 0.42),
    },
    night: {
      soft: dimmer('soft'),
      low: dimmer('low'),
      tint: field([0.3, Math.min(chroma * 0.45, 0.06), hue], 0.8),
    },
  }
}

/**
 * The colour of one word a source uses; grey for a word in no group. On a
 * material's page, pass its first family: the word is then quieter the
 * further its hue is from that family's field (`beside`).
 */
export function termSwatch(term: string, familySlug?: string): ThemedSwatch {
  const own = TERM_COLORS.get(wordOf(foldOdorTerm(term))) ?? NEUTRAL
  const family = FAMILY_COLORS[familySlug ?? '']
  const [lightness, chroma, hue] =
    family === undefined ? own : beside(own, family[2])
  return {
    light: swatch([lightness, chroma, hue]),
    dark: swatch([
      lightness * DARK_TERM.lightness,
      chroma * DARK_TERM.chroma,
      hue,
    ]),
  }
}
