import { foldOdorTerm } from '@/lib/cited-odors'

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
 * they mean the same smell: `lib/cited-odors.ts` still keeps them apart.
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
 * bands side by side ("musk", "musky") stay two bands.
 */
const TERM_GROUPS: readonly (readonly [Oklch, readonly string[]])[] = [
  // Citrus
  [
    [0.88, 0.17, 96],
    ['citrus', 'mild citrusy'],
  ],
  [
    [0.92, 0.16, 104],
    ['lemon', 'lemon-like', 'lemon peel'],
  ],
  [[0.85, 0.17, 122], ['lime']],
  [[0.8, 0.12, 132], ['verbena']],
  [
    [0.82, 0.16, 82],
    ['zesty citrus', 'bergamot', 'zesty-bergamot/mandarin'],
  ],
  [
    [0.79, 0.15, 68],
    ['agrumic', 'mandarin'],
  ],

  // Floral
  [
    [0.81, 0.1, 2],
    ['floral', 'flowery', 'fresh floral', 'narcotic-floral', 'erogenic-floral'],
  ],
  [
    [0.72, 0.14, 8],
    ['rose', 'rosy', 'red rose', 'rose petals', 'rose-like', 'geranium'],
  ],
  [
    [0.94, 0.04, 100],
    ['jasmine', 'jasmin', 'jasmin-like', 'tuberose'],
  ],
  [
    [0.9, 0.06, 130],
    ['muguet', 'floral-green', 'green floral'],
  ],
  [[0.76, 0.1, 345], ['cyclamen']],
  [
    [0.72, 0.1, 305],
    ['violet', 'lavender', 'lilac', 'orris', 'heliotrope flower', 'linalool'],
  ],

  // Fruit
  [
    [0.76, 0.13, 25],
    ['fruity', 'fruit-like', 'tropical'],
  ],
  [
    [0.83, 0.11, 60],
    ['peach', 'apricot', 'peach-like'],
  ],
  [
    [0.84, 0.1, 52],
    ['melon', 'melon-like', 'melon like'],
  ],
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
    [0.5, 0.11, 330],
    ['plum', 'grape', 'dried fruit'],
  ],
  [
    [0.83, 0.14, 118],
    ['apple', 'pear'],
  ],
  [[0.9, 0.12, 98], ['banana']],

  // Green
  [
    [0.76, 0.14, 138],
    ['green', 'intensely green', 'grassy-green'],
  ],
  [
    [0.68, 0.14, 135],
    ['grassy', 'grass', 'green grass', 'cut grass', 'vegetable'],
  ],
  [
    [0.6, 0.12, 145],
    ['leafy', 'foliage', 'ivy', 'fig leaf', 'galbanum'],
  ],
  [[0.8, 0.1, 145], ['cucumber']],
  [
    [0.66, 0.08, 130],
    [
      'herbal',
      'herbaceous',
      'weedy',
      'warm herbaceous',
      'arnica',
      'bay',
      'aromatic',
      'delicately aromatic',
    ],
  ],
  [
    [0.68, 0.09, 155],
    ['terpenic', 'pine'],
  ],
  [
    [0.5, 0.07, 130],
    ['moss', 'mossy', 'oakmoss', 'oak moss', 'soft mossy'],
  ],
  [
    [0.72, 0.085, 112],
    ['tea', 'green tea', 'slightly-vetiver'],
  ],

  // Water and air
  [
    [0.62, 0.11, 232],
    ['marine', 'marine-like'],
  ],
  [[0.79, 0.095, 215], ['watery']],
  [
    [0.88, 0.045, 245],
    ['ozone', 'fresh air'],
  ],
  [
    [0.87, 0.035, 265],
    ['aldehydic', 'aldehyde'],
  ],

  // Wood and earth
  [
    [0.66, 0.09, 52],
    ['woody', 'wood', 'soft woody', 'powdery-woody', 'dry woods'],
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
      'ambery',
      'amber like',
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
    [
      'vanilla',
      'vanilla-like',
      'vanilla bean',
      'vanilla pod',
      'vanilla pods',
      'creamy',
      'lactonic',
    ],
  ],
  [
    [0.66, 0.12, 62],
    ['caramel', 'caramellic', 'toffee', 'maple syrup-like', 'gourmand'],
  ],
  [
    [0.82, 0.15, 80],
    ['honey', 'honeyed', 'honey-like'],
  ],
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
    ['almond', 'almondy', 'nutty', 'tonka'],
  ],
  [[0.94, 0.015, 90], ['coconut']],
  [
    [0.83, 0.1, 94],
    [
      'hay',
      'new mown hay',
      'newly mowed hay',
      'sweet hay',
      'sweet hay-like',
      'coumarin',
      'coumarinic',
    ],
  ],

  // Spice
  [
    [0.65, 0.16, 35],
    ['spicy', 'cinnamon'],
  ],
  [
    [0.7, 0.14, 14],
    ['pepper', 'peppery'],
  ],
  [
    [0.52, 0.11, 35],
    ['clove', 'cloves', 'clove-like', 'allspice'],
  ],

  // Smoke, leather and tobacco
  [
    [0.45, 0.06, 50],
    ['leather', 'leathery'],
  ],
  [
    [0.54, 0.08, 62],
    ['tobacco', 'tobacco-like', 'damp cigar tobacco', 'dry leafy'],
  ],
  [[0.42, 0.06, 35], ['black tea']],
  [
    [0.45, 0.012, 60],
    ['smoky', 'smoke', 'smoked', 'burnt', 'burnt wood', 'tar-like'],
  ],

  // Musk, animal and powder
  [
    [0.83, 0.05, 325],
    ['musk', 'musky', 'slightly musk', 'ambrette'],
  ],
  [
    [0.5, 0.07, 15],
    ['animal', 'animalic', 'slightly animalic', 'fecal', 'castoreum'],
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

/** The field for a material's first family, as the page lists them. */
export function familyField(slug: string | undefined): {
  light: FieldSwatch
  dark: FieldSwatch
} {
  const [lightness, chroma, hue] = FAMILY_COLORS[slug ?? ''] ?? NEUTRAL
  return {
    light: field([lightness, chroma, hue], 0.42),
    dark: field([Math.min(lightness * 0.5, 0.42), chroma * 0.62, hue], 0.87),
  }
}

/** The colour of one word a source uses; grey for a word in no group. */
export function termSwatch(term: string): ThemedSwatch {
  const [lightness, chroma, hue] =
    TERM_COLORS.get(foldOdorTerm(term)) ?? NEUTRAL
  return {
    light: swatch([lightness, chroma, hue]),
    dark: swatch([lightness * 0.8 + 0.02, chroma * 0.88, hue]),
  }
}
