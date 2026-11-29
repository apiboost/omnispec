/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import { describe, it, expect } from 'vitest'
import { readableTextColor } from './badge-contrast'

describe('readableTextColor', () => {
  it('returns white text on a dark background', () => {
    expect(readableTextColor('#231F20')).toBe('#ffffff') // Kafka black
    expect(readableTextColor('#0550ae')).toBe('#ffffff') // dark blue
    expect(readableTextColor('#660066')).toBe('#ffffff') // MQTT purple
  })

  it('returns dark text on a light background', () => {
    expect(readableTextColor('#FF9900')).toBe('#111111') // SNS/SQS amber
    expect(readableTextColor('#3fb950')).toBe('#111111') // dark-theme green
    expect(readableTextColor('#d29922')).toBe('#111111') // dark-theme gold
  })

  it('accepts shorthand hex', () => {
    expect(readableTextColor('#fff')).toBe('#111111')
    expect(readableTextColor('#000')).toBe('#ffffff')
  })

  it('falls back to a theme token for a non-hex (CSS var) background', () => {
    expect(readableTextColor('var(--omnispec-color-get)')).toBe('var(--omnispec-color-accent-text, #ffffff)')
    expect(readableTextColor(undefined)).toBe('var(--omnispec-color-accent-text, #ffffff)')
  })

  it('honors a custom fallback', () => {
    expect(readableTextColor('var(--x)', 'var(--my-token)')).toBe('var(--my-token)')
  })
})
