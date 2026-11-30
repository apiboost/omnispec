# CLAUDE.md — `src/asyncapi/`

AsyncAPI 2.x and 3.x renderer. Bundled in the **Free tier** alongside OpenAPI. The structural difference between 2.x (channel-centric) and 3.x (operations-as-first-class) is normalized by the parser into one model (never branch on version inside a component); the renderer then presents that model **channel-first or operation-first**, defaulting per version (see 2.x vs 3.x Normalization).

---

## Directory Map

```
asyncapi/
├── AsyncApiSpec.tsx          Main orchestrator (lazy-loaded by unified/OmniSpecRenderer)
├── AsyncApiSpec.stories.tsx
├── components/
│   ├── AsyncOverview.tsx     Title, description, contact, license, externalDocs
│   ├── ServerList.tsx        Servers: URL (with highlighted {variables}), protocol,
│   │                         variables (default/enum/description), security, bindings;
│   │                         a tab selector picks one server when several are defined
│   ├── ChannelDetail.tsx     Channel card (channel-first): params, operations, messages…
│   ├── ChannelReferenceDetail.tsx  Channel card in reference (3-panel) mode; exports the
│   │                         shared OperationSchemaColumn / OperationSamplesColumn
│   ├── OperationCard.tsx     Operation card (operation-first): top-level op + channel chip
│   ├── OperationHeader.tsx   Shared op header: action badge, x-badges, op id <h3>, summary
│   ├── OperationMessages.tsx Shared multi-message selector (oneOf / messages[])
│   ├── MessageView.tsx       Shared single message: contentType, payload, correlationId, headers
│   ├── ChannelParameters.tsx Shared channel-parameter list
│   ├── ActionLegend.tsx      Version-aware send/receive vs publish/subscribe perspective note
│   ├── BindingsSection.tsx   Generic protocol-binding renderer (all protocols)
│   ├── SecuritySchemesSection.tsx  components.securitySchemes (all scheme types)
│   ├── ComponentsSection.tsx Reusable component messages + schemas
│   ├── TagGroupHeader.tsx    Tag group header (name, description, externalDocs)
│   └── ProtocolBadge.tsx
├── tag-grouping.ts           Pure helper: group channels by tag (+ Untagged bucket)
├── schema-formats.ts         Avro → JSON-Schema conversion + schemaFormat detection
├── hooks/                    AsyncAPI-specific React hooks
├── parser/                   Parser + 2.x ↔ 3.x normalization, trait merge, $ref names
├── types/                    AsyncAPI TypeScript types
└── index.ts                  Barrel — public subpath export
```

---

## Path Alias

`@asyncapi/*` resolves to this directory.

---

## 2.x vs 3.x Normalization

AsyncAPI 3.x decoupled operations from channels — operations are now top-level entities that reference channels. The parser converts both shapes into a single internal model:

- 2.x `channels[name].publish/subscribe` → internal `operations[]` with `action: 'publish' | 'subscribe'` + `channelRef`
- 3.x `operations[name].action` + `channel: $ref` → internal `operations[]` with `action: 'send' | 'receive'` + `channelRef`
- **Document-level `tags` and `externalDocs` moved under `info` in 3.0** (2.x keeps them at the document root). The parser reads the version-correct location — `info.tags`/`info.externalDocs` for 3.x, falling back to the root — so root `externalDocs`, tag descriptions, and tag `externalDocs` render for 3.x the same as 2.x. (Reading only the root was the bug behind the 3.x metadata gaps.)

Components consume the normalized model. **Never branch on AsyncAPI version inside components** — push the normalization into the parser.

The internal action vocabulary deliberately keeps both 2.x and 3.x labels because they have different semantics: 2.x `publish`/`subscribe` are written from the **client's** point of view (`publish` = the application *receives*; `subscribe` = the application *sends*), while 3.x `send`/`receive` are from the **application's own** point of view (which is why 3.0 renamed them). The renderer surfaces them as badges and never reinterprets their direction.

The channel header `MethodBar` lists **every distinct action** a channel carries (e.g. `PUB / SUB`) so a channel with both publish and subscribe is not mislabelled as one-way; the per-operation badges stay per-action. The shared action label/colour maps and the `channelActionBadge` helper live in `components/channel-actions.ts` (used by both `ChannelDetail` and `ChannelReferenceDetail`). A channel that declares **no operations** has no action, so `MethodBar` renders **no badge at all** (just the path) rather than an empty coloured pill — the guard lives in the shared `MethodBar` (any empty `label` suppresses the badge).

The parser also exposes a flat `operations[]` (every operation, each with a `channelName`/`channelAddress` back-reference) so the renderer can present **either** spine. A **"Group by: Channel | Operation"** toggle (`AsyncApiSpec.tsx`) switches the **actual content + sidebar**, not just the nav labels. The default is **version-aware**: AsyncAPI 3.x (operations are first-class, referencing channels) defaults to the **operation-first** view; 2.x (channel-centric) defaults to channel-first. The user's toggle choice overrides the default (`navGroupingOverride`).

- **Channel-first** renders `ChannelCard` (`ChannelDetail`/`ChannelReferenceDetail`) with operations nested inside each channel.
- **Operation-first** renders `OperationCard` per operation — a top-level card whose body reuses the shared reference columns (`OperationSchemaColumn` = operation metadata + channel parameters; `OperationSamplesColumn` = messages + reply) in both compact (stacked) and reference (three-panel) display modes. Each card carries a **channel chip** that links to the channel definition: clicking it flips to the channel-first view and scrolls to that channel (`onViewChannel` + the post-switch effect). An operation whose channel is unresolved renders with an "Unresolved channel reference" marker instead of a dead link.

Shared, single-source per-operation pieces (so the two spines can't diverge): `OperationHeader` (action badge + x-badges + the operationId as an `<h3>` heading + title + summary), `ChannelParameters`, `OperationMessages` (the multi-message selector), and `MessageView` (one message: contentType + payload + correlationId + headers + bindings — reference mode previously dropped correlationId/headers by rendering `MessagePayload` directly). An `ActionLegend` renders once above the content explaining whose perspective the action badges are from (2.x client vs 3.x application), since publish/subscribe vs send/receive is the single biggest source of AsyncAPI confusion.

---

## Protocol Bindings

AsyncAPI supports per-protocol bindings on **servers, channels, operations, and messages**, and all four are rendered by a single generic component: `components/BindingsSection.tsx`.

Rather than a bespoke renderer per protocol, `BindingsSection` renders every binding field as a labelled row (with a `ProtocolBadge`). This covers all known protocols (MQTT, Kafka, WebSocket, AMQP, STOMP, HTTP, NATS, …) **and degrades gracefully for unrecognized protocols** — their raw fields render instead of being dropped or crashing. New protocols need no code changes.

Binding/config **field keys render verbatim** — exactly as written in the spec (like `x-` keys). Generic title-casing mangled acronyms and dotted keys (`schemaRegistryUrl` → "Schema Registry Url", `cleanup.policy` → "Cleanup.policy"), so `BindingsSection` passes `verbatim` to the shared `FieldRows`, and the flag threads into nested config objects. (Security-scheme fields still humanize — `FieldRows` without `verbatim` — since those read better title-cased.) A binding schema field with **exactly one** allowed/fixed value shows just that value, not a "type + Allowed: [value]" list of one.

Server-level bindings are parsed in `extractServers` (they were previously dropped). Channel/operation/message bindings flow through the parser onto the model and are rendered in `ChannelDetail` / `ServerList`.

---

## Security

- `components.securitySchemes` is parsed into the model and rendered by `SecuritySchemesSection` — every scheme type is supported (apiKey, httpApiKey, http, oauth2 with flows + scopes, openIdConnect, userPassword, X509, symmetric/asymmetric encryption, scramSha256/512, gssapi, plain) via a generic type-badge + field-row renderer.
- Server and 2.x/3.x operation `security` requirements render as lock badges (`SecurityRequirementBadges`) that link to the schemes section. The parser captures the full requirement structure as `securityRequirements: AsyncApiSecurityRequirement[][]` (outer array = OR alternatives, inner = AND within an alternative), **including the required scopes per scheme** — 2.x from requirement-map values, 3.x from the entry's `scopes`. The badge shows each scheme name with its required scopes (`name · read, write`) and separates alternative requirements with an `OR` divider. (`securityNames: string[]` is retained for back-compat.) Scheme names are derived from 2.x requirement maps, 3.x `$ref`s (read from the pre-resolution raw doc), or an inline scheme's `type`.

---

## Tags & Grouping

`tag-grouping.ts` groups channels by the tags their operations carry **and the channel's own `tags` (3.x)** — `channelTagNames()` unions both, so a channel that is itself tagged groups correctly even when its operations are untagged. Group order follows **`x-tagGroups` order first** (when present, so the main content matches the sidebar, which nests groups under their `x-tagGroups` parent — 2.x and 3.x alike), then declared-tag order, then operation-only tags, then an **Untagged** bucket; a channel appears under each of its tags. When any channel is tagged, both the sidebar and the main content group by tag, with `TagGroupHeader` rendering the tag description and externalDocs (both render on data presence, 2.x and 3.x alike — never branch on version). Channel, operation, and message tags all render as chips via the shared `TagChips` component (each chip surfaces that tag's own `externalDocs` link through `ExternalDocsLink` when present); operation/channel chips are **filterable** — clicking one filters the list to that tag (`ChannelDetail`'s `onTagClick` → `AsyncApiSpec`'s search filter). The sidebar is derived from the *filtered* channel set, so the filter input updates the sidebar, not just the content; a search matching nothing shows a "No results" affordance rather than an empty group heading. An active tag filter is **always dismissible**: `AsyncApiSpec` tracks the active tag, reflects it in the (controlled) filter input, and renders a "Filtered by tag: `X` — Clear" indicator under the search box; re-clicking the active chip toggles the filter off, and typing a free-text search supersedes (and clears) the tag filter so the indicator never lies about why the list is filtered. The active tag is mirrored to the URL (`?omnispec-tag=` — the param is namespaced via the module-level `TAG_PARAM` so it can't collide with a host page's own `?tag=`, e.g. a Drupal portal's taxonomy filter) so a filtered view is shareable/bookmarkable and applies on first render. The active chip has a **visible** pressed state (a filled `--omnispec-color-primary` pill with paired `--omnispec-color-primary-text`, so it stays legible under a light-primary theme) **and** exposes `aria-pressed` — sighted and screen-reader users both get the state. The active-chip style lives only in the shared `TagChips`; `ChannelReferenceDetail` (reference mode) composes `TagChips` rather than re-inlining the chip markup.

---

## Message Payloads

Multiple payload schema formats are valid in AsyncAPI:

- **JSON Schema** — rendered identically to OpenAPI via `@core/components/SchemaViewer/SchemaTree`.
- **Avro** — converted to a JSON-Schema field tree by `schema-formats.ts` (records, enums, arrays, maps, fixed, logicalTypes, nullable unions) before rendering. Selected via the message `schemaFormat`.
- **Protobuf / other custom formats** — rendered as their structured payload rather than a bare wrapper word.

Other message rendering:

- **Multiple messages** — an operation's `oneOf` (2.x) / `messages` array (3.x) are all kept (`AsyncApiOperation.messages[]`); a selector switches between them. Per the 3.0 spec, a 3.x operation that declares **no** `messages` inherits **all** of its channel's messages (not none) — `extractChannelsV3` falls back to the referenced channel's `messages`.
- **Examples** — the message's declared `examples` render first, then any example carried by the **payload schema itself** (`payload.example`, or `payload.examples` as a JSON-Schema array or an OpenAPI-style named map), with a selector for named examples. A synthesized example (from the schema's types) is the **last-resort** fallback only when no example is declared anywhere — previously a schema-level example was ignored and the synthesized placeholder shown in its place. Schema-example extraction lives in `MessagePayload`'s `schemaExamples()`.
- **Traits** — message and operation traits are merged in the parser with **version-aware precedence** (per the AsyncAPI spec; JSON Merge Patch / RFC 7386):
  - **2.x — the trait wins.** Traits are applied as patches on top of the object in declaration order (base = object; later traits override earlier ones and the object).
  - **3.x — the object wins.** "A property on a trait MUST NOT override the same property on the target object." Traits fold first, the object is applied last.
  - `tags` **replace** (not union) following the per-version rule; `externalDocs` is carried through as a normal mergeable field; `headers`/`examples`/`bindings` stay composite-merged. The version is threaded into the merge via `isV3`. **Do not revert this to a blanket object-wins — it is spec-wrong for 2.x**.
- **Trait provenance** — the parser records the identifiers of the traits applied to a message (`AsyncApiMessage.appliedTraits`, in applied order — a trait's `$ref` target name, or its `name`/`title`). The `$ref` target name is recovered from the **pre-resolution** raw doc (resolveRefs inlines the pointer) for channel, operation **and** component messages — a `$ref`'d message is followed to its definition first — so channel/operation messages show real trait names instead of the positional "trait N" fallback. `MessagePayload` shows them as a compact "Traits:" chip line, so both the channel view and the components Messages view reveal which traits a message uses.
- **correlationId** — rendered in **both** the channel view (`ChannelDetail`) and the components Messages view (`ComponentsSection`); it survives the version-aware trait merge, so a trait-provided `correlationId` shows wherever the message is browsed.
- **Tags** — a message's tags (own or trait-provided) render as chips on the message.
- **externalDocs** — root, tag (both the document-root tag in `TagGroupHeader` and a channel/operation/message tag's own `externalDocs` via `TagChips`), channel (3.x), operation, and message `externalDocs` all render via the shared `ExternalDocsLink` (↗ icon, `target="_blank"`, accessible "<context> external docs, opens in new tab" label). Extraction is version-agnostic; it renders wherever the data is present. `ExternalDocsLink` composes a lower-level `ExternalLink` primitive (icon + `target="_blank"` + "opens in new tab" a11y label); the `AsyncOverview` contact and license links use `ExternalLink` directly so every new-tab link gets the same icon + accessible treatment.
- `contentType`, `correlationId`, and headers-schema render on each message. When a message omits `contentType`, the parser fills it from the document-root `defaultContentType` (then `application/json`) and flags `contentTypeInherited`. The content type renders **identically in both views** (the channel view and the components Messages view) — just the type string, with no `(default)` suffix — so the same message reads consistently wherever it's browsed. In the browsable components Messages view, headers render under an explicit **"Headers"** label. An unresolvable `$ref` payload renders a visible "Unresolved reference" notice rather than an empty schema.
- **Protobuf** full `.proto` field-tree parsing is a **Pro** capability (gRPC/Protobuf + `protobufjs` live in `@apiboost/omnispec-pro`). The free core renders the `.proto` **source** cleanly in a **Payload Schema** tab (a `CodeBlock`, with a "full Protobuf rendering in Pro" note) — a string payload is the raw `.proto` source shown verbatim, a structured object is pretty-printed JSON — rather than collapsing it to the bare type word `any` or dumping a JSON-escaped one-line string. It does not pull in a protobuf parser.

---

## Request-Reply (3.x)

3.x `operation.reply` is parsed onto `AsyncApiOperation.reply` (`{ messages, address?: { location?, value?, description? }, channelName? }`) and rendered in a "Reply" section on the operation — the reply messages, the reply **address**, and the reply channel. The address covers **both** shapes the spec/tooling produce: a dynamic/runtime-expression `location` (a Reply Address Object) **and** a fixed literal address given as a plain string (`reply.address: 'some/queue'`, carried as `address.value`). Both render. The reply channel + address are rendered by the shared `ReplyMeta` in **both** compact and reference modes (reference mode previously dropped them), and the reply channel is a link to its card (via the `channelHref` resolver + the `useHashScroll` `hashchange` handler, which expands and scrolls to the target). 3.x operations also surface their `operationId` (the operations-map key) and `title`, matching 2.x.

A 3.x operation whose `channel` `$ref` can't be resolved — **including a document that defines zero channels** — is **not silently dropped**. It's collected under a synthetic `__unassigned__` channel ("Unassigned operations") so it stays visible, and `AsyncApiSpec` renders an always-visible "unresolved reference / operations reference an undefined channel" notice above the channel list (independent of the card's collapsed state) so the invalid input is never a silent disappearance.

---

## Display Modes

AsyncAPI honors the global `displayMode` (via `useConfig()`, same as OpenAPI):

- **`compact`** (default) — single-column channel/operation cards (`ChannelDetail`).
- **`reference`** — three-panel layout (`ChannelReferenceDetail` composing the shared `@core/components/Reference/ReferenceLayout`): operation detail in the main column, the message **payload schema + example in the right "Samples" column**, and reply messages. This mirrors the OpenAPI reference layout so a portal set to reference mode renders AsyncAPI docs consistently.

Reference mode is the AsyncAPI analogue of OpenAPI's — the samples column shows message payloads/examples (AsyncAPI has no request/response pair, so there is no Try-It column; see below).

## Accessibility

The mobile nav drawer (core `DocLayout`) moves focus into the drawer on open and restores it on close, and its trigger exposes `aria-expanded`/`aria-haspopup`/`aria-controls` (the drawer carries a matching `useId` `id`). Collapsible sidebar group toggles (core `NavTree`) expose `aria-expanded`. Interactive tag chips (`TagChips`) expose `aria-pressed` for the active tag. These live in `core/` (or are threaded from `AsyncApiSpec`) so every renderer benefits.

## Try-It

**AsyncAPI Try-It is N/A** — protocols like MQTT and Kafka cannot be exercised from a browser. The renderer should not show a Try-It panel for AsyncAPI operations (in reference mode the Try-It slot shows an "N/A for AsyncAPI protocols" note instead). Verify this is the case before shipping changes that touch the operation detail view.

---

## Adding a New Component

1. Drop it under `asyncapi/components/`
2. Co-locate test + story
3. Add the Apache-2.0 license header (template in the root CLAUDE.md)
4. Use `@core/components/common/*` primitives
5. If the pattern would apply to another spec type, consider promoting it to `@core/components/`
6. Update `packages/omnispec/docs/client_docs/` if user-facing

---

## Testing

- Unit tests with vitest, co-located as `*.test.tsx` / `*.test.ts`.
- **Test the rendered UI, not just the parser.** A field being present on the parsed
  model does not mean it reaches the screen — that gap (parser complete, render layer
  missing, docs describing it as done) is exactly what shipped broken and was caught
  in QA. Every renderable field must have a component
  test asserting it appears in the DOM (see `ChannelDetail.test.tsx`,
  `BindingsSection.test.tsx`, `SecuritySchemesSection.test.tsx`).
- Component tests wrap in `ConfigProvider`; set `defaultExpandOperations: true` so
  `ExpandableCard` bodies mount. `IntersectionObserver` is stubbed in `test-setup.ts`.
- Storybook stories drive visual regression.
- Test fixtures live in `src/__fixtures__/`. When testing an advanced feature
  (bindings, security, traits, Avro, oneOf), add a fixture that actually exercises it —
  QA had to hand-author specs because the fixtures didn't cover these cases.
- QA test scope: the AsyncAPI renderer (2.x and 3.x).
