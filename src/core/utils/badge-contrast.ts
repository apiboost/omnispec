/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

/**
 * Pick a readable text colour for a badge painted with an arbitrary background —
 * a protocol brand colour, or a user-supplied `x-badge` colour. For a literal
 * hex background it returns black or white by WCAG relative luminance (whichever
 * contrasts more). For anything it can't parse (a CSS `var(...)`, a named colour)
 * it returns `fallback` — a theme-controlled token — so the caller stays
 * theme-safe. (Badges whose background is itself a themeable token should use the
 * paired `--omnispec-color-*-text` token instead of this helper.)
 */
export function readableTextColor(
  bg: string | undefined,
  fallback = 'var(--omnispec-color-accent-text, #ffffff)',
): string {
  const rgb = bg ? parseHex(bg) : null
  if (!rgb) return fallback
  const [r, g, b] = rgb
  const channel = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  const luminance = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  const contrastWhite = 1.05 / (luminance + 0.05)
  const contrastBlack = (luminance + 0.05) / 0.05
  return contrastWhite >= contrastBlack ? '#ffffff' : '#111111'
}

function parseHex(value: string): [number, number, number] | null {
  const six = /^#?([0-9a-f]{6})$/i.exec(value.trim())
  if (six) {
    const n = parseInt(six[1], 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const three = /^#?([0-9a-f]{3})$/i.exec(value.trim())
  if (three) {
    const h = three[1]
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)]
  }
  return null
}
