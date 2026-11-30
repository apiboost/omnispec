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
import { mq } from '@core/styles/breakpoints'
import type { AsyncApiChannel, AsyncApiOperation } from '@asyncapi/types/asyncapi.types'
import { MarkdownRenderer } from '@core/components/MarkdownRenderer'
import { MethodBar } from '@core/components/common/MethodBar'
import { ExpandableCard } from '@core/components/common/ExpandableCard'
import { ReferenceLayout } from '@core/components/Reference/ReferenceLayout'
import { BindingsSection } from './BindingsSection'
import { SecurityRequirementBadges } from './SecurityRequirementBadges'
import { ExternalDocsLink } from '@asyncapi/components/ExternalDocsLink'
import { TagChips } from '@asyncapi/components/TagChips'
import { MessageView } from './MessageView'
import { OperationHeader } from './OperationHeader'
import { ChannelParameters } from './ChannelParameters'
import { channelActionBadge } from '@asyncapi/components/channel-actions'
import { ReplyMeta } from '@asyncapi/components/ReplyMeta'

interface ChannelReferenceDetailProps {
  channel: AsyncApiChannel
  id?: string
  expandAll?: boolean
  expandGeneration?: number
  /**
   * When provided, operation tag chips become buttons that invoke this with the
   * tag name (e.g. to filter the spec by tag). When absent, chips render static.
   */
  onTagClick?: (tagName: string) => void
  /** The active tag filter, forwarded to tag chips for their `aria-pressed` state. */
  activeTag?: string | null
  /** Resolves a channel name to an in-page href so a reply can link to its channel. */
  channelHref?: (channelName: string) => string | undefined
  /** Navigates to a channel's card by name (expands + scrolls, even on a same-hash click). */
  onChannelNavigate?: (channelName: string) => void
}

/**
 * Reference (three-panel) presentation of a channel — the AsyncAPI parallel to
 * the OpenAPI `displayMode: 'reference'` layout. Each operation renders in a
 * `ReferenceLayout`: the left column carries the operation detail (action,
 * description, parameters, security, bindings) and the right "Samples" column
 * carries the message payload schema + example (via the read-only
 * `MessagePayload`). AsyncAPI has no browser Try-It, so the Try-It slot is empty.
 *
 * Compact mode keeps using `ChannelDetail`; this wrapper is only mounted when
 * `displayMode === 'reference'`.
 */
export function ChannelReferenceDetail({ channel, id, expandAll, expandGeneration, onTagClick, activeTag, channelHref, onChannelNavigate }: ChannelReferenceDetailProps) {
  const headerBadge = channelActionBadge(channel)

  return (
    <ExpandableCard
      id={id}
      title={channel.address}
      rightLabel={`${channel.operations.length} ${channel.operations.length === 1 ? 'operation' : 'operations'}`}
      expandAll={expandAll}
      expandGeneration={expandGeneration}
    >
      <MethodBar label={headerBadge.label} path={channel.address} color={headerBadge.color} textColor={headerBadge.textColor} />

      {channel.description && (
        <div className={channelMetaStyle}>
          <MarkdownRenderer content={channel.description} />
        </div>
      )}
      {channel.externalDocs && (
        <div className={channelMetaStyle}>
          <ExternalDocsLink externalDocs={channel.externalDocs} context={channel.address} />
        </div>
      )}

      {channel.operations.map((op, idx) => (
        <div key={idx} id={id ? `${id}-op-${idx}` : undefined} className={operationWrapStyle}>
          <ReferenceLayout
            operationId={op.operationId ?? `${channel.name}-op-${idx}`}
            schema={
              <div className={refMobilePadStyle}>
                <OperationSchemaColumn
                  channel={channel}
                  operation={op}
                  onTagClick={onTagClick}
                  activeTag={activeTag}
                />
              </div>
            }
            samples={
              <div className={refMobilePadStyle}>
                <OperationSamplesColumn
                  operation={op}
                  idx={idx}
                  channelHref={channelHref}
                  onChannelNavigate={onChannelNavigate}
                />
              </div>
            }
            tryIt={<div className={cx(refMobilePadStyle, tryItNaStyle)}>Interactive testing is not available for AsyncAPI protocols.</div>}
          />
        </div>
      ))}
    </ExpandableCard>
  )
}

/**
 * Left "schema" column: the operation's metadata + channel parameters. Mirrors
 * the compact ChannelDetail body minus the inline message payload (which moves
 * to the samples column in reference mode). Exported so the operation-first
 * `OperationCard` can reuse it as its schema column.
 */
export function OperationSchemaColumn({
  channel,
  operation,
  onTagClick,
  activeTag,
}: {
  channel: AsyncApiChannel
  operation: AsyncApiOperation
  onTagClick?: (tagName: string) => void
  activeTag?: string | null
}) {
  return (
    <div>
      <OperationHeader operation={operation} />

      {operation.tags && operation.tags.length > 0 && (
        <TagChips tags={operation.tags} onTagClick={onTagClick} activeTag={activeTag} />
      )}

      {operation.description && (
        <div className={sectionStyle}>
          <MarkdownRenderer content={operation.description} />
        </div>
      )}

      {operation.externalDocs && (
        <div className={sectionStyle}>
          <ExternalDocsLink
            externalDocs={operation.externalDocs}
            context={operation.operationId ?? operation.summary ?? 'operation'}
          />
        </div>
      )}

      <ChannelParameters parameters={channel.parameters} />

      <SecurityRequirementBadges requirements={operation.securityRequirements ?? []} />

      <BindingsSection bindings={operation.bindings} title="Operation Bindings" />
      <BindingsSection bindings={channel.bindings} title="Channel Bindings" />
    </div>
  )
}

/**
 * Right "samples" column: the full message (payload schema + example,
 * correlationId, headers) for each message the operation carries, plus any reply
 * messages — via the shared `MessageView`. Exported so the operation-first
 * `OperationCard` can reuse it as its samples column.
 */
export function OperationSamplesColumn({ operation, idx, channelHref, onChannelNavigate }: { operation: AsyncApiOperation; idx: number | string; channelHref?: (channelName: string) => string | undefined; onChannelNavigate?: (channelName: string) => void }) {
  const messages = operation.messages ?? []
  const reply = operation.reply
  // Reply metadata (channel/address) is shown even when the reply carries no
  // messages — reference mode previously dropped the reply channel and address
  // that compact mode shows.
  const hasReply = !!(reply && (reply.messages.length > 0 || reply.address || reply.channelName))

  if (messages.length === 0 && !hasReply) {
    return <div className={emptySamplesStyle}>No message payload is defined for this operation.</div>
  }

  return (
    <div className={samplesColumnStyle}>
      {messages.map((message, i) => (
        <MessageView key={i} message={message} idx={`${idx}-msg-${i}`} />
      ))}

      {hasReply && reply && (
        <div className={replyStyle}>
          <h4 className={sectionTitleStyle}>Reply</h4>
          <ReplyMeta reply={reply} channelHref={channelHref} onChannelNavigate={onChannelNavigate} />
          {reply.messages.map((message, i) => (
            <MessageView key={i} message={message} idx={`${idx}-reply-${i}`} />
          ))}
        </div>
      )}
    </div>
  )
}

// --- Styles (mirrors ChannelDetail so both display modes look consistent) ---

const channelMetaStyle = css({
  padding: '0.75rem 1rem 0',
  [mq.desktop]: {
    padding: '1rem 1.25rem 0',
  },
})

// Reference columns sit inside ReferenceLayout's mobile tab panel, which has no
// horizontal padding (so desktop columns control their own). Add inline padding
// on mobile only so AsyncAPI content doesn't touch the card edge — scoped here
// rather than in the shared ReferenceLayout, which OpenAPI also uses.
const refMobilePadStyle = css({
  [mq.mobile]: { paddingInline: '1rem' },
})

const operationWrapStyle = css({
  borderTop: '1px solid var(--omnispec-border-color)',
})

const tryItNaStyle = css({
  fontSize: 'var(--omnispec-font-size-sm)',
  color: 'var(--omnispec-fg-muted)',
  fontStyle: 'italic',
  padding: '0.5rem 0',
})

const samplesColumnStyle = css({
  display: 'flex',
  flexDirection: 'column',
  gap: '1.5rem',
})

const emptySamplesStyle = css({
  fontSize: 'var(--omnispec-font-size-sm)',
  color: 'var(--omnispec-fg-muted)',
  fontStyle: 'italic',
})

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

const replyStyle = css({
  paddingLeft: '0.75rem',
  borderLeft: '0.125rem solid var(--omnispec-border-color)',
})
