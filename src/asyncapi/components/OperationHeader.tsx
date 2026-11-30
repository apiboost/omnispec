/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import { css, cx } from '@core/styles/css'
import type { AsyncApiOperation } from '@asyncapi/types/asyncapi.types'
import { actionLabels, actionColors, actionTextColors } from '@asyncapi/components/channel-actions'
import { readableTextColor } from '@core/utils/badge-contrast'

/**
 * The shared operation header: the action badge (SEND/RECV/PUB/SUB), any
 * `x-badges`, the operation's identifier as a real heading, its title, and its
 * summary. Used by the compact channel view, the reference schema column, and
 * the operation-first operation card so the header can't diverge.
 *
 * The identifier renders as an `<h3>` so screen-reader heading navigation can
 * jump between operations (previously it was a bare `<span>`, leaving the
 * repeated "Message"/"Reply" sub-headings impossible to disambiguate).
 */
export function OperationHeader({ operation }: { operation: AsyncApiOperation }) {
  const headingText = operation.operationId ?? operation.title
  const badges = operation.xBadges ?? []

  return (
    <div className={opHeaderStyle}>
      <span className={opNameLineStyle}>
        <span
          className={cx(actionBadgeBase, css({
            backgroundColor: actionColors[operation.action] ?? 'var(--omnispec-fg-muted)',
            color: actionTextColors[operation.action] ?? 'var(--omnispec-color-accent-text)',
          }))}
        >
          {actionLabels[operation.action] ?? operation.action.toUpperCase()}
        </span>
        {badges.filter((b) => b.position === 'before').map((b) => (
          <span key={b.name} className={xBadgeStyle} style={{ backgroundColor: b.color ?? 'var(--omnispec-bg-tertiary)', color: b.color ? readableTextColor(b.color) : 'var(--omnispec-fg-secondary)' }}>{b.name}</span>
        ))}
        {headingText && <h3 className={opHeadingStyle}>{headingText}</h3>}
        {operation.operationId && operation.title && (
          <span className={opTitleStyle}>{operation.title}</span>
        )}
        {badges.filter((b) => b.position !== 'before').map((b) => (
          <span key={b.name} className={xBadgeStyle} style={{ backgroundColor: b.color ?? 'var(--omnispec-bg-tertiary)', color: b.color ? readableTextColor(b.color) : 'var(--omnispec-fg-secondary)' }}>{b.name}</span>
        ))}
      </span>
      {/* Summary stacks under the name line (flexBasis 100%) so it isn't crushed
          beside the operation name — and its text can break — so a narrow
          reference column wraps instead of spilling into the Samples column. */}
      {operation.summary && <span className={opSummaryStyle}>{operation.summary}</span>}
    </div>
  )
}

const opHeaderStyle = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '0.25rem 0.5rem',
  minWidth: 0,
  marginBottom: '0.5rem',
})

const opNameLineStyle = css({
  display: 'inline-flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '0.5rem',
})

// The badge colour (text + background) is applied inline per action/x-badge so
// it pairs with the themeable background; this base holds only layout.
const actionBadgeBase = css({
  display: 'inline-block',
  padding: '0.125rem 0.375rem',
  borderRadius: '0.1875rem',
  fontSize: '0.5625rem',
  fontWeight: 700,
  fontFamily: 'var(--omnispec-font-mono)',
  letterSpacing: '0.0313rem',
})

const xBadgeStyle = css({
  display: 'inline-block',
  padding: '0.125rem 0.375rem',
  borderRadius: '0.1875rem',
  fontSize: '0.5625rem',
  fontWeight: 700,
  fontFamily: 'var(--omnispec-font-mono)',
  letterSpacing: '0.0313rem',
})

const opHeadingStyle = css({
  margin: 0,
  display: 'inline',
  fontSize: 'var(--omnispec-font-size-sm)',
  fontWeight: 700,
  color: 'var(--omnispec-fg-primary)',
  overflowWrap: 'anywhere',
})

const opTitleStyle = css({
  fontSize: 'var(--omnispec-font-size-sm)',
  fontWeight: 600,
  color: 'var(--omnispec-fg-primary)',
  overflowWrap: 'anywhere',
})

const opSummaryStyle = css({
  flexBasis: '100%',
  minWidth: 0,
  fontSize: 'var(--omnispec-font-size-sm)',
  color: 'var(--omnispec-fg-secondary)',
  overflowWrap: 'anywhere',
})
