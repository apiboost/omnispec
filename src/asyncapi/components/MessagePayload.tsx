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
import { SchemaTree } from '@core/components/SchemaViewer/SchemaTree'
import { schemaToNodes, generateExample } from '@core/components/SchemaViewer/schema-utils'
import { CodeBlock } from '@core/components/CodeBlock/CodeBlock'
import { Tabs } from '@core/components/common/Tabs'
import { Icon } from '@core/components/common/Icon'
import { ExampleSelector, type NamedExample } from '@core/components/common/ExampleSelector'
import type { AsyncApiMessage } from '@asyncapi/types/asyncapi.types'
import { avroToJsonSchema, detectSchemaFormat } from '@asyncapi/schema-formats'
import { ExternalDocsLink } from '@asyncapi/components/ExternalDocsLink'
import { TagChips } from '@asyncapi/components/TagChips'

/**
 * Renders a message payload as Schema + Example tabs. Avro payloads are
 * normalized to a JSON-Schema field tree first (via `schemaFormat`) so they show
 * real fields instead of the bare wrapper word; an unresolvable `$ref` payload
 * shows a visible notice. Shared by ChannelDetail and the component Messages
 * section so both get identical, format-aware rendering.
 */
export function MessagePayload({ message, idx }: { message: AsyncApiMessage; idx: string | number }) {
  const rawPayload = message.payload as Record<string, unknown> | undefined

  return (
    <>
      {message.tags && message.tags.length > 0 && <TagChips tags={message.tags} />}
      {/* Which message traits were applied, in applied order (compact chips). */}
      {message.appliedTraits && message.appliedTraits.length > 0 && (
        <div className={traitsRowStyle}>
          <span className={traitsLabelStyle}>Traits:</span>
          {message.appliedTraits.map((trait, i) => (
            <code key={`${trait}-${i}`} className={traitChipStyle}>{trait}</code>
          ))}
        </div>
      )}
      {message.externalDocs && (
        <div className={externalDocsStyle}>
          <ExternalDocsLink
            externalDocs={message.externalDocs}
            context={message.name ?? message.title ?? 'message'}
          />
        </div>
      )}
      {message.schemaFormat && (
        <span className={schemaFormatBadgeStyle}>{message.schemaFormat}</span>
      )}
      {rawPayload && <PayloadBody rawPayload={rawPayload} schemaFormat={message.schemaFormat} message={message} idx={idx} />}
    </>
  )
}

function PayloadBody({
  rawPayload,
  schemaFormat,
  message,
  idx,
}: {
  rawPayload: Record<string, unknown>
  schemaFormat?: string
  message: AsyncApiMessage
  idx: string | number
}) {
  // An unresolvable $ref survives resolution as a bare `{ $ref }` — surface it
  // rather than rendering an empty/misleading schema.
  if (typeof rawPayload.$ref === 'string') {
    return (
      <div className={unresolvedRefStyle} role="alert">
        <Icon name="warning" size="0.875rem" />
        <span>Unresolved reference: <code className={unresolvedRefCodeStyle}>{rawPayload.$ref}</code></span>
      </div>
    )
  }

  const format = detectSchemaFormat(schemaFormat)

  // Protobuf: full `.proto` field-tree parsing is a Pro capability; the free core
  // surfaces the `.proto` source cleanly in a code block (inside a tab affordance
  // matching JSON/Avro payloads) rather than collapsing it to the bare word "any"
  // or dumping a JSON-escaped one-line string. A string payload is the raw
  // `.proto` source and renders verbatim; a structured object is pretty-printed.
  if (format === 'protobuf') {
    const isSource = typeof rawPayload === 'string'
    const code = isSource ? (rawPayload as unknown as string) : JSON.stringify(rawPayload, null, 2)
    return (
      <Tabs
        tabs={[
          {
            id: `schema-${idx}`,
            label: 'Payload Schema',
            content: (
              <div>
                <CodeBlock code={code} language={isSource ? 'text' : 'json'} />
                <p className={proNoteStyle}>Full Protobuf schema rendering is available in Pro.</p>
              </div>
            ),
          },
        ]}
      />
    )
  }

  const schema = format === 'avro' ? avroToJsonSchema(rawPayload) : rawPayload

  return (
    <Tabs
      tabs={[
        {
          id: `schema-${idx}`,
          label: 'Payload Schema',
          content: <SchemaTree nodes={schemaToNodes(schema)} />,
        },
        {
          id: `example-${idx}`,
          label: 'Example',
          content: <MessageExample message={message} schema={schema} />,
        },
      ]}
    />
  )
}

/**
 * Named examples carried by the payload *schema* itself (as opposed to the
 * message object's `examples`). Covers the three shapes seen in the wild: a
 * singular `example`, a JSON-Schema `examples` array, and an OpenAPI-style named
 * `examples` map (whose entries may be a raw value or a `{ summary, value }`).
 * Previously these were ignored and the Example tab synthesized a placeholder
 * from the schema types instead of showing the author's actual example.
 */
function schemaExamples(schema?: Record<string, unknown>): NamedExample[] {
  if (!schema) return []
  if (schema.example !== undefined) return [{ name: 'default', value: schema.example }]
  const ex = schema.examples
  if (Array.isArray(ex)) {
    return ex.map((value, i) => ({ name: `example ${i + 1}`, value }))
  }
  if (ex && typeof ex === 'object') {
    return Object.entries(ex as Record<string, unknown>).map(([name, value]) => {
      if (value && typeof value === 'object' && 'value' in (value as object)) {
        const v = value as { summary?: string; value: unknown }
        return { name, summary: v.summary, value: v.value }
      }
      return { name, value }
    })
  }
  return []
}

/**
 * The Example tab. Prefers the message's declared `examples`, then any example
 * carried by the payload schema itself (`payload.example` / `payload.examples`),
 * each with a selector when several are named; falls back to synthesizing one
 * from the payload schema only when no example is declared anywhere.
 */
function MessageExample({ message, schema }: { message: AsyncApiMessage; schema?: Record<string, unknown> }) {
  const messageExamples: NamedExample[] = (message.examples ?? [])
    .filter((ex) => ex.payload !== undefined)
    .map((ex, i) => ({
      name: ex.name ?? `example ${i + 1}`,
      summary: ex.summary,
      value: ex.payload,
    }))

  const named: NamedExample[] = messageExamples.length > 0 ? messageExamples : schemaExamples(schema)

  const [selectedName, setSelectedName] = useState(named[0]?.name ?? '')
  const active = named.find((ex) => ex.name === selectedName) ?? named[0]

  const exampleSchema = schema ?? (message.payload as Record<string, unknown> | undefined)
  const code = active?.value !== undefined
    ? JSON.stringify(active.value, null, 2)
    : exampleSchema
      ? JSON.stringify(generateExample(exampleSchema), null, 2)
      : '{}'

  return (
    <>
      <ExampleSelector examples={named} selectedName={selectedName || (named[0]?.name ?? '')} onSelect={setSelectedName} />
      <CodeBlock code={code} language="json" />
    </>
  )
}

const externalDocsStyle = css({
  marginBottom: '0.5rem',
})

const traitsRowStyle = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '0.375rem',
  marginBottom: '0.5rem',
})

const traitsLabelStyle = css({
  fontSize: 'var(--omnispec-font-size-xs)',
  fontWeight: 700,
  color: 'var(--omnispec-fg-muted)',
})

const traitChipStyle = css({
  fontFamily: 'var(--omnispec-font-mono)',
  fontSize: 'var(--omnispec-font-size-xxs)',
  color: 'var(--omnispec-fg-secondary)',
  backgroundColor: 'var(--omnispec-bg-tertiary)',
  padding: '0.0625rem 0.375rem',
  borderRadius: 'var(--omnispec-border-radius)',
})

const schemaFormatBadgeStyle = css({
  display: 'inline-block',
  fontFamily: 'var(--omnispec-font-mono)',
  fontSize: 'var(--omnispec-font-size-xxs)',
  color: 'var(--omnispec-fg-secondary)',
  backgroundColor: 'var(--omnispec-bg-tertiary)',
  padding: '0.0625rem 0.375rem',
  borderRadius: 'var(--omnispec-border-radius)',
  marginBottom: '0.5rem',
})

const proNoteStyle = css({
  margin: '0.375rem 0 0',
  fontSize: 'var(--omnispec-font-size-xxs)',
  color: 'var(--omnispec-fg-muted)',
  fontStyle: 'italic',
})

const unresolvedRefStyle = css({
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  padding: '0.5rem 0.75rem',
  borderRadius: 'var(--omnispec-border-radius)',
  backgroundColor: 'color-mix(in srgb, var(--omnispec-color-warning) 12%, transparent)',
  color: 'var(--omnispec-color-warning)',
  fontSize: 'var(--omnispec-font-size-sm)',
})

const unresolvedRefCodeStyle = css({
  fontFamily: 'var(--omnispec-font-mono)',
  fontSize: 'var(--omnispec-font-size-xs)',
})
