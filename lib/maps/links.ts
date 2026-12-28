import { volatilityHref } from '@/lib/volatility/families'

/**
 * The switch between the two maps (`components/maps/map-switch.tsx`). Pure,
 * so it is tested without rendering.
 */

export type MapName = 'volatility' | 'odor'

/**
 * Both maps' addresses. `highlight` is the material marked on the map being
 * left, already known to be on it: the other map marks it too, or says that
 * it is not there. A picked family stays behind, since the odor map has none.
 */
export function mapLinks(
  highlight: string | null
): { map: MapName; label: string; href: string }[] {
  return [
    {
      map: 'volatility',
      label: 'Volatility',
      href: volatilityHref({ highlight }),
    },
    {
      map: 'odor',
      label: 'Odor',
      href:
        highlight === null
          ? '/odor-map'
          : `/odor-map?${new URLSearchParams({ highlight })}`,
    },
  ]
}
