import type { Metadata } from 'next'
import { headers } from 'next/headers'
import localFont from 'next/font/local'
import { Analytics } from '@/components/analytics'
import { HashHistory } from '@/components/navigation/hash-history'
import { LocationBar } from '@/components/navigation/location-bar'
import { PageMain } from '@/components/navigation/page-main'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'

import './globals.css'

import { env } from '@/lib/env'
import {
  CATEGORY_STORAGE_KEY,
  FINE_FRAGRANCE_CATEGORY,
} from '@/lib/ifra/product'
import { COLOR_STORAGE_KEYS } from '@/lib/material-color'

// JetBrains Mono, self-hosted from assets/fonts/jetbrains-mono (OFL-1.1; the
// licence sits beside the files). Chosen over Geist Mono because it carries
// Greek natively — α-ionone, β-caryophyllene, γ-undecalactone are everyday
// names here, and Geist Mono has none of those letters. Self-hosted so the share cards (app/opengraph-image.tsx) can set
// the same family from the same release, with no request-time font fetch.
//
// No brackets in the filename (the release calls it `JetBrainsMono[wght]`):
// the preload percent-encoded them and the CSS did not, so browsers took them
// for two files and downloaded the font twice.
//
// One variable file covers 100–800, so the 400 / 500 / 600 the UI uses are
// real instances. The declared range is load-bearing, not documentation:
// app/globals.css sets `font-synthesis-weight: none` on <body>, so a face the
// browser believed to be 400-only could not be faked bolder and every
// `font-medium` and heading would render at 400.
const jetbrainsMono = localFont({
  src: '../assets/fonts/jetbrains-mono/JetBrainsMono-Variable.ttf',
  weight: '100 800',
  variable: '--font-jetbrains-mono',
  display: 'swap',
  // Next's stand-in while the font loads is Arial resized, whose letters are
  // not all one width, so lines re-wrapped and the page jumped when the real
  // face arrived. The monospaced system fonts next in the stack (globals.css)
  // have this one's character width, and wrap the same.
  adjustFontFallback: false,
})

const SITE_NAME = 'Perfumers Codex'
const SITE_DESCRIPTION =
  'A curated, citation-driven aromachemical reference for working perfumers.'

// The canonical origin. Read from the environment rather than hard-coded so a
// preview deployment advertises itself and not production; localhost keeps
// `new URL()` from throwing when the variable is absent (local dev, CI).
const SITE_URL = env.NEXT_PUBLIC_SITE_URL

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_NAME,
    template: `%s · ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  authors: [{ name: 'Davis Kim' }],
  creator: 'Davis Kim',
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    // No `title` or `description` here or under `twitter`: Next fills them in
    // from each page's own, and set here they gave every page the homepage's.
    // No `url`: pages that set no openGraph of their own inherit this object,
    // and a fixed '/' would advertise every one of them as the homepage.
    locale: 'en_US',
    // `images` is deliberately absent HERE and set by file convention instead:
    // app/opengraph-image.tsx is the site-wide card, and
    // app/materials/[slug]/opengraph-image.tsx overrides it per material.
    // Declaring a URL in this object as well would pin every page to the
    // generic card and silently defeat the per-material one (W7-A).
  },
  twitter: {
    // `summary_large_image`, not `summary`: the cards are 1200x630, and
    // `summary` makes X crop them to a small square thumbnail — most of the
    // design thrown away at exactly the moment it is meant to work. Next
    // mirrors the openGraph image into twitter:image automatically, so there
    // is nothing further to declare (W7-A).
    card: 'summary_large_image',
  },
}

// Runs synchronously during HTML parsing, so the stored theme is on <html>
// before the browser's first paint — no flash of the wrong mode. This is the
// approach Next documents for the problem (app/guides/preventing-flash-before-
// hydration): a raw inline <script> in <head>, plus suppressHydrationWarning on
// the element it mutates. `next/script` is not a substitute — even
// `beforeInteractive` is tied to React's lifecycle, and this has to land before
// React is involved at all.
//
// Two things get written, and components/theme-toggle.tsx writes the same two:
//   class="dark"         drives the palette (globals.css keys off `.dark`)
//   data-theme-pref=…    the *stored choice* — lets the toggle show which of
//                        light/dark/system is active with no JS and no flash.
const themeScript = `(function(){try{var p=localStorage.getItem("theme");if(p!=="light"&&p!=="dark")p="system";var d=p==="dark"||(p==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.dataset.themePref=p;e.classList.toggle("dark",d)}catch(_){}})()`

// The same moment, for the same reason: a reader who chose an IFRA product
// category other than fine fragrance (lib/ifra/product-store.ts) gets
// data-ifra-category on <html> before first paint. A material page is
// rendered with the fine-fragrance limit under its name, and with this set
// the stylesheet holds that figure back until the page has read the stored
// choice (PRODUCT CATEGORY in globals.css). Its own function, so neither
// script can stop the other.
//
// The storage key and the default category reach it as data attributes on the
// <script> tag below, which React escapes. Built into the text they would be
// code, and JSON.stringify does not make a value safe inside a <script>.
const categoryScript = `(function(){try{var s=document.currentScript.dataset,c=localStorage.getItem(s.categoryKey);if(c&&c!==s.defaultCategory)document.documentElement.dataset.ifraCategory=c}catch(_){}})()`

// And once more: how strong a reader wants a material's field, for day and
// for night (lib/material-color.ts), on <html> before first paint, so the
// field never shows at full strength first (MATERIAL COLOURS in globals.css).
// Anything but a known level is left at the markup's "full".
const colorScript = `(function(){try{var s=document.currentScript.dataset,e=document.documentElement,f=function(k,a){var v=localStorage.getItem(k);if(v==="soft"||v==="low"||v==="tint")e.dataset[a]=v};f(s.dayColorKey,"dayColor");f(s.nightColorKey,"nightColor")}catch(_){}})()`

// No `antialiased` class here on purpose. It forces grayscale font smoothing,
// which thins every stem and makes small text look sharp and under-inked.
// Smoothing is set in app/globals.css, and the class has to stay off this
// markup for that to hold: `antialiased` is a utility, and the utilities layer
// outranks @layer base.
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // The script policy (lib/csp.ts, set in proxy.ts) runs only scripts that
  // carry this request's nonce. Next.js adds it to its own; this one is ours.
  const nonce = (await headers()).get('x-nonce') ?? undefined

  return (
    // suppressHydrationWarning because themeScript mutates this element's
    // `class` and `data-theme-pref` before React hydrates, and categoryScript
    // may add `data-ifra-category`, and colorScript may change
    // `data-day-color` and `data-night-color`. It is scoped to <html> alone and does not
    // extend to descendants.
    //
    // data-scroll-behavior: pages with an "On this page" list scroll
    // smoothly to a section (globals.css); this has Next jump instead when it
    // scrolls a new page to the top, as on a link to a similar material.
    <html
      lang="en"
      data-theme-pref="system"
      data-day-color="full"
      data-night-color="full"
      data-scroll-behavior="smooth"
      className={`${jetbrainsMono.variable} h-full`}
      suppressHydrationWarning
    >
      <head>
        <script
          nonce={nonce}
          data-category-key={CATEGORY_STORAGE_KEY}
          data-default-category={FINE_FRAGRANCE_CATEGORY}
          data-day-color-key={COLOR_STORAGE_KEYS.day}
          data-night-color-key={COLOR_STORAGE_KEYS.night}
          dangerouslySetInnerHTML={{
            __html: `${themeScript};${categoryScript};${colorScript}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <SiteHeader />
        <LocationBar />
        <PageMain>{children}</PageMain>
        <SiteFooter />
        <HashHistory />
        {/*
          Vercel Web Analytics — cookieless, stores no IP addresses, and needs
          no consent banner, which is why it can sit in the root layout
          unconditionally. It self-disables outside Vercel, so local dev and
          CI builds send nothing. Mention it in the privacy policy (Week 18)
          alongside the search_queries log.
        */}
        <Analytics />
      </body>
    </html>
  )
}
