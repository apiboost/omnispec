/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import { describe, it, expect, afterEach, beforeAll } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import { AsyncApiSpec } from './AsyncApiSpec'

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {}
})

afterEach(cleanup)

const v3Spec = {
  asyncapi: '3.0.0',
  info: { title: 'Lighting', version: '1.0.0' },
  channels: {
    lightMeasured: {
      address: 'light/measured',
      messages: { lit: { $ref: '#/components/messages/Lit' } },
    },
  },
  operations: {
    turnOn: {
      action: 'send',
      channel: { $ref: '#/channels/lightMeasured' },
      summary: 'Turn a light on',
      messages: [{ $ref: '#/channels/lightMeasured/messages/lit' }],
    },
  },
  components: {
    messages: { Lit: { name: 'Lit', payload: { type: 'object', properties: { on: { type: 'boolean' } } } } },
  },
}

const v2Spec = {
  asyncapi: '2.6.0',
  info: { title: 'Orders', version: '1.0.0' },
  channels: {
    'orders/created': {
      subscribe: { operationId: 'onOrderCreated', message: { name: 'Order', payload: { type: 'object' } } },
    },
  },
}

describe('AsyncApiSpec operation-first view (3.x default)', () => {
  it('defaults a 3.x spec to the operation-first view', async () => {
    render(<AsyncApiSpec spec={v3Spec} theme={{ base: 'light' }} defaultExpandOperations />)
    await screen.findByRole('navigation', { name: 'API navigation' })

    // The content section is headed "Operations", not "Channels".
    expect(screen.getByRole('heading', { level: 2, name: 'Operations' })).toBeInTheDocument()
    // The operation renders as a top-level card titled by its operationId.
    expect(screen.getAllByText('turnOn').length).toBeGreaterThan(0)
  })

  it('renders the operationId as a heading and a link to its channel', async () => {
    render(<AsyncApiSpec spec={v3Spec} theme={{ base: 'light' }} defaultExpandOperations />)
    await screen.findByRole('navigation', { name: 'API navigation' })

    // The operation identifier is a real heading (screen-reader navigable). The
    // card body mounts lazily, so await it.
    expect(await screen.findByRole('heading', { level: 3, name: 'turnOn' })).toBeInTheDocument()
    // The operation card links to the channel it acts on (chip text: "Channel: light/measured").
    expect(await screen.findByRole('button', { name: /channel:\s*light\/measured/i })).toBeInTheDocument()
  })

  it('shows the send/receive perspective legend for 3.x', async () => {
    render(<AsyncApiSpec spec={v3Spec} theme={{ base: 'light' }} />)
    await screen.findByRole('navigation', { name: 'API navigation' })
    expect(document.body.textContent).toMatch(/from this application's own perspective/i)
  })

  it('switches to the channel view when the operation card channel chip is clicked', async () => {
    render(<AsyncApiSpec spec={v3Spec} theme={{ base: 'light' }} defaultExpandOperations />)
    await screen.findByRole('navigation', { name: 'API navigation' })

    fireEvent.click(await screen.findByRole('button', { name: /channel:\s*light\/measured/i }))

    // The content flips to the channel-first view.
    expect(screen.getByRole('heading', { level: 2, name: 'Channels' })).toBeInTheDocument()
  })

  it('defaults a 2.x spec to the channel-first view', async () => {
    render(<AsyncApiSpec spec={v2Spec} theme={{ base: 'light' }} />)
    await screen.findByRole('navigation', { name: 'API navigation' })

    expect(screen.getByRole('heading', { level: 2, name: 'Channels' })).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'API navigation' })
    // Channel address shows in the sidebar; the operationId does not (channel mode).
    expect(within(nav).getByText('orders/created')).toBeInTheDocument()
  })

  it('groups operations by tag when operations are tagged', async () => {
    const taggedV3 = {
      ...v3Spec,
      operations: {
        turnOn: { ...v3Spec.operations.turnOn, tags: [{ name: 'control' }] },
      },
    }
    render(<AsyncApiSpec spec={taggedV3} theme={{ base: 'light' }} defaultExpandOperations />)
    await screen.findByRole('navigation', { name: 'API navigation' })

    // A "control" tag group header with an operation count renders.
    expect(screen.getAllByText('control').length).toBeGreaterThan(0)
  })
})
