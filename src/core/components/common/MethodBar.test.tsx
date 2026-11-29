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
import { render, screen, cleanup } from '@testing-library/react'
import { MethodBar } from './MethodBar'

afterEach(cleanup)

describe('MethodBar', () => {
  it('renders the label badge and the path', () => {
    const { container } = render(<MethodBar label="PUB / SUB" path="orders/created" />)
    expect(container.querySelector('.omnispec-badge')).not.toBeNull()
    expect(screen.getByText('PUB / SUB')).toBeInTheDocument()
    expect(screen.getByText('orders/created')).toBeInTheDocument()
  })

  it('omits the badge when the label is empty (e.g. a channel with no operations)', () => {
    // An empty label previously rendered a coloured but textless badge pill.
    const { container } = render(<MethodBar label="" path="orders/created" />)
    expect(container.querySelector('.omnispec-badge')).toBeNull()
    // The path still renders — only the empty badge is suppressed.
    expect(screen.getByText('orders/created')).toBeInTheDocument()
  })
})
