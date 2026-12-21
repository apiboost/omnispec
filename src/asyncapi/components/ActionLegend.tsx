/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import { css } from '@core/styles/css'
import { Icon } from '@core/components/common/Icon'

/**
 * A one-line legend explaining whose point of view the operation action badges
 * are written from — the single biggest source of AsyncAPI confusion, and the
 * reason 3.0 renamed publish/subscribe to send/receive. Rendered once at the top
 * of the channels/operations content, version-aware:
 *  - 2.x publish/subscribe are from the *client's* perspective (publish = the
 *    application receives; subscribe = it sends);
 *  - 3.x send/receive are from the *application's own* perspective.
 */
export function ActionLegend({ specVersion }: { specVersion: string }) {
  const isV3 = parseInt(specVersion.split('.')[0], 10) >= 3

  return (
    <p className={legendStyle}>
      <Icon name="info" size="0.875rem" />
      {isV3 ? (
        <span>
          <strong>send</strong> / <strong>receive</strong> are from this application&apos;s own
          perspective — <strong>send</strong> means it produces the message, <strong>receive</strong>{' '}
          means it consumes one.
        </span>
      ) : (
        <span>
          <strong>publish</strong> / <strong>subscribe</strong> are from the client&apos;s
          perspective — <strong>publish</strong> means the application receives messages on the
          channel, <strong>subscribe</strong> means it sends them.
        </span>
      )}
    </p>
  )
}

const legendStyle = css({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '0.5rem',
  margin: '0 0 1rem',
  padding: '0.5rem 0.75rem',
  borderRadius: 'var(--omnispec-border-radius)',
  backgroundColor: 'var(--omnispec-bg-tertiary)',
  color: 'var(--omnispec-fg-secondary)',
  fontSize: 'var(--omnispec-font-size-xs)',
  lineHeight: 1.5,
})
