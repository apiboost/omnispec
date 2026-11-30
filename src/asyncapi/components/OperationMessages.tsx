/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import { useState } from 'react'
import { css } from '@core/styles/css'
import type { AsyncApiMessage, AsyncApiOperation } from '@asyncapi/types/asyncapi.types'
import { MessageView } from './MessageView'

function messageLabel(message: AsyncApiMessage, index: number): string {
  return message.title ?? message.name ?? `Message ${index + 1}`
}

/**
 * Renders the message(s) an operation carries. AsyncAPI allows more than one
 * possible message (2.x `oneOf`, 3.x `messages` array); when there is more than
 * one, a selector switches between them so none are silently dropped. Shared by
 * the compact channel view and the operation-first operation card.
 */
export function OperationMessages({ operation, idx }: { operation: AsyncApiOperation; idx: number | string }) {
  const messages = operation.messages ?? []
  const [selectedIndex, setSelectedIndex] = useState(0)

  if (messages.length === 0) return null

  const active = messages[Math.min(selectedIndex, messages.length - 1)]

  return (
    <div className={sectionStyle}>
      {messages.length > 1 && (
        <div className={messageSelectorStyle}>
          <label htmlFor={`msg-select-${idx}`} className={messageSelectorLabelStyle}>Message</label>
          <select
            id={`msg-select-${idx}`}
            className={messageSelectStyle}
            value={selectedIndex}
            onChange={(e) => setSelectedIndex(Number(e.target.value))}
          >
            {messages.map((m, i) => (
              <option key={i} value={i}>{messageLabel(m, i)}</option>
            ))}
          </select>
          <span className={messageCountStyle}>{messages.length} messages</span>
        </div>
      )}
      <MessageView message={active} idx={idx} />
    </div>
  )
}

const sectionStyle = css({
  marginBottom: '1.5rem',
})

const messageSelectorStyle = css({
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  flexWrap: 'wrap',
  marginBottom: '0.75rem',
})

const messageSelectorLabelStyle = css({
  fontSize: 'var(--omnispec-font-size-xs)',
  fontWeight: 600,
  color: 'var(--omnispec-fg-muted)',
  textTransform: 'uppercase',
  letterSpacing: '0.0313rem',
  whiteSpace: 'nowrap',
})

const messageSelectStyle = css({
  padding: '0.375rem 0.625rem',
  border: '1px solid var(--omnispec-input-border)',
  borderRadius: 'var(--omnispec-border-radius)',
  backgroundColor: 'var(--omnispec-input-bg)',
  color: 'var(--omnispec-fg-primary)',
  fontSize: 'var(--omnispec-font-size-sm)',
  fontFamily: 'var(--omnispec-font-mono)',
  // A long message title must not overflow a narrow (mobile) viewport.
  maxWidth: '100%',
  minWidth: 0,
})

const messageCountStyle = css({
  fontSize: 'var(--omnispec-font-size-xs)',
  color: 'var(--omnispec-fg-muted)',
})
