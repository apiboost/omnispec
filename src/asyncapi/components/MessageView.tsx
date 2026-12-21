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
import { SchemaTree } from '@core/components/SchemaViewer/SchemaTree'
import { schemaToNodes } from '@core/components/SchemaViewer/schema-utils'
import type { AsyncApiMessage } from '@asyncapi/types/asyncapi.types'
import { MessagePayload } from './MessagePayload'
import { BindingsSection } from './BindingsSection'

/**
 * The single, canonical renderer for one AsyncAPI message — its title,
 * contentType, payload (schema + example, via `MessagePayload`), correlationId,
 * headers, and message bindings. Every place a message is shown composes this so
 * the field set can't diverge: the compact channel/operation view, the reference
 * (three-panel) Samples column, and reply messages all render identically.
 * Reference mode previously rendered `MessagePayload` directly and silently
 * dropped correlationId + headers; routing both modes through here fixes that.
 */
export function MessageView({ message, idx }: { message: AsyncApiMessage; idx: string | number }) {
  return (
    <div>
      <h4 className={sectionTitleStyle}>
        Message
        {(message.title ?? message.name) && (
          <span className={messageTitleStyle}> — {message.title ?? message.name}</span>
        )}
      </h4>
      {message.summary && <p className={messageSummaryStyle}>{message.summary}</p>}
      {message.contentType && <code className={contentTypeStyle}>{message.contentType}</code>}

      <MessagePayload message={message} idx={idx} />

      {message.correlationId && (
        <div className={correlationIdStyle}>
          <span className={correlationIdLabelStyle}>correlationId</span>
          <code className={correlationIdLocationStyle}>{message.correlationId.location}</code>
          {message.correlationId.description && (
            <span className={correlationIdDescStyle}>{message.correlationId.description}</span>
          )}
        </div>
      )}

      {message.headers && (
        <div className={headersWrapStyle}>
          <h4 className={sectionTitleStyle}>Headers</h4>
          <SchemaTree nodes={schemaToNodes(message.headers as Record<string, unknown>)} />
        </div>
      )}

      <BindingsSection bindings={message.bindings} title="Message Bindings" />
    </div>
  )
}

const sectionTitleStyle = css({
  margin: '0 0 0.75rem',
  fontSize: 'var(--omnispec-font-size-md)',
  fontWeight: 700,
  color: 'var(--omnispec-fg-primary)',
  letterSpacing: '0.02em',
})

const messageTitleStyle = css({
  fontWeight: 400,
  color: 'var(--omnispec-fg-primary)',
})

const messageSummaryStyle = css({
  margin: '0 0 0.5rem',
  fontSize: 'var(--omnispec-font-size-base)',
  color: 'var(--omnispec-fg-secondary)',
})

const contentTypeStyle = css({
  fontFamily: 'var(--omnispec-font-mono)',
  fontSize: 'var(--omnispec-font-size-xs)',
  color: 'var(--omnispec-fg-muted)',
  display: 'block',
  marginBottom: '0.5rem',
  backgroundColor: 'transparent',
  padding: 0,
})

const headersWrapStyle = css({
  marginTop: '1rem',
})

const correlationIdStyle = css({
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  flexWrap: 'wrap',
  marginTop: '0.75rem',
})

const correlationIdLabelStyle = css({
  fontSize: 'var(--omnispec-font-size-xs)',
  fontWeight: 700,
  color: 'var(--omnispec-fg-primary)',
  fontFamily: 'var(--omnispec-font-mono)',
})

const correlationIdLocationStyle = css({
  fontFamily: 'var(--omnispec-font-mono)',
  fontSize: 'var(--omnispec-font-size-xs)',
  color: 'var(--omnispec-fg-code)',
  backgroundColor: 'var(--omnispec-bg-tertiary)',
  padding: '1px 0.375rem',
  borderRadius: '0.1875rem',
})

const correlationIdDescStyle = css({
  fontSize: 'var(--omnispec-font-size-xs)',
  color: 'var(--omnispec-fg-secondary)',
})
