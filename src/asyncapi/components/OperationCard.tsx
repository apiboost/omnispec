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
import { Icon } from '@core/components/common/Icon'
import type { AsyncApiChannel, AsyncApiOperation } from '@asyncapi/types/asyncapi.types'
import { ExpandableCard, type ExpandableCardBadge } from '@core/components/common/ExpandableCard'
import { ReferenceLayout } from '@core/components/Reference/ReferenceLayout'
import { OperationSchemaColumn, OperationSamplesColumn } from './ChannelReferenceDetail'
import { actionLabels, actionColors } from './channel-actions'

const UNASSIGNED = '__unassigned__'

interface OperationCardProps {
  operation: AsyncApiOperation
  /** The resolved channel this operation acts on (for parameters/bindings); absent when unresolved. */
  channel?: AsyncApiChannel
  id?: string
  displayMode: 'compact' | 'reference'
  expandAll?: boolean
  expandGeneration?: number
  onTagClick?: (tagName: string) => void
  activeTag?: string | null
  channelHref?: (channelName: string) => string | undefined
  onChannelNavigate?: (channelName: string) => void
  /** Switch to the channel-first view focused on this operation's channel. */
  onViewChannel?: (channelName: string) => void
}

/**
 * An operation rendered as a top-level card — the unit of the operation-first
 * view (the default for AsyncAPI 3.x, where operations are first-class and
 * reference their channel). The card header carries the action badge + any
 * x-badges; the body reuses the shared reference columns (operation metadata +
 * channel parameters as the schema column, messages + reply as the samples
 * column) so an operation renders identically whether browsed by channel or by
 * operation. A channel chip links to the channel definition in the channel view.
 */
export function OperationCard({
  operation,
  channel,
  id,
  displayMode,
  expandAll,
  expandGeneration,
  onTagClick,
  activeTag,
  channelHref,
  onChannelNavigate,
  onViewChannel,
}: OperationCardProps) {
  const action = operation.action
  const channelName = operation.channelName
  const channelAddress = operation.channelAddress
  const isUnassigned = !channelName || channelName === UNASSIGNED

  const title =
    operation.operationId ??
    operation.title ??
    `${actionLabels[action] ?? action.toUpperCase()} ${channelAddress ?? ''}`.trim()

  const badges: ExpandableCardBadge[] = [
    { name: actionLabels[action] ?? action.toUpperCase(), color: actionColors[action] ?? 'var(--omnispec-fg-muted)', position: 'before' },
    ...(operation.xBadges ?? []),
  ]

  // OperationSchemaColumn reads only channel.parameters + channel.bindings; a
  // stub stands in for an unresolved channel so params/bindings simply render empty.
  const effectiveChannel: AsyncApiChannel = channel ?? {
    name: channelName ?? '',
    address: channelAddress ?? '',
    operations: [],
  }

  const channelChip = isUnassigned ? (
    <span className={cx(chipStyle, chipUnresolvedStyle)}>
      <Icon name="warning" size="0.75rem" />
      Unresolved channel reference
    </span>
  ) : (
    <button
      type="button"
      className={chipStyle}
      onClick={() => onViewChannel?.(channelName!)}
      title={`View channel ${channelAddress ?? channelName} in the channel view`}
    >
      <Icon name="link" size="0.75rem" />
      Channel: <span className={chipAddressStyle}>{channelAddress ?? channelName}</span>
    </button>
  )

  const schema = (
    <OperationSchemaColumn
      channel={effectiveChannel}
      operation={operation}
      onTagClick={onTagClick}
      activeTag={activeTag}
    />
  )
  const samples = (
    <OperationSamplesColumn
      operation={operation}
      idx={id ?? operation.operationId ?? 'op'}
      channelHref={channelHref}
      onChannelNavigate={onChannelNavigate}
    />
  )

  return (
    <ExpandableCard
      id={id}
      title={title}
      rightLabel={!isUnassigned ? channelAddress : undefined}
      badges={badges}
      expandAll={expandAll}
      expandGeneration={expandGeneration}
    >
      <div className={chipRowStyle}>{channelChip}</div>
      {displayMode === 'reference' ? (
        <ReferenceLayout
          operationId={id ?? operation.operationId ?? 'op'}
          schema={<div className={refMobilePadStyle}>{schema}</div>}
          samples={<div className={refMobilePadStyle}>{samples}</div>}
          tryIt={
            <div className={cx(refMobilePadStyle, tryItNaStyle)}>
              Interactive testing is not available for AsyncAPI protocols.
            </div>
          }
        />
      ) : (
        <div className={compactBodyStyle}>
          {schema}
          {samples}
        </div>
      )}
    </ExpandableCard>
  )
}

// Reference columns sit in ReferenceLayout's mobile tab panel (no horizontal
// padding); pad them on mobile only (desktop columns pad themselves).
const refMobilePadStyle = css({
  paddingInline: '1rem',
  '@media (min-width: 1024px)': { paddingInline: 0 },
})

const compactBodyStyle = css({
  padding: '0 1rem 0.75rem',
})

const chipRowStyle = css({
  padding: '0.75rem 1rem 0',
})

const chipStyle = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.375rem',
  border: 'none',
  cursor: 'pointer',
  padding: '0.25rem 0.625rem',
  borderRadius: '0.625rem',
  backgroundColor: 'var(--omnispec-bg-tertiary)',
  color: 'var(--omnispec-fg-secondary)',
  fontSize: 'var(--omnispec-font-size-xs)',
  fontFamily: 'var(--omnispec-font-mono)',
  '&:hover': { color: 'var(--omnispec-fg-primary)' },
})

const chipAddressStyle = css({
  fontWeight: 700,
  color: 'var(--omnispec-fg-primary)',
})

const chipUnresolvedStyle = css({
  cursor: 'default',
  color: 'var(--omnispec-color-warning)',
  backgroundColor: 'color-mix(in srgb, var(--omnispec-color-warning) 12%, transparent)',
})

const tryItNaStyle = css({
  fontSize: 'var(--omnispec-font-size-sm)',
  color: 'var(--omnispec-fg-muted)',
  fontStyle: 'italic',
  padding: '0.5rem 0',
})
