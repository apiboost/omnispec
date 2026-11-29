/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import { css } from '../../styles/css'

type HttpMethod = 'get' | 'post' | 'put' | 'delete' | 'patch' | 'options' | 'head'

interface BadgeProps {
  label: string
  variant?: 'method' | 'status' | 'protocol' | 'default'
  method?: HttpMethod
  color?: string
  /**
   * The badge's text colour. Pass the paired on-colour token for `color`'s
   * background (e.g. `var(--omnispec-color-publish-text)`); defaults to the
   * theme-controlled `--omnispec-color-accent-text`. For the `method` variant the
   * paired method text token is used automatically.
   */
  textColor?: string
}

const methodColorVars: Record<HttpMethod, string> = {
  get: 'var(--omnispec-color-get)',
  post: 'var(--omnispec-color-post)',
  put: 'var(--omnispec-color-put)',
  delete: 'var(--omnispec-color-delete)',
  patch: 'var(--omnispec-color-patch)',
  options: 'var(--omnispec-fg-muted)',
  head: 'var(--omnispec-fg-muted)',
}

// Paired on-colour text token for each method background, so the badge label
// stays legible in both themes (the dark theme's method colours are light).
const methodTextVars: Record<HttpMethod, string> = {
  get: 'var(--omnispec-color-get-text)',
  post: 'var(--omnispec-color-post-text)',
  put: 'var(--omnispec-color-put-text)',
  delete: 'var(--omnispec-color-delete-text)',
  patch: 'var(--omnispec-color-patch-text)',
  options: 'var(--omnispec-color-accent-text)',
  head: 'var(--omnispec-color-accent-text)',
}

const badgeBaseStyle = css({
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '5px 8px',
  borderRadius: '4px',
  fontSize: '10px',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
})

export function Badge({ label, variant = 'default', method, color, textColor }: BadgeProps) {
  const bgColor = color
    ?? (variant === 'method' && method ? methodColorVars[method] : undefined)
    ?? 'var(--omnispec-fg-muted)'

  const fgColor = textColor
    ?? (variant === 'method' && method ? methodTextVars[method] : undefined)
    ?? 'var(--omnispec-color-accent-text, #ffffff)'

  const dynamicStyle = css({
    backgroundColor: bgColor,
    color: fgColor,
    minWidth: variant === 'method' ? '52px' : undefined,
  })

  return <span className={`omnispec-badge ${badgeBaseStyle} ${dynamicStyle}`}>{label}</span>
}
