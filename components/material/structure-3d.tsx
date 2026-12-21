'use client'

import { Hexagon, Info, RotateCcw, Rotate3d } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import type { StructureConformer } from '@/lib/types'

import { StructurePlate } from './structure-plate'
import type { MoleculeViewer, Theme } from './viewer-3d'

type Mode = '2d' | 'loading' | '3d' | 'failed'

/**
 * "View in 3D" beneath the 2D drawing. `children` is the server-rendered 2D
 * plate, which stays the primary picture: it is what the page shows first,
 * and it stays mounted (hidden) while the model is up, so switching back is
 * instant.
 *
 * Nothing 3D is downloaded until the reader presses the button: then
 * `viewer-3d.ts`, and 3Dmol.js with it, arrive as one lazy chunk. The model
 * is the conformer the seed stored (`scripts/conformer.ts`), passed in as
 * text; the browser computes nothing. No auto-spin, so there is no motion
 * the reader did not start.
 */
export function Structure3d({
  conformer,
  name,
  children,
}: {
  conformer: StructureConformer
  name: string
  children: ReactNode
}) {
  const [mode, setMode] = useState<Mode>('2d')
  const containerRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<MoleculeViewer | null>(null)
  const helpId = useId()
  const finger = useRef<{ x: number; y: number } | null>(null)
  const showing3d = mode !== '2d'

  // Mount the viewer the first time the model is asked for; keep it after.
  useEffect(() => {
    if (mode !== 'loading' || viewerRef.current !== null) return
    let cancelled = false
    import('./viewer-3d')
      .then(({ mountViewer }) => {
        const container = containerRef.current
        if (cancelled || container === null) return
        viewerRef.current = mountViewer(
          container,
          conformer.molfile,
          currentTheme()
        )
        setMode('3d')
      })
      .catch(() => {
        // A failed chunk download, or a browser without WebGL.
        if (!cancelled) setMode('failed')
      })
    return () => {
      cancelled = true
    }
  }, [mode, conformer.molfile])

  // Follow the theme toggle while the model is up.
  useEffect(() => {
    if (mode !== '3d') return
    const observer = new MutationObserver(() =>
      viewerRef.current?.setTheme(currentTheme())
    )
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })
    viewerRef.current?.setTheme(currentTheme())
    viewerRef.current?.resize()
    return () => observer.disconnect()
  }, [mode])

  useEffect(() => () => viewerRef.current?.destroy(), [])

  function toggle() {
    if (showing3d) setMode('2d')
    else setMode(viewerRef.current === null ? 'loading' : '3d')
  }

  return (
    <div className="flex flex-col gap-3">
      <div hidden={showing3d}>{children}</div>

      <div hidden={!showing3d}>
        <StructurePlate panel>
          {/* Everything the model needs is inside the plate, the same box as
              the drawing, so switching changes nothing around it: the line
              that limits what the model claims stays in view under it, and
              the method folds over the model rather than pushing the page. */}
          <div className="relative flex size-full flex-col gap-2">
            <div
              className="relative min-h-0 flex-1 touch-pan-y"
              // The page scrolls under a mouse wheel as it does everywhere else;
              // 3Dmol.js would otherwise take the wheel for zoom. Captured here,
              // before it reaches the canvas, and not prevented, so the scroll
              // itself goes ahead. Pinch and the + and − keys still zoom.
              onWheelCapture={(event) => event.stopPropagation()}
              // The same for a finger: 3Dmol.js cancels every touch, so a swipe
              // that began on the model could not scroll a phone's page. One
              // finger is handled here instead. `touch-pan-y` gives the browser
              // the vertical swipe, and sideways drags turn the model. Two
              // fingers go through to 3Dmol.js, for pinch.
              onTouchStartCapture={(event) => {
                if (event.touches.length > 1) {
                  finger.current = null
                  return
                }
                event.stopPropagation()
                const { clientX: x, clientY: y } = event.touches[0]
                finger.current = { x, y }
              }}
              onTouchMoveCapture={(event) => {
                if (event.touches.length > 1) return
                event.stopPropagation()
                const { clientX: x, clientY: y } = event.touches[0]
                if (finger.current !== null) {
                  viewerRef.current?.drag(
                    x - finger.current.x,
                    y - finger.current.y
                  )
                }
                finger.current = { x, y }
              }}
              onTouchCancelCapture={() => {
                finger.current = null
              }}
            >
              <div
                ref={containerRef}
                role="img"
                tabIndex={mode === '3d' ? 0 : -1}
                aria-label={`Three-dimensional ball-and-stick model of ${name}, including hydrogens`}
                aria-describedby={helpId}
                className="absolute inset-0 touch-pan-y rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring"
                onKeyDown={(event) => {
                  if (viewerRef.current?.handleKey(event.key)) {
                    event.preventDefault()
                  }
                }}
              />
              {mode === 'loading' || mode === 'failed' ? (
                <p
                  role="status"
                  className="absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-muted-foreground"
                >
                  {mode === 'loading'
                    ? 'Loading the 3D model…'
                    : '3D view unavailable in this browser. The 2D drawing is unchanged.'}
                </p>
              ) : null}
            </div>
            <div className="flex items-end justify-between gap-3">
              <p className="text-xs leading-snug text-muted-foreground">
                One computed shape of one isomer.
              </p>
              <details className="group/model shrink-0">
                <summary
                  aria-label="About the 3D model"
                  className="relative z-10 flex size-7 cursor-pointer list-none items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring group-open/model:text-foreground [&::-webkit-details-marker]:hidden"
                >
                  <Info
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className="size-4"
                  />
                </summary>
                <div className="absolute inset-x-0 top-0 bottom-9 z-10 overflow-y-auto rounded-lg bg-surface/95 p-3">
                  <p
                    id={helpId}
                    className="text-xs leading-relaxed text-muted-foreground"
                  >
                    One computed low-energy shape, not the only one. Where the
                    drawing leaves a stereocentre or a double bond open, the
                    model has to pick one arrangement, so it shows one isomer of
                    what may be a mixture, and it may not be the one drawn. Drag
                    to rotate; arrow keys and + or − also work. Computed with
                    OpenChemLib {conformer.openchemlibVersion}.
                  </p>
                </div>
              </details>
            </div>
          </div>
        </StructurePlate>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={toggle}>
          {showing3d ? (
            <>
              <Hexagon aria-hidden="true" />
              View in 2D
            </>
          ) : (
            <>
              <Rotate3d aria-hidden="true" />
              View in 3D
            </>
          )}
        </Button>
        {mode === '3d' ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => viewerRef.current?.reset()}
          >
            <RotateCcw aria-hidden="true" />
            Reset view
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}
