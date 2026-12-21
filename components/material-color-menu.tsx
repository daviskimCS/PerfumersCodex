'use client'

import * as React from 'react'
import { Palette } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  COLOR_LEVELS,
  COLOR_STORAGE_KEYS,
  DEFAULT_COLOR_LEVEL,
  parseColorLevel,
  type ColorLevel,
  type ColorMode,
} from '@/lib/material-color'
import { cn } from '@/lib/utils'

/**
 * The menu on the theme switch where a reader sets how strong a material's
 * field is, once for day and once for night (`lib/material-color.ts`,
 * maker's decision 2026-12-21). It lists the levels of the theme the page is
 * in; the other theme keeps its own.
 *
 * It says how a level looks and nothing about what a colour means: the
 * colours are decoration (`lib/odor-colors.ts`).
 *
 * An external store read through `useSyncExternalStore`, as the theme is
 * (components/theme-toggle.tsx): the server snapshot is the markup's `full`,
 * and the inline script in app/layout.tsx has already put the stored levels
 * on <html>, so the page never paints the wrong field.
 */

type Choice = Readonly<Record<ColorMode, ColorLevel>>

const SERVER_CHOICE: Choice = {
  day: DEFAULT_COLOR_LEVEL,
  night: DEFAULT_COLOR_LEVEL,
}

const LEVELS: Readonly<
  Record<ColorLevel, { label: string; day: string; night: string }>
> = {
  full: {
    label: 'Full',
    day: 'The color as it is.',
    night: 'The color as it is by day, a little dimmer.',
  },
  soft: {
    label: 'Soft',
    day: 'Paler.',
    night: 'Dimmer.',
  },
  low: {
    label: 'Low',
    day: 'Paler still.',
    night: 'Dimmer still. Yellows turn khaki.',
  },
  tint: {
    label: 'Tint',
    day: 'Close to the page, with a little of the color.',
    night: 'A dark field with a little of the color.',
  },
}

let cached: Choice | null = null
const listeners = new Set<() => void>()

function readStored(): Choice {
  try {
    return {
      day: parseColorLevel(window.localStorage.getItem(COLOR_STORAGE_KEYS.day)),
      night: parseColorLevel(
        window.localStorage.getItem(COLOR_STORAGE_KEYS.night)
      ),
    }
  } catch {
    return SERVER_CHOICE
  }
}

/** The same two attributes the inline script in the layout writes. */
function apply(choice: Choice) {
  const root = document.documentElement
  root.dataset.dayColor = choice.day
  root.dataset.nightColor = choice.night
}

function subscribe(onStoreChange: () => void) {
  listeners.add(onStoreChange)

  // Another tab changed a level: follow it here too.
  const onStorage = (event: StorageEvent) => {
    if (
      event.key !== null &&
      event.key !== COLOR_STORAGE_KEYS.day &&
      event.key !== COLOR_STORAGE_KEYS.night
    ) {
      return
    }
    cached = readStored()
    apply(cached)
    for (const listener of listeners) listener()
  }
  window.addEventListener('storage', onStorage)

  return () => {
    listeners.delete(onStoreChange)
    window.removeEventListener('storage', onStorage)
  }
}

function getSnapshot(): Choice {
  cached ??= readStored()
  return cached
}

function getServerSnapshot(): Choice {
  return SERVER_CHOICE
}

function choose(mode: ColorMode, level: ColorLevel) {
  cached = { ...getSnapshot(), [mode]: level }
  apply(cached)

  try {
    const key = COLOR_STORAGE_KEYS[mode]
    if (level === DEFAULT_COLOR_LEVEL) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, level)
  } catch {
    // Non-fatal: the level applies to this page view, it just won't persist.
  }

  for (const listener of listeners) listener()
}

const MODES = [
  { mode: 'day', heading: 'Material colors by day', show: 'dark:hidden' },
  {
    mode: 'night',
    heading: 'Material colors at night',
    show: 'not-dark:hidden',
  },
] as const

export function MaterialColorMenu({
  placement,
}: {
  /**
   * Where the choices open: under the header's switch, over the footer's.
   * They are placed against the theme switch, which is `relative`, and keep
   * the rail's own colours: the header re-points the tokens they read
   * (SITE CHROME in globals.css).
   */
  placement: 'below' | 'above'
}) {
  const choice = React.useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot
  )
  const [open, setOpen] = React.useState(false)
  const menu = React.useRef<HTMLDivElement>(null)
  const button = React.useRef<HTMLButtonElement>(null)
  const panelId = React.useId()

  React.useEffect(() => {
    if (!open) return

    function pressElsewhere(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !menu.current?.contains(event.target)
      ) {
        setOpen(false)
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      const within = menu.current?.contains(document.activeElement)
      setOpen(false)
      // A keyboard reader was inside the choices, which are gone now.
      if (within) button.current?.focus()
    }
    document.addEventListener('pointerdown', pressElsewhere)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', pressElsewhere)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <div ref={menu} className="flex">
      <Button
        ref={button}
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label="Material colors"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((was) => !was)}
        className={cn(
          'text-muted-foreground',
          open && 'bg-secondary text-secondary-foreground'
        )}
      >
        <Palette aria-hidden="true" />
      </Button>

      <div
        id={panelId}
        hidden={!open}
        className={cn(
          'absolute z-50 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-border-strong bg-(--chrome) p-2 text-foreground shadow-lg',
          placement === 'below'
            ? 'top-full right-0 mt-2'
            : 'bottom-full left-0 mb-2'
        )}
      >
        {MODES.map(({ mode, heading, show }) => (
          <div key={mode} role="group" aria-label={heading} className={show}>
            <p
              aria-hidden="true"
              className="px-2 pt-1 pb-1.5 text-xs tracking-wide text-muted-foreground uppercase"
            >
              {heading}
            </p>
            {COLOR_LEVELS.map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={choice[mode] === level}
                onClick={() => choose(mode, level)}
                className="flex w-full items-baseline gap-3 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
              >
                <span className="w-9 shrink-0 font-semibold">
                  {LEVELS[level].label}
                </span>
                <span className="text-xs text-muted-foreground">
                  {LEVELS[level][mode]}
                </span>
              </button>
            ))}
          </div>
        ))}
        <p className="px-2 pt-2 pb-1 text-xs text-muted-foreground">
          The field behind a material’s name. Kept in this browser.
        </p>
      </div>
    </div>
  )
}
