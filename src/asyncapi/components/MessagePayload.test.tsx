/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MessagePayload } from './MessagePayload'
import type { AsyncApiMessage } from '../types/asyncapi.types'

afterEach(cleanup)

function renderMessage(message: AsyncApiMessage) {
  return render(<MessagePayload message={message} idx="msg" />)
}

describe('MessagePayload', () => {
  it('renders the message-level externalDocs link', () => {
    renderMessage({
      name: 'UserSignedUp',
      externalDocs: { url: 'https://docs.example.com/user-signed-up', description: 'Message docs' },
      payload: { type: 'object', properties: { id: { type: 'string' } } },
    })
    const link = screen.getByRole('link', { name: /external docs/i })
    expect(link).toHaveAttribute('href', 'https://docs.example.com/user-signed-up')
  })

  it('renders message tags as chips', () => {
    renderMessage({
      name: 'UserSignedUp',
      tags: [{ name: 'user' }, { name: 'lifecycle' }],
      payload: { type: 'object', properties: { id: { type: 'string' } } },
    })
    expect(screen.getByText('user')).toBeInTheDocument()
    expect(screen.getByText('lifecycle')).toBeInTheDocument()
  })

  it('renders the externalDocs link of a message tag', () => {
    renderMessage({
      name: 'UserSignedUp',
      tags: [
        { name: 'user', externalDocs: { description: 'User tag docs', url: 'https://docs.example.com/user-tag' } },
      ],
      payload: { type: 'object', properties: { id: { type: 'string' } } },
    })
    const link = screen.getByRole('link', { name: /user external docs, opens in new tab/i })
    expect(link).toHaveAttribute('href', 'https://docs.example.com/user-tag')
  })

  it('renders a schema-level payload.example instead of synthesizing one', () => {
    const { container } = renderMessage({
      name: 'OrderCreated',
      payload: {
        type: 'object',
        properties: { orderId: { type: 'string' }, status: { type: 'string', enum: ['paid', 'pending'] } },
        example: { orderId: 'ORD-1111', status: 'paid' },
      },
    })
    fireEvent.click(screen.getByRole('tab', { name: /example/i }))
    // The author's actual example value is shown — not the enum's first value
    // ('pending' would be the synthesized placeholder for the status field).
    expect(container.textContent).toContain('ORD-1111')
    expect(container.textContent).toContain('paid')
  })

  it('renders a named payload.examples map with a selector', () => {
    renderMessage({
      name: 'OrderCreated',
      payload: {
        type: 'object',
        properties: { status: { type: 'string' } },
        examples: {
          paidOrder: { orderId: 'ORD-1111', status: 'paid' },
          refundedOrder: { orderId: 'ORD-2222', status: 'refunded' },
        },
      },
    })
    fireEvent.click(screen.getByRole('tab', { name: /example/i }))
    // Both named examples are offered, and the first renders by default.
    const selector = screen.getByRole('combobox')
    expect(selector).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /paidOrder/i })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /refundedOrder/i })).toBeInTheDocument()
  })
})
