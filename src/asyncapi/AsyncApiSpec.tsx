/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { css, cx } from '@core/styles/css'
import type { BaseSpecProps } from '@core/types/common.types'
import { SpecType } from '@core/types/spec-detection.types'
import { ThemeProvider } from '@core/themes/ThemeProvider'
import { ConfigProvider } from '@core/context/ConfigContext'
import { ExpandProvider } from '@core/context/ExpandContext'
import { resolveSchemaStyle } from '@core/components/SchemaViewer/schema-style'
import { DocLayout } from '@core/components/Layout/DocLayout'
import { NavTree, findNavLabel } from '@core/components/Navigation/NavTree'
import type { NavItem } from '@core/components/Navigation/NavTree'
import { useScrollSpy, flattenNavItemIds } from '@core/hooks/useScrollSpy'
import { isSpecUrl } from '@core/hooks/useSpecFetcher'
import { useHashScroll, requestExpand } from '@core/hooks/useHashScroll'
import { SearchBar } from '@core/components/Navigation/SearchBar'
import { buildSidebar } from '@core/components/Navigation/buildSidebar'
import { LoadingScreen } from '@core/components/common/LoadingScreen'
import { ErrorMessage } from '@core/components/common/ErrorMessage'
import { ErrorBoundary } from '@core/components/common/ErrorBoundary'
import { SpecStatusScreen } from '@core/components/Layout/SpecStatusScreen'
import { loadingSlots } from '@core/components/Layout/loadingSlots'
import { SpecToolbar } from '@core/components/common/SpecToolbar'
import { Icon } from '@core/components/common/Icon'
import { resolveDownloadLink } from '@core/utils/resolve-download-link'
import { useAsyncApiSpec } from './hooks/useAsyncApiSpec'
import { AsyncOverview } from './components/AsyncOverview'
import { ServerList } from './components/ServerList'
import { ChannelDetail } from './components/ChannelDetail'
import { ChannelReferenceDetail } from './components/ChannelReferenceDetail'
import { OperationCard } from './components/OperationCard'
import { ActionLegend } from './components/ActionLegend'
import { ComponentsSection } from './components/ComponentsSection'
import { SecuritySchemesSection } from './components/SecuritySchemesSection'
import {
  groupChannelsByTag,
  groupOperationsByTag,
  hasAnyTags,
  hasAnyOperationTags,
} from './tag-grouping'
import type { AsyncApiChannel, AsyncApiOperation, ParsedAsyncApiSpec } from './types/asyncapi.types'
import { TagGroupHeader } from './components/TagGroupHeader'

export function AsyncApiSpec({
  spec,
  theme,
  layout = 'sidebar',
  sidebarPosition = 'left',
  defaultExpandOperations = false,
  displayMode,
  downloadLink,
  sidebarNav,
  slots = {},
  schemaStyle,
  pro,
  externalRefOrigins,
  urlParamPrefix = 'omnispec-',
  onSpecLoaded,
  className,
}: BaseSpecProps) {
  // The query param that carries the shareable tag filter. Namespaced by
  // `urlParamPrefix` (default `omnispec-`) so it can't collide with a host
  // page's own `?tag=`; set the prefix to `''` for a clean `?tag=`.
  const tagParam = `${urlParamPrefix}tag`
  const resolvedSchemaStyle = resolveSchemaStyle(schemaStyle, pro?.advancedSchemaStyles ?? false)
  // Match OpenApiSpec: `reference` switches to the three-panel layout; anything
  // else (including unset) stays compact single-column.
  const resolvedDisplayMode = displayMode ?? 'compact'
  const refOptions = useMemo(() => ({
    specUrl: isSpecUrl(spec) ? spec : undefined,
    externalRefOrigins,
  }), [spec, externalRefOrigins])
  const { data: parsedSpec, state } = useAsyncApiSpec(spec, refOptions)
  const [searchQuery, setSearchQuery] = useState('')
  const [allExpanded, setAllExpanded] = useState(defaultExpandOperations)
  const [expandGeneration, setExpandGeneration] = useState(0)
  // Content + sidebar grouping: by channel or by operation. AsyncAPI 3.x treats
  // operations as first-class (they reference channels), so the operation-first
  // view is the default for 3.x; 2.x (channel-centric) defaults to channel-first.
  // `null` means "not overridden" — the version default applies until the user
  // flips the toggle.
  const [navGroupingOverride, setNavGroupingOverride] = useState<'channel' | 'operation' | null>(null)
  const specIsV3 = parsedSpec ? parseInt(parsedSpec.specVersion.split('.')[0], 10) >= 3 : false
  const navGrouping: 'channel' | 'operation' = navGroupingOverride ?? (specIsV3 ? 'operation' : 'channel')
  // Pending channel to scroll to after switching from operation-first to the
  // channel view (via an operation card's channel chip).
  const pendingChannelNav = useRef<string | null>(null)

  // When a tag chip is clicked it drives the same search filter, but we also
  // track which tag is active so the filter can be shown as a dismissible
  // indicator and toggled off by re-clicking the active chip.
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null)

  const handleToggleExpand = useCallback(() => {
    setAllExpanded((prev) => !prev)
    setExpandGeneration((prev) => prev + 1)
  }, [])

  // Clicking a tag chip filters to that tag; clicking the already-active tag
  // toggles the filter back off (so there's always a way to clear it).
  const handleTagFilter = useCallback((tagName: string) => {
    setActiveTagFilter((prev) => {
      const next = prev === tagName ? null : tagName
      setSearchQuery(next ?? '')
      writeTagParam(tagParam, next)
      return next
    })
  }, [tagParam])

  // Typing in the filter box is an independent search — it supersedes (and
  // clears) any active tag filter so the indicator never lies about why the
  // list is filtered.
  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query)
    setActiveTagFilter(null)
    writeTagParam(tagParam, null)
  }, [tagParam])

  const clearTagFilter = useCallback(() => {
    setActiveTagFilter(null)
    setSearchQuery('')
    writeTagParam(tagParam, null)
  }, [tagParam])

  // The tag names the spec actually declares (document tags + channel/operation
  // tags). A tag supplied in the URL is only honored if it's one of these, so an
  // stray host-page value in the (possibly shared) tag param can't trigger a
  // blind search.
  const availableTags = useMemo(() => {
    const names = new Set<string>()
    for (const tag of parsedSpec?.tags ?? []) names.add(tag.name)
    for (const ch of parsedSpec?.channels ?? []) {
      for (const tag of ch.tags ?? []) names.add(tag.name)
      for (const op of ch.operations) for (const t of op.tags ?? []) names.add(t.name)
    }
    return names
  }, [parsedSpec])

  // Apply a tag filter supplied in the URL once the spec has loaded. Done in an
  // effect (not a useState initializer) so the server and first client render
  // match — reading the URL during render would hydrate-mismatch on SSR hosts.
  const didInitFromUrl = useRef(false)
  useEffect(() => {
    if (didInitFromUrl.current || !parsedSpec) return
    didInitFromUrl.current = true
    const urlTag = readTagParam(tagParam)
    if (urlTag && availableTags.has(urlTag)) {
      setActiveTagFilter(urlTag)
      setSearchQuery(urlTag)
    }
  }, [parsedSpec, availableTags, tagParam])

  useMemo(() => {
    if (parsedSpec && onSpecLoaded) {
      const major = parseInt(parsedSpec.specVersion.split('.')[0], 10)
      onSpecLoaded({
        title: parsedSpec.title,
        version: parsedSpec.version,
        type: major >= 3 ? SpecType.ASYNCAPI_3 : SpecType.ASYNCAPI_2,
      })
    }
  }, [parsedSpec, onSpecLoaded])

  const filteredChannels = useMemo(() => {
    if (!parsedSpec || !searchQuery.trim()) return parsedSpec?.channels ?? []

    const q = searchQuery.toLowerCase()
    return parsedSpec.channels.filter((ch) =>
      ch.address.toLowerCase().includes(q) ||
      ch.description?.toLowerCase().includes(q) ||
      ch.operations.some((op) => operationMatchesQuery(op, q)),
    )
  }, [parsedSpec, searchQuery])

  // The operation-first spine, filtered by the same search. An operation matches
  // on its id/title/summary/description, its tags, its channel's address, or any
  // of its message names/titles.
  const filteredOperations = useMemo(() => {
    if (!parsedSpec) return []
    if (!searchQuery.trim()) return parsedSpec.operations
    const q = searchQuery.toLowerCase()
    return parsedSpec.operations.filter(
      (op) => operationMatchesQuery(op, q) || op.channelAddress?.toLowerCase().includes(q),
    )
  }, [parsedSpec, searchQuery])

  // Group channels by tag when any channel is tagged; otherwise keep a flat list.
  const grouped = useMemo(() => hasAnyTags(filteredChannels), [filteredChannels])
  const tagGroups = useMemo(
    () => (grouped ? groupChannelsByTag(filteredChannels, parsedSpec?.tags, parsedSpec?.tagGroups) : []),
    [grouped, filteredChannels, parsedSpec],
  )

  // Operation-first grouping, mirroring the channel-first one.
  const operationGrouped = useMemo(() => hasAnyOperationTags(filteredOperations), [filteredOperations])
  const operationTagGroups = useMemo(
    () => (operationGrouped ? groupOperationsByTag(filteredOperations, parsedSpec?.tags, parsedSpec?.tagGroups) : []),
    [operationGrouped, filteredOperations, parsedSpec],
  )

  // Resolve an operation's channel (for the operation card's parameters/bindings).
  const channelByName = useMemo(() => {
    const map = new Map<string, AsyncApiChannel>()
    for (const ch of parsedSpec?.channels ?? []) map.set(ch.name, ch)
    return map
  }, [parsedSpec])

  // A stable index per operation, used to build unique, consistent DOM ids for
  // both the operation cards and the sidebar entries that target them.
  const opIndex = useMemo(() => {
    const map = new Map<AsyncApiOperation, number>()
    filteredOperations.forEach((op, i) => map.set(op, i))
    return map
  }, [filteredOperations])
  const operationContentId = useCallback(
    (groupId: string | null, op: AsyncApiOperation) => `${groupId ? `${groupId}-` : ''}op-${opIndex.get(op) ?? 0}`,
    [opIndex],
  )
  // The nav/scroll-spy anchor for each operation: its first-rendered card (an
  // operation with multiple tags appears under each group; nav targets the first).
  const operationNavId = useMemo(() => {
    const map = new Map<AsyncApiOperation, string>()
    if (operationGrouped) {
      for (const group of operationTagGroups) {
        for (const op of group.operations) if (!map.has(op)) map.set(op, operationContentId(group.id, op))
      }
    } else {
      for (const op of filteredOperations) map.set(op, operationContentId(null, op))
    }
    return map
  }, [operationGrouped, operationTagGroups, filteredOperations, operationContentId])

  // The DOM id of each channel's first rendered card. In tag-grouped content a
  // channel can appear under several tag groups; operation-mode nav targets the
  // first occurrence so a single stable anchor always exists.
  const channelDomId = useMemo(() => {
    const map = new Map<string, string>()
    if (grouped) {
      for (const group of tagGroups) {
        for (const ch of group.channels) {
          if (!map.has(ch.name)) map.set(ch.name, `${group.id}-channel-${ch.name}`)
        }
      }
    } else {
      for (const ch of filteredChannels) map.set(ch.name, `channel-${ch.name}`)
    }
    return map
  }, [grouped, tagGroups, filteredChannels])

  // A lookup from a nested operation-block anchor back to its channel card, so a
  // link targeting an operation inside a (collapsed) channel card can expand the
  // card before scrolling.
  const opToCard = useMemo(() => {
    const map = new Map<string, string>()
    for (const ch of filteredChannels) {
      const card = channelDomId.get(ch.name) ?? `channel-${ch.name}`
      ch.operations.forEach((_, idx) => map.set(`${card}-op-${idx}`, card))
    }
    return map
  }, [filteredChannels, channelDomId])

  // Resolve a channel name to its card's in-page anchor so a reply can link to
  // the channel it replies on (the target card expands + scrolls via useHashScroll).
  const channelHref = useCallback(
    (channelName: string) => {
      const domId = channelDomId.get(channelName)
      return domId ? `#${domId}` : undefined
    },
    [channelDomId],
  )

  const hasOperations = useMemo(
    () => (parsedSpec?.operations.length ?? 0) > 0,
    [parsedSpec],
  )

  // Operations referencing a channel that isn't defined (including documents
  // with zero channels) are collected by the parser under a synthetic
  // "__unassigned__" group. Surface an always-visible notice so they never
  // disappear silently behind a collapsed card.
  const unassignedOpCount = useMemo(
    () =>
      parsedSpec?.channels
        .filter((ch) => ch.name === '__unassigned__')
        .reduce((sum, ch) => sum + ch.operations.length, 0) ?? 0,
    [parsedSpec],
  )

  const navItems: NavItem[] = useMemo(() => {
    if (!parsedSpec) return []

    const actionLabel = (action: string) => action.toUpperCase()
    const actionColor = (action: string) =>
      action === 'subscribe' || action === 'receive'
        ? 'var(--omnispec-color-subscribe)'
        : 'var(--omnispec-color-publish)'

    const channelNavItem = (ch: typeof filteredChannels[number], idPrefix: string): NavItem => {
      // Dedupe actions so a channel with two same-action operations shows one
      // badge (e.g. `RECEIVE`, not `RECEIVE/RECEIVE`).
      const uniqueActions = [...new Set(ch.operations.map((op) => actionLabel(op.action)))]
      return {
        id: `${idPrefix}channel-${ch.name}`,
        label: ch.address,
        badge: uniqueActions.join('/') || undefined,
        badgeColor: actionColor(ch.operations[0]?.action ?? ''),
      }
    }

    // Operation-first index: one entry per operation, whose id is the operation
    // card's real DOM anchor so scroll-spy can highlight it.
    const operationNavItem = (op: AsyncApiOperation): NavItem => ({
      id: operationNavId.get(op) ?? operationContentId(null, op),
      label: op.operationId ?? op.title ?? op.summary ?? `${actionLabel(op.action)} ${op.channelAddress ?? ''}`.trim(),
      badge: actionLabel(op.action),
      badgeColor: actionColor(op.action),
    })

    const operationTagGroupNavItem = (group: typeof operationTagGroups[number]): NavItem => ({
      id: `optaggroup-${group.id}`,
      label: group.label,
      badge: String(group.operations.length),
      children: group.operations.map(operationNavItem),
    })

    const tagGroupNavItem = (group: typeof tagGroups[number]): NavItem => ({
      id: `taggroup-${group.id}`,
      label: group.label,
      badge: String(group.channels.length),
      children: group.channels.map((ch) => channelNavItem(ch, `${group.id}-`)),
    })

    // Channel/operation mode: flat tags, or — when x-tagGroups is present — tag
    // groups nested under their x-tagGroup, matching OpenApiSpec.
    const channelChildren: NavItem[] = navGrouping === 'operation'
      ? operationGrouped
        ? nestByTagGroups(operationTagGroups, parsedSpec.tagGroups, operationTagGroupNavItem)
        : filteredOperations.map(operationNavItem)
      : grouped
        ? nestByTagGroups(tagGroups, parsedSpec.tagGroups, tagGroupNavItem)
        : filteredChannels.map((ch) => channelNavItem(ch, ''))

    const items: NavItem[] = []

    if (parsedSpec.servers.length > 0) {
      items.push({ id: 'servers', label: 'Servers' })
    }

    // When a search filters every channel out, don't leave a bare empty
    // "Channels" parent — surface a non-navigating "No results" affordance
    // instead. If the spec genuinely has no channels, omit the
    // group entirely rather than show a misleading "No results".
    const searchedToEmpty = channelChildren.length === 0 && searchQuery.trim().length > 0
    const channelsChildren: NavItem[] = searchedToEmpty
      ? [{ id: 'channels-no-results', label: 'No results', className: noResultsNavStyle }]
      : channelChildren

    if (channelsChildren.length > 0) {
      items.push({
        id: 'channels',
        label: navGrouping === 'operation' ? 'Operations' : 'Channels',
        children: channelsChildren,
      })
    }

    if (Object.keys(parsedSpec.components.messages ?? {}).length > 0) {
      items.push({
        id: 'messages',
        label: 'Messages',
        children: Object.keys(parsedSpec.components.messages).map((name) => ({
          id: `message-${name}`,
          label: name,
        })),
      })
    }

    if (Object.keys(parsedSpec.components.schemas).length > 0) {
      items.push({
        id: 'schemas',
        label: 'Schemas',
        children: Object.keys(parsedSpec.components.schemas).map((name) => ({
          id: `schema-${name}`,
          label: name,
        })),
      })
    }

    if (Object.keys(parsedSpec.components.securitySchemes).length > 0) {
      items.push({ id: 'security', label: 'Security Schemes' })
    }

    return items
  }, [parsedSpec, grouped, tagGroups, filteredChannels, navGrouping, operationGrouped, operationTagGroups, filteredOperations, operationNavId, operationContentId, searchQuery])

  const { navigateTo } = useHashScroll(filteredChannels.length)

  const handleNavSelect = useCallback((id: string) => {
    // Expand the target card before scrolling: a nested operation anchor expands
    // its parent channel card; an operation/channel card id expands itself.
    const cardId = opToCard.get(id)
    requestExpand(cardId ?? id)
    navigateTo(id)
  }, [navigateTo, opToCard])

  // Navigate to a channel's card by name (reply → channel links). Routes through
  // navigateTo so it also works when the URL hash already matches the target — a
  // plain anchor wouldn't fire `hashchange` in that case, leaving a collapsed
  // card unexpanded.
  const onChannelNavigate = useCallback((channelName: string) => {
    const domId = channelDomId.get(channelName)
    if (domId) navigateTo(domId)
  }, [channelDomId, navigateTo])

  // An operation card's channel chip switches to the channel-first view and
  // scrolls to that channel's card once it renders (the channel card only exists
  // in channel mode, so the scroll is deferred to the post-switch effect below).
  const onViewChannel = useCallback((channelName: string) => {
    setNavGroupingOverride('channel')
    pendingChannelNav.current = channelName
  }, [])
  useEffect(() => {
    if (navGrouping !== 'channel' || !pendingChannelNav.current) return
    const name = pendingChannelNav.current
    pendingChannelNav.current = null
    const domId = channelDomId.get(name)
    if (domId) navigateTo(domId)
  }, [navGrouping, channelDomId, navigateTo])

  // Highlight the sidebar entry for the channel/section currently in view.
  const navSectionIds = useMemo(() => flattenNavItemIds(navItems), [navItems])
  const activeSection = useScrollSpy(navSectionIds)

  // Loading renders in the same themed layout shell as the error state, so
  // host theme overrides apply (no default light flash) and the sidebar, its
  // host slots and the mobile nav bar are in place before the spec arrives.
  if (state.status === 'loading') {
    return (
      <SpecStatusScreen
        theme={theme}
        layout={layout}
        sidebarPosition={sidebarPosition}
        slots={loadingSlots(slots)}
        sidebarNav={sidebarNav}
        premiumThemingEnabled={pro?.premiumThemingEnabled ?? false}
        className={`omnispec-asyncapi ${className ?? ''}`}
      >
        <LoadingScreen />
      </SpecStatusScreen>
    )
  }

  if (state.status === 'error') {
    return (
      <SpecStatusScreen
        theme={theme}
        layout={layout}
        sidebarPosition={sidebarPosition}
        slots={slots}
        sidebarNav={sidebarNav}
        premiumThemingEnabled={pro?.premiumThemingEnabled ?? false}
        className={`omnispec-asyncapi ${className ?? ''}`}
      >
        <ErrorMessage title="Failed to load specification" message={state.error} />
      </SpecStatusScreen>
    )
  }

  if (!parsedSpec) return null

  const specNav = (
    <>
      <SearchBar
        placeholder={navGrouping === 'operation' ? 'Filter operations...' : 'Filter channels...'}
        onSearch={handleSearch}
        value={searchQuery}
      />
      {activeTagFilter && (
        <div className={activeFilterStyle}>
          <span className={activeFilterLabelStyle}>Filtered by tag:</span>
          <span className={activeFilterTagStyle}>{activeTagFilter}</span>
          <button
            type="button"
            className={activeFilterClearStyle}
            onClick={clearTagFilter}
            aria-label={`Clear tag filter: ${activeTagFilter}`}
          >
            Clear
            <Icon name="xmark" size="0.75rem" strokeWidth={2.5} />
          </button>
        </div>
      )}
      {hasOperations && (
        <div className={groupToggleStyle} role="group" aria-label="Sidebar grouping">
          <span className={groupToggleLabelStyle}>Group by</span>
          <div className={groupToggleButtonsStyle}>
            <button
              type="button"
              className={cx(groupToggleButtonStyle, navGrouping === 'channel' && groupToggleActiveStyle)}
              aria-pressed={navGrouping === 'channel'}
              aria-label="Group by channel"
              onClick={() => setNavGroupingOverride('channel')}
            >
              Channel
            </button>
            <button
              type="button"
              className={cx(groupToggleButtonStyle, navGrouping === 'operation' && groupToggleActiveStyle)}
              aria-pressed={navGrouping === 'operation'}
              aria-label="Group by operation"
              onClick={() => setNavGroupingOverride('operation')}
            >
              Operation
            </button>
          </div>
        </div>
      )}
      <NavTree
        items={navItems}
        activeId={activeSection}
        onSelect={handleNavSelect}
      />
    </>
  )

  const sidebar = buildSidebar(sidebarNav, specNav)
  const breadcrumbs = [
    ...(slots.breadcrumbs ?? []),
    parsedSpec.title,
    findNavLabel(navItems, activeSection),
  ]
  const resolvedDownloadLink = resolveDownloadLink(downloadLink, spec)

  return (
    <ConfigProvider config={{ allowTryIt: false, layout, sidebarPosition, defaultExpandOperations, displayMode: resolvedDisplayMode, schemaStyle: resolvedSchemaStyle, slots, proRenderers: pro?.renderers ?? new Map(), premiumThemingEnabled: pro?.premiumThemingEnabled ?? false }}>
      <ExpandProvider expandAll={allExpanded} expandGeneration={expandGeneration}>
        <ThemeProvider theme={theme}>
          <div className={`omnispec-asyncapi ${className ?? ''}`}>
            <ErrorBoundary title="Failed to render this API reference">
              <DocLayout
                layout={layout}
                sidebarPosition={sidebarPosition}
                sidebar={sidebar}
                sidebarHeader={slots.sidebarHeader}
                sidebarFooter={slots.sidebarFooter}
                header={slots.header}
                contentHeader={slots.contentHeader}
                footer={slots.footer}
                breadcrumbs={breadcrumbs}
              >
                <SpecToolbar
                  overview={<AsyncOverview spec={parsedSpec} />}
                  expandLabel={navGrouping === 'operation' ? 'operations' : 'channels'}
                  allExpanded={allExpanded}
                  onToggleExpand={handleToggleExpand}
                  downloadLink={resolvedDownloadLink}
                />

                <div id="servers">
                  <ServerList servers={parsedSpec.servers} />
                </div>

                <div id="channels">
                  <h2 className={css({ margin: '0 0 1rem', fontSize: 'var(--omnispec-h2-font-size)', fontWeight: 'var(--omnispec-h2-font-weight)', color: 'var(--omnispec-h2-color)' })}>
                    {navGrouping === 'operation' ? 'Operations' : 'Channels'}
                  </h2>
                  {hasOperations && <ActionLegend specVersion={parsedSpec.specVersion} />}
                  {unassignedOpCount > 0 && (
                    <p className={unassignedNoticeStyle} role="alert">
                      {`Unresolved reference: ${unassignedOpCount} ${unassignedOpCount === 1 ? 'operation references' : 'operations reference'} an undefined channel. ${unassignedOpCount === 1 ? 'It is' : 'They are'} kept (marked "unresolved channel") rather than dropped.`}
                    </p>
                  )}
                  {navGrouping === 'operation' ? (
                    filteredOperations.length === 0 ? (
                      <p className={emptyStateStyle}>
                        {parsedSpec.operations.length === 0
                          ? 'No operations are defined for this API.'
                          : 'No operations match your filter.'}
                      </p>
                    ) : operationGrouped ? (
                      operationTagGroups.map((group) => (
                        <section key={group.id} id={`optaggroup-${group.id}`} className={tagSectionStyle}>
                          <TagGroupHeader group={group} count={group.operations.length} />
                          {group.operations.map((op) => (
                            <OperationCard
                              key={operationContentId(group.id, op)}
                              id={operationContentId(group.id, op)}
                              operation={op}
                              channel={op.channelName ? channelByName.get(op.channelName) : undefined}
                              displayMode={resolvedDisplayMode}
                              expandAll={allExpanded}
                              expandGeneration={expandGeneration}
                              onTagClick={handleTagFilter}
                              activeTag={activeTagFilter}
                              channelHref={channelHref}
                              onChannelNavigate={onChannelNavigate}
                              onViewChannel={onViewChannel}
                            />
                          ))}
                        </section>
                      ))
                    ) : (
                      filteredOperations.map((op) => (
                        <OperationCard
                          key={operationContentId(null, op)}
                          id={operationContentId(null, op)}
                          operation={op}
                          channel={op.channelName ? channelByName.get(op.channelName) : undefined}
                          displayMode={resolvedDisplayMode}
                          expandAll={allExpanded}
                          expandGeneration={expandGeneration}
                          onTagClick={handleTagFilter}
                          activeTag={activeTagFilter}
                          channelHref={channelHref}
                          onChannelNavigate={onChannelNavigate}
                          onViewChannel={onViewChannel}
                        />
                      ))
                    )
                  ) : filteredChannels.length === 0 ? (
                    <p className={emptyStateStyle}>
                      {parsedSpec.channels.length === 0
                        ? 'No channels are defined for this API.'
                        : 'No channels match your filter.'}
                    </p>
                  ) : grouped ? (
                    tagGroups.map((group) => (
                      <section key={group.id} id={`taggroup-${group.id}`} className={tagSectionStyle}>
                        <TagGroupHeader group={group} count={group.channels.length} />
                        {group.channels.map((channel) => (
                          <ChannelCard
                            key={`${group.id}-${channel.name}`}
                            id={`${group.id}-channel-${channel.name}`}
                            channel={channel}
                            displayMode={resolvedDisplayMode}
                            expandAll={allExpanded}
                            expandGeneration={expandGeneration}
                            onTagClick={handleTagFilter}
                            activeTag={activeTagFilter}
                            channelHref={channelHref}
                            onChannelNavigate={onChannelNavigate}
                          />
                        ))}
                      </section>
                    ))
                  ) : (
                    filteredChannels.map((channel) => (
                      <ChannelCard
                        key={channel.name}
                        id={`channel-${channel.name}`}
                        channel={channel}
                        displayMode={resolvedDisplayMode}
                        expandAll={allExpanded}
                        expandGeneration={expandGeneration}
                        onTagClick={handleTagFilter}
                        activeTag={activeTagFilter}
                        channelHref={channelHref}
                        onChannelNavigate={onChannelNavigate}
                      />
                    ))
                  )}
                </div>

                <ComponentsSection components={parsedSpec.components} />

                <SecuritySchemesSection securitySchemes={parsedSpec.components.securitySchemes} />
              </DocLayout>
            </ErrorBoundary>
          </div>
        </ThemeProvider>
      </ExpandProvider>
    </ConfigProvider>
  )
}

/**
 * Picks the channel renderer by display mode: the three-panel
 * `ChannelReferenceDetail` for `reference`, the compact single-column
 * `ChannelDetail` otherwise. Both accept the same props, so switching modes is a
 * pure presentation change — anchors, expand state, and tag-click wiring carry
 * over unchanged.
 */
function ChannelCard({
  channel,
  id,
  displayMode,
  expandAll,
  expandGeneration,
  onTagClick,
  activeTag,
  channelHref,
  onChannelNavigate,
}: {
  channel: ParsedAsyncApiSpec['channels'][number]
  id: string
  displayMode: 'compact' | 'reference'
  expandAll: boolean
  expandGeneration: number
  onTagClick: (tagName: string) => void
  activeTag: string | null
  channelHref: (channelName: string) => string | undefined
  onChannelNavigate: (channelName: string) => void
}) {
  const Renderer = displayMode === 'reference' ? ChannelReferenceDetail : ChannelDetail
  return (
    <Renderer
      id={id}
      channel={channel}
      expandAll={expandAll}
      expandGeneration={expandGeneration}
      onTagClick={onTagClick}
      activeTag={activeTag}
      channelHref={channelHref}
      onChannelNavigate={onChannelNavigate}
    />
  )
}

// The tag filter is mirrored to a query param (named by `urlParamPrefix` + `tag`,
// default `omnispec-tag`) so it can be shared or bookmarked without colliding
// with a host page's own `?tag=` (common in Drupal and other CMS hosts).

/**
 * Whether an operation matches a (lowercased) search query — on its id, title,
 * summary, description, tags, or any of its message names/titles. Shared by the
 * channel-first and operation-first filters so both search the same fields.
 */
function operationMatchesQuery(op: AsyncApiOperation, q: string): boolean {
  return (
    op.operationId?.toLowerCase().includes(q) === true ||
    op.title?.toLowerCase().includes(q) === true ||
    op.summary?.toLowerCase().includes(q) === true ||
    op.description?.toLowerCase().includes(q) === true ||
    (op.tags ?? []).some((t) => t.name.toLowerCase().includes(q)) ||
    (op.messages ?? []).some(
      (m) => m.name?.toLowerCase().includes(q) === true || m.title?.toLowerCase().includes(q) === true,
    )
  )
}

/** Read the active-tag filter from the URL query string, SSR-safe. */
function readTagParam(param: string): string | null {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get(param)
}

/** Write (or, when `tag` is null, remove) the tag filter in the URL, SSR-safe. */
function writeTagParam(param: string, tag: string | null): void {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search)
  if (params.get(param) === (tag ?? null)) return
  if (tag) params.set(param, tag)
  else params.delete(param)
  const query = params.toString()
  window.history.replaceState(
    window.history.state,
    '',
    `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
  )
}

/**
 * Nest tag-group nav items under their `x-tagGroups` parent when the spec
 * declares them (mirrors OpenApiSpec), falling back to a flat list otherwise.
 * Tag groups not referenced by any x-tagGroup (and the Untagged bucket) are
 * appended at the top level so nothing is hidden.
 */
function nestByTagGroups<T extends { tag?: { name: string } }>(
  groups: T[],
  xTagGroups: ParsedAsyncApiSpec['tagGroups'],
  toNav: (group: T) => NavItem,
): NavItem[] {
  if (!xTagGroups?.length) return groups.map(toNav)

  const byTagName = new Map<string, T>()
  for (const g of groups) if (g.tag?.name) byTagName.set(g.tag.name, g)

  const used = new Set<T>()
  const grouped: NavItem[] = xTagGroups
    .map((xg) => {
      const children = xg.tags
        .map((t) => byTagName.get(t))
        .filter((g): g is T => !!g)
      children.forEach((g) => used.add(g))
      return {
        id: `xtaggroup-${xg.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'group'}`,
        label: xg.name,
        children: children.map(toNav),
      }
    })
    .filter((item) => (item.children?.length ?? 0) > 0)

  const leftover = groups.filter((g) => !used.has(g)).map(toNav)
  return [...grouped, ...leftover]
}

const emptyStateStyle = css({
  fontSize: 'var(--omnispec-font-size-sm)',
  color: 'var(--omnispec-fg-muted)',
  fontStyle: 'italic',
})

const unassignedNoticeStyle = css({
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  padding: '0.625rem 0.875rem',
  marginBottom: '1rem',
  borderRadius: 'var(--omnispec-border-radius)',
  backgroundColor: 'color-mix(in srgb, var(--omnispec-color-warning) 12%, transparent)',
  color: 'var(--omnispec-color-warning)',
  fontSize: 'var(--omnispec-font-size-sm)',
})

const noResultsNavStyle = css({
  fontStyle: 'italic',
  color: 'var(--omnispec-fg-muted)',
  cursor: 'default',
})

const groupToggleStyle = css({
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  padding: '0.5rem 0.75rem 0.25rem',
  flexWrap: 'wrap',
})

const groupToggleLabelStyle = css({
  fontSize: 'var(--omnispec-font-size-xxs)',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--omnispec-fg-muted)',
})

const groupToggleButtonsStyle = css({
  display: 'inline-flex',
  borderRadius: 'var(--omnispec-border-radius)',
  backgroundColor: 'var(--omnispec-bg-tertiary)',
  padding: '0.125rem',
})

const groupToggleButtonStyle = css({
  border: 'none',
  background: 'transparent',
  color: 'var(--omnispec-fg-secondary)',
  fontSize: 'var(--omnispec-font-size-xs)',
  padding: '0.125rem 0.625rem',
  borderRadius: 'calc(var(--omnispec-border-radius) - 1px)',
  cursor: 'pointer',
})

const groupToggleActiveStyle = css({
  backgroundColor: 'var(--omnispec-bg-primary)',
  color: 'var(--omnispec-fg-primary)',
  fontWeight: 600,
  boxShadow: 'var(--omnispec-shadow-sm, 0 1px 0.125rem rgba(0,0,0,0.1))',
})

const tagSectionStyle = css({
  marginBottom: '2rem',
})

// Active tag-filter indicator, shown under the filter box so there's always a
// visible sign that (and why) the list is filtered, plus a way to clear it.
const activeFilterStyle = css({
  display: 'flex',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: '0.375rem',
  padding: '0 0.75rem 0.5rem',
})

const activeFilterLabelStyle = css({
  fontSize: 'var(--omnispec-font-size-xxs)',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--omnispec-fg-muted)',
})

const activeFilterTagStyle = css({
  fontFamily: 'var(--omnispec-font-mono)',
  fontSize: 'var(--omnispec-font-size-xs)',
  fontWeight: 500,
  color: 'var(--omnispec-fg-primary)',
  backgroundColor: 'var(--omnispec-bg-tertiary)',
  padding: '0.125rem 0.5rem',
  borderRadius: 'var(--omnispec-border-radius)',
})

const activeFilterClearStyle = css({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.1875rem',
  border: 'none',
  background: 'transparent',
  cursor: 'pointer',
  marginLeft: 'auto',
  padding: '0.125rem 0.25rem',
  borderRadius: 'var(--omnispec-border-radius)',
  fontSize: 'var(--omnispec-font-size-xxs)',
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: 'var(--omnispec-color-primary)',
  '&:hover': {
    backgroundColor: 'var(--omnispec-bg-tertiary)',
  },
})
