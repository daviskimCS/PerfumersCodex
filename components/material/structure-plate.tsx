import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

/**
 * The box the molecule sits in: one fixed shape shared by the drawing, its
 * unavailable state and the 3D model, at the same size `loading.tsx`
 * reserves, so the hero never reflows.
 *
 * The drawing sits straight on the family's field (`.material-field`). The 3D
 * model keeps a panel of the page's own surface behind it, because its atoms
 * have fixed element colours and a red oxygen would vanish on a red field.
 *
 * Deliberately not `'use client'`: it follows whichever graph pulls it in.
 */
export function StructurePlate({
  panel = false,
  children,
}: {
  panel?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex aspect-4/3 w-full items-center justify-center overflow-hidden',
        panel && 'field-panel rounded-xl bg-surface p-3'
      )}
    >
      {children}
    </div>
  )
}
