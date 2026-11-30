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
import { buildConstraints } from '@core/components/SchemaViewer/schema-utils'
import { SchemaBadge } from '@core/components/SchemaViewer/SchemaPrimitives'
import type { AsyncApiChannelParameter } from '@asyncapi/types/asyncapi.types'

/**
 * The channel-parameter list (name, type, format/enum/constraints, description).
 * Shared by the compact channel card, the reference schema column, and the
 * operation-first operation card so every view renders parameters identically.
 */
export function ChannelParameters({
  parameters,
}: {
  parameters?: Record<string, AsyncApiChannelParameter>
}) {
  if (!parameters || Object.keys(parameters).length === 0) return null

  return (
    <div className={sectionStyle}>
      <h4 className={sectionTitleStyle}>Parameters</h4>
      <div className={paramListStyle}>
        {Object.entries(parameters).map(([name, param]) => {
          const schema = (param.schema ?? {}) as Record<string, unknown>
          const paramType = schema.type as string | undefined
          const paramFormat = schema.format as string | undefined
          const paramEnum = schema.enum as unknown[] | undefined
          const constraintBadges = buildConstraints(schema)
          return (
            <div key={name} className={paramRowStyle}>
              <div className={paramHeaderStyle}>
                <span className={paramNameStyle}>{name}</span>
                {paramType && <pre className={typeBadgeStyle}>{paramType}</pre>}
              </div>
              {(paramFormat || constraintBadges.length > 0 || (paramEnum && paramEnum.length > 0)) && (
                <div className={paramConstraintsStyle}>
                  {paramFormat && <SchemaBadge variant="constraint">{paramFormat}</SchemaBadge>}
                  {constraintBadges.map((c) => (
                    <SchemaBadge key={c} variant="constraint">{c}</SchemaBadge>
                  ))}
                  {paramEnum && paramEnum.length > 0 && (
                    <SchemaBadge variant="enum">enum: {paramEnum.map(String).join(' | ')}</SchemaBadge>
                  )}
                </div>
              )}
              {param.description && <p className={paramDescStyle}>{param.description}</p>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const sectionStyle = css({
  marginBottom: '1.5rem',
})

const sectionTitleStyle = css({
  margin: '0 0 0.75rem',
  fontSize: 'var(--omnispec-font-size-md)',
  fontWeight: 700,
  color: 'var(--omnispec-fg-primary)',
  letterSpacing: '0.02em',
})

const paramListStyle = css({
  display: 'flex',
  flexDirection: 'column',
})

const paramRowStyle = css({
  padding: '0.75rem 0',
})

const paramHeaderStyle = css({
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  flexWrap: 'wrap',
})

const paramNameStyle = css({
  fontSize: 'var(--omnispec-font-size-sm)',
  fontWeight: 700,
  backgroundColor: 'transparent',
  padding: 0,
})

const typeBadgeStyle = css({
  fontSize: 'var(--omnispec-font-size-xs)',
  fontWeight: 400,
})

const paramDescStyle = css({
  margin: '0.25rem 0 0',
  fontSize: 'var(--omnispec-font-size-base)',
  color: 'var(--omnispec-fg-secondary)',
  lineHeight: 1.5,
})

const paramConstraintsStyle = css({
  display: 'flex',
  flexWrap: 'wrap',
  gap: '0.375rem',
  marginTop: '0.375rem',
})
