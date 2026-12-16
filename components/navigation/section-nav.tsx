'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu } from 'lucide-react'
import { Popover } from 'radix-ui'

import { Button } from '@/components/ui/button'
import { SECTIONS, sectionFor } from '@/lib/navigation'
import { cn } from '@/lib/utils'

/**
 * `page` on a section's own page, `true` on a page inside it, so a screen
 * reader does not announce Materials as the current page on a material.
 */
function currentState(href: string, pathname: string) {
  if (pathname === href) return 'page' as const
  return sectionFor(pathname) === href ? ('true' as const) : undefined
}

/** The site's sections as a row in the header, from `lg` up. */
export function SectionNav() {
  const pathname = usePathname()

  return (
    <nav aria-label="Sections" className="max-lg:hidden">
      <ul className="flex items-center gap-5 text-sm whitespace-nowrap">
        {SECTIONS.map(({ href, label, short }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={currentState(href, pathname)}
              className="rounded-sm text-muted-foreground underline-offset-8 outline-offset-2 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current]:text-foreground aria-[current]:underline aria-[current]:decoration-brand aria-[current]:decoration-2"
            >
              {short ?? label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * The same sections behind a menu button, where the header has no room for
 * the row. The panel is portaled to <body>, so it wears the page's colours
 * and not the header's, as the search palette does.
 */
export function SectionMenu() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden">
          <Menu aria-hidden="true" />
          <span className="sr-only">Menu</span>
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={16}
          aria-label="Menu"
          className="z-50 w-56 rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-lg outline-none lg:hidden"
        >
          <nav aria-label="Sections">
            <ul>
              {SECTIONS.map(({ href, label }) => {
                const current = currentState(href, pathname)
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={current}
                      onClick={() => setOpen(false)}
                      className={cn(
                        'flex h-11 items-center rounded-lg px-3 transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring',
                        current && 'bg-muted font-medium'
                      )}
                    >
                      {label}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
