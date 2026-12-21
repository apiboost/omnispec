/**
 * This source file is part of the Apiboost(R) OmniSpec Core.
 *
 * Copyright (c) Apiboost, Inc.
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * See LICENSE.md and LICENSING.md in the project root for license information.
 */

import { Router, json } from 'express'
import type { NextFunction, Request, Response } from 'express'
import type { ProxyRequest, ProxyResponse } from '../core/types/try-it.types'
import { isPrivateIp, normalizeHostname } from './ssrf-guard'
import { createGuardedLookup, SsrfBlockedError } from './guarded-lookup'
import type { ProxyDnsLookup } from './guarded-lookup'
import { ResponseTooLargeError, sendUpstream } from './upstream-request'
import { InvalidHeaderError, sanitizeRequestHeaders, sanitizeResponseHeaders } from './headers'
import { isBinaryContentType } from '../core/utils/binary-response'
import { ipSubnetKey } from '../core/utils/ip-classify'

export interface ProxyRouterOptions {
  /**
   * Max requests per minute per client. Default: 60. Clients are keyed by
   * `req.ip` (IPv6 grouped by `ipv6Subnet`) unless `keyGenerator` is set.
   * Behind a reverse proxy or load balancer the host app MUST set Express's
   * `trust proxy` (e.g. `app.set('trust proxy', 1)`), otherwise every user
   * shares the proxy's IP and one bucket.
   */
  rateLimitPerMinute?: number
  /**
   * Derives the rate-limit key from the request. Default: `req.ip`, with IPv6
   * addresses grouped by `ipv6Subnet`. Use it to key on an authenticated
   * user/session id, or on a client-IP header your edge sets, when
   * `trust proxy` alone can't identify clients.
   */
  keyGenerator?: (req: Request) => string
  /**
   * IPv6 prefix length (1-128) the default rate-limit key groups addresses
   * by, so a client can't rotate through its IPv6 allocation to get fresh
   * buckets. Default: 56, matching express-rate-limit. Ignored when
   * `keyGenerator` is set.
   */
  ipv6Subnet?: number
  /**
   * Receives one-time configuration warnings (e.g. `X-Forwarded-For` seen
   * while `trust proxy` is off). Default: `console`.
   */
  logger?: { warn: (message: string) => void }
  /** Max timeout for proxied requests in ms. Default: 30000. */
  maxTimeout?: number
  /**
   * Max size in bytes of the forwarded request body (after base64 decoding)
   * and of the upstream response body (after decompression).
   * Default: 1048576 (1 MB).
   */
  maxBodySize?: number
  /**
   * Max size in bytes of the JSON envelope the router parses from the
   * browser. Default: `2 * maxBodySize + 64 KiB`, enough for a base64 upload
   * (4/3 expansion) or a heavily-escaped XML/JSON body of `maxBodySize`.
   * Only applies when the router parses the envelope itself — if the host
   * app's own `express.json()` runs first, that parser's `limit` wins.
   */
  maxEnvelopeSize?: number
  /** Allowed target domains. Empty array = allow all external. */
  allowedDomains?: string[]
  /** Audit callback fired after each proxy request completes. */
  onRequest?: (audit: ProxyAuditEntry) => void
  /**
   * Custom DNS resolver for target hostnames. Defaults to the OS resolver
   * (`dns.lookup`). Every address it returns is validated against the SSRF
   * blocklist, and the connection is pinned to a validated address.
   */
  dnsLookup?: ProxyDnsLookup
  /**
   * Max upstream redirects to follow. Default: 0 — a 3xx is returned to the
   * client as-is (recommended). When > 0, every hop is re-validated against
   * the SSRF guard, the guarded DNS lookup and `allowedDomains`, and a
   * cross-origin hop forwards only non-credential headers
   * (see `CROSS_ORIGIN_SAFE_HEADERS`).
   */
  maxRedirects?: number
}

export interface ProxyAuditEntry {
  targetUrl: string
  method: string
  statusCode: number
  duration: number
  timestamp: string
  ip: string
}

const DEFAULT_RATE_LIMIT = 60
const DEFAULT_TIMEOUT = 30_000
const DEFAULT_MAX_BODY = 1_048_576
const DEFAULT_MAX_REDIRECTS = 0
const DEFAULT_IPV6_SUBNET = 56
const ENVELOPE_OVERHEAD = 64 * 1024

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])

/**
 * The only request headers forwarded when an (opt-in) redirect crosses
 * origins. Everything else — `Authorization`, `Cookie`, and any custom
 * API-key header such as `X-API-Key` — is dropped, because the proxy cannot
 * tell which custom headers carry credentials.
 */
const CROSS_ORIGIN_SAFE_HEADERS = new Set([
  'accept',
  'accept-language',
  'content-language',
  'content-type',
  'user-agent',
])

const pickHeaders = (headers: Record<string, string>, keep: (name: string) => boolean) =>
  Object.fromEntries(Object.entries(headers).filter(([name]) => keep(name.toLowerCase())))

/**
 * Clamps a client-requested timeout to `(0, maxTimeout]`. Anything that is not
 * a positive finite number (missing, NaN, negative, a string) falls back to
 * `maxTimeout`, so a caller can shorten the timeout but never extend it.
 */
export const resolveTimeout = (requested: unknown, maxTimeout: number): number =>
  typeof requested === 'number' && Number.isFinite(requested) && requested > 0
    ? Math.min(Math.floor(requested), maxTimeout)
    : maxTimeout

/**
 * Creates an Express router that proxies Try-It requests to external APIs.
 *
 * @param options - Configuration for rate limiting, timeouts, SSRF protection.
 * @returns Express Router to mount at your proxy path (e.g. `/api/proxy`).
 *
 * @example
 * ```ts
 * import { createProxyRouter } from '@apiboost/omnispec/server'
 * app.use('/api/proxy', createProxyRouter({ rateLimitPerMinute: 60 }))
 * ```
 */
export const createProxyRouter = (options: ProxyRouterOptions = {}): Router => {
  const {
    rateLimitPerMinute = DEFAULT_RATE_LIMIT,
    maxTimeout = DEFAULT_TIMEOUT,
    maxBodySize = DEFAULT_MAX_BODY,
    maxEnvelopeSize = 2 * (options.maxBodySize ?? DEFAULT_MAX_BODY) + ENVELOPE_OVERHEAD,
    allowedDomains = [],
    onRequest,
    dnsLookup,
    maxRedirects = DEFAULT_MAX_REDIRECTS,
    keyGenerator,
    ipv6Subnet = DEFAULT_IPV6_SUBNET,
    // eslint-disable-next-line no-console
    logger = { warn: (message: string) => console.warn(message) },
  } = options

  const guardedLookup = createGuardedLookup(dnsLookup)

  /**
   * Pre-connect checks for a target URL (the original one and every redirect
   * hop): scheme, private IP literals / localhost, and the domain allowlist.
   * Resolved addresses are checked later, by the guarded lookup.
   */
  const rejectTarget = (url: URL): { status: number; error: string } | null => {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { status: 400, error: 'Only http and https target URLs are supported' }
    }
    if (isPrivateIp(url.hostname)) {
      return { status: 403, error: 'Requests to private/internal addresses are not allowed' }
    }
    const hostname = normalizeHostname(url.hostname) ?? ''
    if (allowedDomains.length > 0) {
      const allowed = allowedDomains.some(
        (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
      )
      if (!allowed) return { status: 403, error: `Domain ${hostname} is not in the allowed list` }
    }
    return null
  }

  const router = Router()

  if (!Number.isInteger(ipv6Subnet) || ipv6Subnet < 1 || ipv6Subnet > 128) {
    throw new RangeError(`ipv6Subnet must be an integer from 1 to 128, got ${ipv6Subnet}`)
  }

  // Group IPv6 clients by subnet: keying on the full address would let one
  // client rotate through its allocation to reset the limit.
  const rateLimitKey = (req: Request): string =>
    keyGenerator?.(req) ?? (req.ip ? ipSubnetKey(req.ip, ipv6Subnet) : 'unknown')

  // The router can't set the host app's `trust proxy`, but it can notice the
  // classic misconfiguration — requests arriving through a reverse proxy
  // (X-Forwarded-For present) while Express ignores that header — and say so
  // once, since it collapses every user into one rate-limit bucket.
  let warnedTrustProxy = false
  router.use((req: Request, _res: Response, next) => {
    if (!warnedTrustProxy && !keyGenerator && req.headers['x-forwarded-for'] && !req.app.get('trust proxy')) {
      warnedTrustProxy = true
      logger.warn(
        '[omnispec proxy] X-Forwarded-For is set but Express "trust proxy" is disabled, so every client ' +
        'shares the reverse proxy\'s IP and one rate-limit bucket. Set app.set(\'trust proxy\', <hops>) in the ' +
        'host app, or pass a keyGenerator to createProxyRouter().',
      )
    }
    next()
  })

  // Rate limiting — try to use express-rate-limit if available, otherwise
  // fall back to a simple in-memory counter.
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const rateLimit = require('express-rate-limit').default ?? require('express-rate-limit')
    router.use(
      rateLimit({
        windowMs: 60_000,
        max: rateLimitPerMinute,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Too many proxy requests. Please try again later.' },
        keyGenerator: rateLimitKey,
        // The router reports the trust-proxy misconfiguration itself (above),
        // through the configurable logger. The key-generator IP check (v8)
        // only scans our wrapper's source for `req.ip`; `ipSubnetKey` already
        // does the IPv6 grouping it asks for.
        validate: { xForwardedForHeader: false, keyGeneratorIpFallback: false },
      }),
    )
  } catch {
    // express-rate-limit not installed — use basic in-memory limiter.
    const hits = new Map<string, { count: number; resetAt: number }>()
    router.use((req: Request, res: Response, next) => {
      const key = rateLimitKey(req)
      const now = Date.now()
      const entry = hits.get(key)

      if (!entry || now > entry.resetAt) {
        // Drop expired buckets so the map can't grow without bound.
        if (hits.size > 10_000) {
          for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k)
        }
        hits.set(key, { count: 1, resetAt: now + 60_000 })
        return next()
      }

      if (entry.count >= rateLimitPerMinute) {
        return res.status(429).json({ error: 'Too many proxy requests. Please try again later.' })
      }

      entry.count++
      return next()
    })
  }

  // Parse the JSON envelope here, with a limit sized for `maxBodySize`, so
  // the proxy doesn't depend on (or get capped by) the host app's parser.
  // body-parser skips requests that were already parsed, so a host-level
  // `express.json()` mounted *before* this router still takes precedence.
  const parseEnvelope = json({ limit: maxEnvelopeSize })

  router.post('/', parseEnvelope, async (req: Request, res: Response) => {
    const proxyReq = req.body as ProxyRequest

    // Validate required fields.
    if (!proxyReq?.url || !proxyReq?.method) {
      return res.status(400).json({ error: 'Missing required fields: url, method' })
    }

    // Validate URL format.
    let targetUrl: URL
    try {
      targetUrl = new URL(proxyReq.url)
    } catch {
      return res.status(400).json({ error: 'Invalid target URL' })
    }

    const rejection = rejectTarget(targetUrl)
    if (rejection) {
      return res.status(rejection.status).json({ error: rejection.error })
    }

    // Decode base64-encoded bodies (used for multipart/form-data uploads —
    // the client serializes the real multipart payload and base64-encodes it
    // to fit the JSON envelope) back to raw bytes before forwarding.
    if (proxyReq.body !== undefined && proxyReq.body !== null && typeof proxyReq.body !== 'string') {
      return res.status(400).json({ error: 'Request body must be a string' })
    }
    let outboundBody: string | Buffer | undefined = proxyReq.body ?? undefined
    if (outboundBody !== undefined && proxyReq.bodyEncoding === 'base64') {
      try {
        outboundBody = Buffer.from(outboundBody as string, 'base64')
      } catch {
        return res.status(400).json({ error: 'Invalid base64 request body' })
      }
    }

    let forwardHeaders: Record<string, string>
    try {
      forwardHeaders = sanitizeRequestHeaders(proxyReq.headers)
    } catch (err) {
      if (err instanceof InvalidHeaderError) return res.status(400).json({ error: err.message })
      throw err
    }

    // Enforce the body size limit on the bytes actually forwarded.
    if (outboundBody !== undefined && Buffer.byteLength(outboundBody) > maxBodySize) {
      return res.status(413).json({ error: `Request body exceeds ${maxBodySize} byte limit` })
    }

    const timeout = resolveTimeout(proxyReq.timeout, maxTimeout)
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeout)
    const startTime = Date.now()

    try {
      let url = targetUrl
      let method = proxyReq.method
      let headers = forwardHeaders
      let body = outboundBody
      let upstream = await sendUpstream({
        url,
        method,
        headers,
        body,
        signal: controller.signal,
        // Resolve once, validate every address, connect to a validated one.
        lookup: guardedLookup,
        maxResponseBytes: maxBodySize,
      })

      // Redirects are not followed by default: the 3xx and its Location
      // header go back to the client as-is. When `maxRedirects` opts in,
      // each hop is re-validated exactly like the original target.
      for (let hop = 0; hop < maxRedirects; hop++) {
        const location = upstream.headers.location
        if (!REDIRECT_STATUSES.has(upstream.status) || !location) break
        let next: URL
        try {
          next = new URL(location, url)
        } catch {
          break
        }
        const hopRejection = rejectTarget(next)
        if (hopRejection) {
          return res.status(hopRejection.status).json({ error: hopRejection.error })
        }
        if (next.origin !== url.origin) {
          headers = pickHeaders(headers, (name) => CROSS_ORIGIN_SAFE_HEADERS.has(name))
        }
        // Fetch-spec method rewriting: 303 → GET (except HEAD); 301/302 POST → GET.
        const toGet = (upstream.status === 303 && method.toUpperCase() !== 'HEAD')
          || ((upstream.status === 301 || upstream.status === 302) && method.toUpperCase() === 'POST')
        if (toGet) {
          method = 'GET'
          body = undefined
          headers = pickHeaders(headers, (name) => !name.startsWith('content-'))
        }
        url = next
        upstream = await sendUpstream({
          url,
          method,
          headers,
          body,
          signal: controller.signal,
          lookup: guardedLookup,
          maxResponseBytes: maxBodySize,
        })
      }

      // Binary content types are base64-encoded so file downloads survive
      // the JSON envelope; text flows are unchanged.
      const responseContentType = upstream.headers['content-type'] ?? ''
      const isBinary = isBinaryContentType(responseContentType)
      const responseBody = isBinary ? upstream.body.toString('base64') : upstream.body.toString('utf8')
      const duration = Date.now() - startTime

      const proxyRes: ProxyResponse = {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: sanitizeResponseHeaders(upstream.headers),
        body: responseBody,
        bodyEncoding: isBinary ? 'base64' : 'utf-8',
        duration,
      }

      // Fire audit callback (non-blocking).
      if (onRequest) {
        try {
          onRequest({
            targetUrl: proxyReq.url,
            method: proxyReq.method,
            statusCode: upstream.status,
            duration,
            timestamp: new Date().toISOString(),
            ip: req.ip ?? 'unknown',
          })
        } catch {
          // Audit must never block the response.
        }
      }

      return res.json(proxyRes)
    } catch (err) {
      const duration = Date.now() - startTime
      if (err instanceof SsrfBlockedError) {
        return res.status(403).json({ error: 'Requests to private/internal addresses are not allowed' })
      }
      if (err instanceof ResponseTooLargeError) {
        return res.status(502).json({
          status: 502,
          statusText: 'Response too large',
          headers: {},
          body: err.message,
          bodyEncoding: 'utf-8',
          duration,
        } satisfies ProxyResponse)
      }
      const message = err instanceof Error ? err.message : 'Unknown error'
      const isTimeout = controller.signal.aborted

      return res.status(isTimeout ? 504 : 502).json({
        status: isTimeout ? 504 : 502,
        statusText: isTimeout ? 'Gateway Timeout' : 'Bad Gateway',
        headers: {},
        body: message,
        bodyEncoding: 'utf-8',
        duration,
      } satisfies ProxyResponse)
    } finally {
      clearTimeout(timeoutId)
    }
  })

  // Envelope parse errors (too large, malformed JSON) answer in JSON like
  // every other proxy error instead of falling through to the host app.
  router.use((err: { type?: string; status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: `Proxy request envelope exceeds ${maxEnvelopeSize} byte limit` })
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON request envelope' })
    }
    return next(err)
  })

  return router
}
