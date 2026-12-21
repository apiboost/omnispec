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

const spec = {
  asyncapi: '2.6.0',
  info: { title: 'Nav modes', version: '1.0.0' },
  channels: {
    'user/signup': { subscribe: { operationId: 'onUserSignup', message: { name: 'M', payload: { type: 'object' } } } },
    'order/placed': { publish: { operationId: 'sendOrderPlaced', message: { name: 'O', payload: { type: 'object' } } } },
  },
}

describe('AsyncApiSpec sidebar grouping mode', () => {
  it('defaults to grouping by channel and can switch to grouping by operation', async () => {
    render(<AsyncApiSpec spec={spec} theme={{ base: 'light' }} />)
    const nav = await screen.findByRole('navigation', { name: 'API navigation' })

    // Default: channel addresses in the sidebar, operationIds not.
    expect(within(nav).getByText('user/signup')).toBeInTheDocument()
    expect(within(nav).queryByText('onUserSignup')).toBeNull()

    // Switch to grouping by operation.
    fireEvent.click(screen.getByRole('button', { name: /group by operation/i }))

    expect(within(nav).getByText('onUserSignup')).toBeInTheDocument()
    expect(within(nav).getByText('sendOrderPlaced')).toBeInTheDocument()
  })

  it('operation-mode content renders a card per operation at the nav-targeted id', async () => {
    render(<AsyncApiSpec spec={spec} theme={{ base: 'light' }} defaultExpandOperations />)
    await screen.findByRole('navigation', { name: 'API navigation' })
    fireEvent.click(screen.getByRole('button', { name: /group by operation/i }))

    // Operation-first mode renders each operation as its own top-level card whose
    // id matches the operation nav item's target, so scroll-spy can resolve it.
    expect(document.getElementById('op-0')).not.toBeNull()
    expect(document.getElementById('op-1')).not.toBeNull()
    // Both operations are surfaced as cards (their ids become headings).
    expect(screen.getAllByText('onUserSignup').length).toBeGreaterThan(0)
    expect(screen.getAllByText('sendOrderPlaced').length).toBeGreaterThan(0)
  })
})

describe('AsyncApiSpec host chrome', () => {
  it('renders the host contentHeader slot (e.g. the portal breadcrumbs)', async () => {
    render(
      <AsyncApiSpec
        spec={spec}
        theme={{ base: 'light' }}
        slots={{ contentHeader: <div>host content header</div> }}
      />,
    )
    await screen.findByRole('navigation', { name: 'API navigation' })
    expect(screen.getByText('host content header')).toBeInTheDocument()
  })
})
