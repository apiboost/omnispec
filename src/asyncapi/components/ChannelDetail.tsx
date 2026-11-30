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
import { mq } from '@core/styles/breakpoints'
import type { AsyncApiChannel } from '@asyncapi/types/asyncapi.types'
import { MarkdownRenderer } from '@core/components/MarkdownRenderer'
import { ExpandableCard } from '@core/components/common/ExpandableCard'
import { MethodBar } from '@core/components/common/MethodBar'
import { BindingsSection } from './BindingsSection'
import { SecurityRequirementBadges } from './SecurityRequirementBadges'
import { ExternalDocsLink } from '@asyncapi/components/ExternalDocsLink'
import { TagChips } from '@asyncapi/components/TagChips'
import { MessageView } from './MessageView'
import { OperationHeader } from './OperationHeader'
import { OperationMessages } from './OperationMessages'
import { ChannelParameters } from './ChannelParameters'
import { channelActionBadge } from '@asyncapi/components/channel-actions'
import { ReplyMeta } from '@asyncapi/components/ReplyMeta'

interface ChannelDetailProps {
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

export function ChannelDetail({ channel, id, expandAll, expandGeneration, onTagClick, activeTag, channelHref, onChannelNavigate }: ChannelDetailProps) {
  // Surface every distinct action the channel carries (a 2.x channel can declare
  // both publish and subscribe), not just the first operation's — the header
  // otherwise mislabels a pub+sub channel as publish-only.
  const headerBadge = channelActionBadge(channel)

  return (
    <ExpandableCard
      id={id}
      title={channel.address}
      rightLabel={`${channel.operations.length} ${channel.operations.length === 1 ? 'operation' : 'operations'}`}
      expandAll={expandAll}
      expandGeneration={expandGeneration}
    >
      {/* Method bar — matches OpenAPI MethodBar pattern */}
      <MethodBar label={headerBadge.label} path={channel.address} color={headerBadge.color} textColor={headerBadge.textColor} />

      {/* Body content */}
      <div className={bodyStyle}>
        {channel.description && (
          <div className={sectionStyle}>
            <MarkdownRenderer content={channel.description} />
          </div>
        )}

        {/* Channel's own tags (2.x and 3.x) — chips, each with its docs link */}
        {channel.tags && channel.tags.length > 0 && (
          <TagChips tags={channel.tags} onTagClick={onTagClick} activeTag={activeTag} />
        )}

        {/* Channel-level external documentation (3.x) */}
        {channel.externalDocs && (
          <div className={sectionStyle}>
            <ExternalDocsLink externalDocs={channel.externalDocs} context={channel.address} />
          </div>
        )}

        <ChannelParameters parameters={channel.parameters} />

        {/* Channel-level protocol bindings */}
        <BindingsSection bindings={channel.bindings} title="Channel Bindings" />

        {/* Operations */}
        {channel.operations.map((op, idx) => (
          <div key={idx} id={id ? `${id}-op-${idx}` : undefined} className={operationStyle}>
            <OperationHeader operation={op} />

            {op.tags && op.tags.length > 0 && (
              <TagChips tags={op.tags} onTagClick={onTagClick} activeTag={activeTag} />
            )}

            {op.description && (
              <div className={sectionStyle}>
                <MarkdownRenderer content={op.description} />
              </div>
            )}

            {op.externalDocs && (
              <div className={opExternalDocsStyle}>
                <ExternalDocsLink
                  externalDocs={op.externalDocs}
                  context={op.operationId ?? op.summary ?? 'operation'}
                />
              </div>
            )}

            <SecurityRequirementBadges requirements={op.securityRequirements ?? []} />

            <OperationMessages operation={op} idx={idx} />

            {op.reply && (op.reply.messages.length > 0 || op.reply.address || op.reply.channelName) && (
              <div className={replyStyle}>
                <h4 className={replyTitleStyle}>Reply</h4>
                <ReplyMeta reply={op.reply} channelHref={channelHref} onChannelNavigate={onChannelNavigate} />
                {op.reply.messages.map((replyMsg, i) => (
                  <MessageView key={i} message={replyMsg} idx={`${idx}-reply-${i}`} />
                ))}
              </div>
            )}

            <BindingsSection bindings={op.bindings} title="Operation Bindings" />
          </div>
        ))}
      </div>
    </ExpandableCard>
  )
}

// --- Styles matching OpenAPI OperationDetail ---

const bodyStyle = css({
  padding: '0.75rem 1rem',
  [mq.desktop]: {
    padding: '1rem 1.25rem',
  },
})

const sectionStyle = css({
  marginBottom: '1.5rem',
})

const operationStyle = css({
  padding: '0.75rem 0',
  borderTop: '1px solid var(--omnispec-border-color)',
})

const opExternalDocsStyle = css({
  marginBottom: '0.75rem',
})

const replyStyle = css({
  marginTop: '1rem',
  paddingLeft: '0.75rem',
  borderLeft: '0.125rem solid var(--omnispec-border-color)',
})

const replyTitleStyle = css({
  margin: '0 0 0.5rem',
  fontSize: 'var(--omnispec-font-size-md)',
  fontWeight: 700,
  color: 'var(--omnispec-fg-primary)',
  letterSpacing: '0.02em',
})
