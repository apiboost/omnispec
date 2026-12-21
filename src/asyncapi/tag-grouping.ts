/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import type { AsyncApiChannel, AsyncApiOperation, ParsedAsyncApiSpec } from './types/asyncapi.types'

export type TagMeta = NonNullable<ParsedAsyncApiSpec['tags']>[number]

interface BaseTagGroup {
  /** Tag metadata, or undefined for the synthetic "Untagged" bucket. */
  tag?: TagMeta
  /**
   * Stable, DOM/URL-safe identifier for keys and element ids. Derived from the
   * tag `name` (not the display label, which may contain spaces/punctuation and
   * is not unique). De-duplicated across groups.
   */
  id: string
  /** Display label for the group. */
  label: string
}

export interface TagGroup extends BaseTagGroup {
  channels: AsyncApiChannel[]
}

export interface OperationTagGroup extends BaseTagGroup {
  operations: AsyncApiOperation[]
}

export const UNTAGGED_LABEL = 'Untagged'

/** Slugify a tag name into a DOM/URL-safe id fragment. */
function slugify(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tag'
}

/**
 * The set of tag names a channel groups under: the channel's own (3.x) tags plus
 * every tag carried by its operations. A channel tagged only at the channel level
 * (untagged operations) still groups correctly.
 */
export function channelTagNames(channel: AsyncApiChannel): string[] {
  const names = new Set<string>()
  for (const tag of channel.tags ?? []) names.add(tag.name)
  for (const op of channel.operations) {
    for (const tag of op.tags ?? []) names.add(tag.name)
  }
  return Array.from(names)
}

/** The tag names an operation groups under (its own tags). */
export function operationTagNames(operation: AsyncApiOperation): string[] {
  return (operation.tags ?? []).map((t) => t.name)
}

/** True when at least one channel has a tag — i.e. grouping is meaningful. */
export function hasAnyTags(channels: AsyncApiChannel[]): boolean {
  return channels.some((ch) => channelTagNames(ch).length > 0)
}

/** True when at least one operation carries a tag. */
export function hasAnyOperationTags(operations: AsyncApiOperation[]): boolean {
  return operations.some((op) => operationTagNames(op).length > 0)
}

/**
 * Generic tag-grouping core shared by the channel-first and operation-first
 * views. An item with multiple tags appears under each of its tag groups; items
 * with no tags fall into a trailing "Untagged" group. Group order follows, in
 * priority:
 *   1. the `x-tagGroups` order (when provided) — so the main content matches the
 *      sidebar, which nests groups under their `x-tagGroups` parent;
 *   2. then the document's declared `tags` order;
 *   3. then any tags only found on items (alphabetical);
 *   4. then "Untagged" last.
 * Groups with no items are omitted.
 */
function groupByTag<T>(
  items: T[],
  tagNamesOf: (item: T) => string[],
  specTags: ParsedAsyncApiSpec['tags'],
  xTagGroups?: ParsedAsyncApiSpec['tagGroups'],
): Array<BaseTagGroup & { items: T[] }> {
  const byName = new Map<string, T[]>()
  const untagged: T[] = []

  for (const item of items) {
    const names = tagNamesOf(item)
    if (names.length === 0) {
      untagged.push(item)
      continue
    }
    for (const name of names) {
      const list = byName.get(name) ?? []
      list.push(item)
      byName.set(name, list)
    }
  }

  const xGrouped = (xTagGroups ?? []).flatMap((xg) => xg.tags).filter((name) => byName.has(name))
  const declared = (specTags ?? []).map((t) => t.name)
  const seen = new Set<string>(xGrouped)
  const declaredRemaining = declared.filter((name) => byName.has(name) && !seen.has(name))
  declaredRemaining.forEach((name) => seen.add(name))
  const operationOnly = Array.from(byName.keys())
    .filter((name) => !seen.has(name))
    .sort()
  // De-dup xGrouped (an x-tagGroup may list a tag more than once).
  const orderedNames = [...new Set([...xGrouped, ...declaredRemaining, ...operationOnly])]

  const tagMetaByName = new Map((specTags ?? []).map((t) => [t.name, t]))

  // Assign a unique, DOM-safe id per group derived from the tag name.
  const usedIds = new Set<string>()
  const uniqueId = (base: string): string => {
    let id = base
    let n = 2
    while (usedIds.has(id)) id = `${base}-${n++}`
    usedIds.add(id)
    return id
  }

  const groups: Array<BaseTagGroup & { items: T[] }> = orderedNames.map((name) => ({
    tag: tagMetaByName.get(name) ?? { name },
    id: uniqueId(slugify(name)),
    label: tagMetaByName.get(name)?.displayName ?? name,
    items: byName.get(name) ?? [],
  }))

  if (untagged.length > 0) {
    groups.push({ tag: undefined, id: uniqueId('untagged'), label: UNTAGGED_LABEL, items: untagged })
  }

  return groups
}

/**
 * Group channels by the tags they (or their operations) carry. See `groupByTag`
 * for ordering. The channel-first view's content + sidebar read this.
 */
export function groupChannelsByTag(
  channels: AsyncApiChannel[],
  specTags: ParsedAsyncApiSpec['tags'],
  xTagGroups?: ParsedAsyncApiSpec['tagGroups'],
): TagGroup[] {
  return groupByTag(channels, channelTagNames, specTags, xTagGroups).map(({ items, ...g }) => ({
    ...g,
    channels: items,
  }))
}

/**
 * Group operations by their own tags, for the operation-first view (the 3.x
 * default). Same ordering rules as `groupChannelsByTag`.
 */
export function groupOperationsByTag(
  operations: AsyncApiOperation[],
  specTags: ParsedAsyncApiSpec['tags'],
  xTagGroups?: ParsedAsyncApiSpec['tagGroups'],
): OperationTagGroup[] {
  return groupByTag(operations, operationTagNames, specTags, xTagGroups).map(({ items, ...g }) => ({
    ...g,
    operations: items,
  }))
}
