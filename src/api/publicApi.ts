import { NativeCache } from '../cache/nativeCache.ts';
import { extractEventId, isUuid, slugify } from '../utils/slug.ts';
import type {
  ApiResult,
  EventDetails,
  EventFeedItem,
  EventsCatalogueSnapshot,
  CategoriesSnapshot,
  HomepageBundle,
  HomepageSnapshot,
  PublicApiError,
  SnapshotManifest,
} from './types';

export const PUBLIC_API_BASE_URL = 'https://lpuevents.live/api/public';
export const PUBLIC_CONTENT_BASE_URL = 'https://images.lpuevents.live/public-content';

export const catalogueEventToFeedItem = (event: any): EventFeedItem => ({
  id: event.id,
  name: event.name,
  description: event.description || '',
  start_at: event.start_at,
  end_at: event.end_at,
  venue_name: event.venue_name || 'LPU Campus',
  registration_mode: event.registration_mode || 'NONE',
  pricing_type: event.pricing_type || 'FREE',
  price_amount: 0,
  external_registration_url: event.external_registration_url || null,
  registration_format: event.registration_format || null,
  banner_media_id: null,
  media_assets: event.poster_url
    ? {
        id: event.id,
        object_key: event.poster_url.replace(/^https?:\/\/[^\/]+\//, ''),
      }
    : null,
  status: 'PUBLISHED',
  deleted_at: null,
  organizations: event.organization_name ? { name: event.organization_name } : null,
  category_id: event.category_id || null,
  subcategory_id: event.subcategory_id || null,
  categories: event.category_name ? { name: event.category_name } : null,
  subcategories: event.subcategory_name ? { name: event.subcategory_name } : null,
  is_trending: event.is_trending,
});

export interface EventFeedFilters {
  category_id?: string;
  subcategory_id?: string;
  pricing_type?: string;
  timeline?: string;
  date?: string;
  limit?: number;
  offset?: number;
  show_past?: boolean;
}

export interface PublicApiOptions {
  fetchFn?: typeof fetch;
  cache?: NativeCache;
  timeoutMs?: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isEvent = (value: unknown): value is EventFeedItem =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.name === 'string' &&
  typeof value.start_at === 'string' &&
  typeof value.end_at === 'string' &&
  (typeof value.venue_name === 'string' || value.venue_name === null || value.venue_name === undefined) &&
  (value.registration_mode === undefined || value.registration_mode === 'NONE' || value.registration_mode === 'EXTERNAL') &&
  (value.pricing_type === undefined || value.pricing_type === 'FREE' || value.pricing_type === 'PAID');
const isEventList = (value: unknown): value is EventFeedItem[] =>
  Array.isArray(value) && value.every(isEvent);
const isHomepage = (value: unknown): value is HomepageBundle =>
  isRecord(value) &&
  Array.isArray(value.categories) &&
  Array.isArray(value.carousel) &&
  Array.isArray(value.featured) &&
  isEventList(value.trending) &&
  Array.isArray(value.settings) &&
  value.settings.every((setting) => isRecord(setting) && typeof setting.key === 'string' && 'value' in setting) &&
  isEventList(value.events);
const isManifest = (value: unknown): value is SnapshotManifest =>
  isRecord(value) &&
  value.schema_version === '1.0.0' &&
  typeof value.revision === 'string' &&
  typeof value.published_at === 'string' &&
  isRecord(value.resources) &&
  typeof value.resources.homepage === 'string' &&
  typeof value.resources.catalogue === 'string' &&
  typeof value.resources.categories === 'string' &&
  typeof value.resources.event_details_dir === 'string';
const isHomepageSnapshot = (value: unknown): value is HomepageSnapshot =>
  isRecord(value) &&
  typeof value.schema_version === 'string' &&
  typeof value.revision === 'string' &&
  typeof value.generated_at === 'string' &&
  isHomepage(value);
const isCatalogueSnapshot = (value: unknown): value is EventsCatalogueSnapshot =>
  isRecord(value) &&
  typeof value.schema_version === 'string' &&
  typeof value.revision === 'string' &&
  typeof value.generated_at === 'string' &&
  typeof value.total_count === 'number' &&
  Array.isArray(value.events);
const isCategoriesSnapshot = (value: unknown): value is CategoriesSnapshot =>
  isRecord(value) &&
  typeof value.schema_version === 'string' &&
  typeof value.revision === 'string' &&
  typeof value.generated_at === 'string' &&
  typeof value.total_count === 'number' &&
  Array.isArray(value.categories);
const isDetails = (value: unknown): value is EventDetails => isEvent(value);
const isSnapshotDetailPayload = (value: unknown): value is { event: EventDetails } =>
  isRecord(value) && isRecord(value.event) && isEvent(value.event);

function error(code: PublicApiError['code'], message: string, extra: Partial<PublicApiError> = {}): PublicApiError {
  return { code, message, ...extra };
}

export class PublicApiClient {
  private static readonly inMemoryFeedMap = new Map<string, EventFeedItem>();
  private static readonly sessionViewedEvents = new Set<string>();

  private readonly fetchFn: typeof fetch;
  private readonly cache: NativeCache;
  private readonly timeoutMs: number;
  private readonly inFlight = new Map<string, Promise<ApiResult<unknown>>>();
  private snapshotRevision: string | undefined;

  static registerFeedItems(items: (EventFeedItem | EventDetails | unknown)[]): void {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!isEvent(item)) continue;
      const idLower = item.id.toLowerCase();
      PublicApiClient.inMemoryFeedMap.set(idLower, item);
      PublicApiClient.inMemoryFeedMap.set(item.id, item);
      if (item.name) {
        const slug = slugify(item.name);
        if (slug) {
          PublicApiClient.inMemoryFeedMap.set(slug, item);
        }
      }
    }
  }

  getPreloadedEvent(identifier: string): EventFeedItem | null {
    if (!identifier) return null;
    const clean = identifier.trim();
    const extracted = extractEventId(clean).toLowerCase();
    return (
      PublicApiClient.inMemoryFeedMap.get(extracted) ??
      PublicApiClient.inMemoryFeedMap.get(clean.toLowerCase()) ??
      PublicApiClient.inMemoryFeedMap.get(clean) ??
      null
    );
  }

  async incrementEventView(identifier: string): Promise<void> {
    const clean = extractEventId(identifier).toLowerCase();
    if (!isUuid(clean)) return;
    if (PublicApiClient.sessionViewedEvents.has(clean)) return;
    PublicApiClient.sessionViewedEvents.add(clean);

    try {
      await this.fetchFn(this.apiUrl('view'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ event_id: clean }),
      });
    } catch {
      // Non-blocking telemetry
    }
  }

  constructor(options: PublicApiOptions = {}) {
    this.fetchFn = options.fetchFn ?? fetch.bind(globalThis);
    this.cache = options.cache ?? new NativeCache();
    this.timeoutMs = options.timeoutMs ?? 12_000;
  }

  private async requestOnce<T>(
    url: string,
    validate: (value: unknown) => value is T,
    etag?: string,
    fallbackCachedData?: T,
    forceRefresh = false
  ): Promise<ApiResult<T> & { etag?: string; notModified?: boolean }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (etag) {
        headers['If-None-Match'] = etag;
      }
      if (forceRefresh) {
        headers['Cache-Control'] = 'no-cache';
        headers['Pragma'] = 'no-cache';
      }

      const response = await this.fetchFn(url, {
        headers,
        signal: controller.signal,
      });

      const responseEtag = response.headers.get('etag') || response.headers.get('x-cache-version') || undefined;

      if (response.status === 304) {
        if (fallbackCachedData !== undefined) {
          return { data: fallbackCachedData, error: null, notModified: true, etag: responseEtag || etag, fromCache: true };
        }
        return { data: null, error: error('HTTP_ERROR', 'Received 304 without cached data.', { status: 304 }) };
      }

      if (!response.ok) {
        const code = response.status === 503 ? 'MAINTENANCE' : 'HTTP_ERROR';
        return { data: null, error: error(code, code === 'MAINTENANCE' ? 'The event service is temporarily unavailable.' : `Public API request failed (${response.status}).`, { status: response.status, retryable: response.status >= 500 }) };
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (contentType && !contentType.toLowerCase().includes('application/json')) {
        return { data: null, error: error('INVALID_CONTENT_TYPE', 'The public API returned an unexpected response.') };
      }
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return { data: null, error: error('INVALID_RESPONSE', 'The public API returned malformed JSON.') };
      }
      return validate(payload)
        ? { data: payload, error: null, etag: responseEtag }
        : { data: null, error: error('INVALID_RESPONSE', 'The public API returned an unexpected data shape.') };
    } catch (cause) {
      const timedOut = cause instanceof Error && cause.name === 'AbortError';
      return { data: null, error: error(timedOut ? 'TIMEOUT' : 'NETWORK_ERROR', timedOut ? 'The public API request timed out.' : 'The public API is unreachable.', { retryable: true }) };
    } finally {
      clearTimeout(timer);
    }
  }

  private async request<T>(
    url: string,
    validate: (value: unknown) => value is T,
    etag?: string,
    fallbackCachedData?: T,
    forceRefresh = false
  ): Promise<ApiResult<T> & { etag?: string; notModified?: boolean }> {
    let result = await this.requestOnce(url, validate, etag, fallbackCachedData, forceRefresh);
    if (result.error?.retryable) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      result = await this.requestOnce(url, validate, etag, fallbackCachedData, forceRefresh);
    }
    return result;
  }

  private singleFlight<T>(key: string, operation: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
    const existing = this.inFlight.get(key);
    if (existing) return existing as Promise<ApiResult<T>>;
    const promise = operation().finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, promise as Promise<ApiResult<unknown>>);
    return promise;
  }

  private async cached<T>(
    key: string,
    validate: (value: unknown) => value is T,
    ttlMs: number,
    operation: () => Promise<ApiResult<T> & { etag?: string; notModified?: boolean }>,
    revision?: string,
    forceRefresh = false
  ): Promise<ApiResult<T>> {
    const cached = await this.cache.read(key, validate, { allowStale: true, revision });
    if (cached && !cached.stale && !forceRefresh) {
      return { data: cached.data, error: null, fromCache: true };
    }

    const refresh = this.singleFlight(key, async (): Promise<ApiResult<T>> => {
      const result = await operation();

      if (result.error === null) {
        await this.cache.write(key, result.data, ttlMs, ttlMs, result.etag || revision);
        return { data: result.data, error: null, fromCache: result.fromCache, stale: result.stale, notModified: result.notModified };
      }
      if (cached && !forceRefresh) return { data: cached.data, error: null, fromCache: true, stale: true };
      return { data: null, error: result.error, fromCache: result.fromCache, stale: result.stale };
    });

    if (cached && !forceRefresh) {
      void refresh;
      return { data: cached.data, error: null, fromCache: true, stale: true };
    }
    return refresh;
  }

  private apiUrl(path: string): string {
    return `${PUBLIC_API_BASE_URL}/${path.replace(/^\/+/, '')}`;
  }

  async checkCacheVersion(): Promise<number | null> {
    try {
      const res = await this.fetchFn(this.apiUrl('version'), {
        headers: { 'Cache-Control': 'no-cache, no-store' },
      });
      if (!res.ok) return null;
      const body = (await res.json()) as { ok?: boolean; version?: number };
      return typeof body.version === 'number' ? body.version : null;
    } catch {
      return null;
    }
  }

  async getHomepage(forceRefresh = false): Promise<ApiResult<HomepageBundle>> {
    if (forceRefresh) {
      const remoteVersion = await this.checkCacheVersion();
      const storedRevision = await this.cache.getRevision('homepage');
      if (remoteVersion && storedRevision && String(remoteVersion) !== storedRevision) {
        await this.cache.remove('homepage');
        this.cache.clearMemory();
      }
    }

    const cached = await this.cache.read('homepage', isHomepage, { allowStale: !forceRefresh });
    const result = await this.cached(
      'homepage',
      isHomepage,
      5 * 60_000,
      () => this.request(
        this.apiUrl('homepage'),
        isHomepage,
        forceRefresh ? undefined : cached?.revision,
        cached?.data,
        forceRefresh
      ),
      undefined,
      forceRefresh
    );
    if (result.data) {
      PublicApiClient.registerFeedItems(result.data.events);
      PublicApiClient.registerFeedItems(result.data.trending);
      PublicApiClient.registerFeedItems(result.data.featured.map((f: any) => f?.events || f));
    }
    return result;
  }

  async getEventFeed(filters: EventFeedFilters = {}, forceRefresh = false): Promise<ApiResult<EventFeedItem[]>> {
    const limit = Math.min(Math.max(Math.floor(filters.limit ?? 9), 1), 50);
    const offset = Math.max(Math.floor(filters.offset ?? 0), 0);
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filters, limit, offset })) {
      if (key !== 'show_past' && value !== undefined && value !== '') params.set(key, String(value));
    }
    if (filters.show_past) params.set('show_past', 'true');
    const key = `events:${params.toString()}`;
    const cached = await this.cache.read(key, isEventList, { allowStale: !forceRefresh });
    const result = await this.cached(
      key,
      isEventList,
      60_000,
      () => this.request(
        `${this.apiUrl('events')}?${params}`,
        isEventList,
        forceRefresh ? undefined : cached?.revision,
        cached?.data,
        forceRefresh
      ),
      undefined,
      forceRefresh
    );
    if (result.data) {
      PublicApiClient.registerFeedItems(result.data);
    }
    return result;
  }

  async searchEvents(query: string, options: EventFeedFilters & { event_name_only?: boolean } = {}): Promise<ApiResult<EventFeedItem[]>> {
    const normalized = query.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[^\w\s-]/g, '').slice(0, 100);
    if (normalized.length < 2) return { data: [], error: null };
    const params = new URLSearchParams({ q: normalized, limit: String(Math.min(Math.max(options.limit ?? 20, 1), 20)), offset: String(Math.max(options.offset ?? 0, 0)) });
    for (const key of ['category_id', 'subcategory_id', 'pricing_type', 'timeline', 'date'] as const) {
      if (options[key]) params.set(key, options[key]!);
    }
    if (options.event_name_only) params.set('event_name_only', 'true');
    const key = `search:${params.toString()}`;
    const cached = await this.cache.read(key, isEventList, { allowStale: true });
    const result = await this.cached(
      key,
      isEventList,
      60_000,
      () => this.request(`${this.apiUrl('search')}?${params}`, isEventList, cached?.revision, cached?.data)
    );
    if (result.data) {
      PublicApiClient.registerFeedItems(result.data);
    }
    return result;
  }

  async getEventDetails(identifier: string, forceRefresh = false): Promise<ApiResult<EventDetails>> {
    const clean = identifier.trim();
    if (!clean) return { data: null, error: error('INVALID_ARGUMENT', 'A valid event identifier is required.') };

    const extracted = extractEventId(clean);
    const targetUuid = isUuid(clean) ? clean.toLowerCase() : (isUuid(extracted) ? extracted.toLowerCase() : null);

    if (targetUuid) {
      const key = `detail:${targetUuid}`;
      const cached = await this.cache.read(key, isDetails, { allowStale: !forceRefresh });
      const res = await this.cached(
        key,
        isDetails,
        120_000,
        () => this.request(
          this.apiUrl(`events/${encodeURIComponent(targetUuid)}`),
          isDetails,
          forceRefresh ? undefined : cached?.revision,
          cached?.data,
          forceRefresh
        ),
        undefined,
        forceRefresh
      );

      if (res.data) {
        PublicApiClient.registerFeedItems([res.data]);
        if (clean.toLowerCase() !== targetUuid) {
          await this.cache.write(`detail:${clean.toLowerCase()}`, res.data, 120_000, 120_000);
        }
        return res;
      }

      // Resilient fallback: Try snapshot manifest
      const snapshotRes = await this.getEventDetailsWithSnapshot(targetUuid);
      if (snapshotRes.data) {
        PublicApiClient.registerFeedItems([snapshotRes.data]);
        return snapshotRes;
      }
      return res;
    }

    // Slug-based identifier (e.g., 'hackathon-2026')
    const slug = slugify(clean);
    const slugKey = `detail:${slug}`;
    if (!forceRefresh) {
      const cachedSlug = await this.cache.read(slugKey, isDetails, { allowStale: true });
      if (cachedSlug && !cachedSlug.stale) {
        return { data: cachedSlug.data, error: null, fromCache: true };
      }
    }

    // 1. Check in-memory feed map first
    const preloaded = this.getPreloadedEvent(slug);
    if (preloaded && isUuid(preloaded.id)) {
      return this.getEventDetails(preloaded.id, forceRefresh);
    }

    // 2. Slug lookup via search endpoint
    const query = slug.replace(/-/g, ' ');
    const searchRes = await this.searchEvents(query, { limit: 10, event_name_only: true });
    if (searchRes.data && Array.isArray(searchRes.data)) {
      const match = searchRes.data.find(
        (e) => slugify(e.name) === slug || e.id.toLowerCase() === slug || e.id.toLowerCase() === clean.toLowerCase()
      );
      if (match && isUuid(match.id)) {
        const detailRes = await this.getEventDetails(match.id, forceRefresh);
        if (detailRes.data) {
          await this.cache.write(slugKey, detailRes.data, 120_000, 120_000);
          return detailRes;
        }
      }
    }

    // 3. Fallback: try snapshot by slug or clean
    const snapshotRes = await this.getEventDetailsWithSnapshot(clean);
    if (snapshotRes.data) return snapshotRes;

    return { data: null, error: error('HTTP_ERROR', 'This event could not be found.', { status: 404 }) };
  }

  async getSnapshotManifest(forceRefresh = false): Promise<ApiResult<SnapshotManifest>> {
    if (forceRefresh) {
      await this.cache.remove('snapshot:manifest');
    } else {
      const memCached = await this.cache.read('snapshot:manifest', isManifest, { allowStale: false });
      if (memCached && !memCached.stale) {
        this.snapshotRevision = memCached.data.revision;
        return { data: memCached.data, error: null, fromCache: true };
      }
    }

    return this.singleFlight<SnapshotManifest>(`snapshot:manifest:${forceRefresh ? 'fresh' : 'default'}`, async () => {
      const staleCached = forceRefresh
        ? null
        : await this.cache.read('snapshot:manifest', isManifest, { allowStale: true });

      const manifestUrl = `${PUBLIC_CONTENT_BASE_URL}/manifest.json${forceRefresh ? `?t=${Date.now()}` : ''}`;
      const result = await this.request(
        manifestUrl,
        isManifest,
        forceRefresh ? undefined : staleCached?.revision,
        staleCached?.data,
        true
      );

      if (result.error === null && result.data) {
        this.snapshotRevision = result.data.revision;
        await this.cache.write(
          'snapshot:manifest',
          result.data,
          60_000,
          60_000,
          result.etag || result.data.revision
        );
        return {
          data: result.data,
          error: null,
          fromCache: result.notModified ? true : false,
          notModified: result.notModified,
        };
      }

      if (staleCached && !forceRefresh) {
        this.snapshotRevision = staleCached.data.revision;
        return { data: staleCached.data, error: null, fromCache: true, stale: true };
      }

      return {
        data: null,
        error: result.error ?? error('NETWORK_ERROR', 'Unable to fetch snapshot manifest.'),
      };
    });
  }

  async getHomepageSnapshot(
    forceRefresh = false,
    manifestOverride?: SnapshotManifest
  ): Promise<ApiResult<HomepageSnapshot>> {
    let manifestData = manifestOverride;
    let manifestStale = false;
    if (!manifestData) {
      const manifest = await this.getSnapshotManifest(forceRefresh);
      if (!manifest.data) return manifest as ApiResult<HomepageSnapshot>;
      manifestData = manifest.data;
      manifestStale = Boolean(manifest.stale);
    }
    this.snapshotRevision = manifestData.revision;
    const result = await this.cached(
      `snapshot:homepage:${manifestData.revision}`,
      isHomepageSnapshot,
      24 * 60 * 60_000,
      () =>
        this.request(
          `${PUBLIC_CONTENT_BASE_URL}/${manifestData!.resources.homepage}`,
          isHomepageSnapshot,
          undefined,
          undefined,
          forceRefresh
        ),
      manifestData.revision,
      forceRefresh
    );
    if (result.data) {
      PublicApiClient.registerFeedItems(result.data.events);
      PublicApiClient.registerFeedItems(result.data.trending);
      PublicApiClient.registerFeedItems(result.data.featured.map((f: any) => f?.events || f));
    }
    return manifestStale && result.data ? { ...result, stale: true } : result;
  }

  async getHomepageWithSnapshot(forceRefresh = false): Promise<ApiResult<HomepageBundle>> {
    const live = await this.getHomepage(forceRefresh);
    if (live.data) return live;
    const snapshot = await this.getHomepageSnapshot(forceRefresh);
    return snapshot.data ? snapshot : live;
  }

  async getEventsCatalogueSnapshot(
    forceRefresh = false,
    manifestOverride?: SnapshotManifest
  ): Promise<ApiResult<EventsCatalogueSnapshot>> {
    let manifestData = manifestOverride;
    let manifestStale = false;
    if (!manifestData) {
      const manifest = await this.getSnapshotManifest(forceRefresh);
      if (!manifest.data) return manifest as ApiResult<EventsCatalogueSnapshot>;
      manifestData = manifest.data;
      manifestStale = Boolean(manifest.stale);
    }
    const result = await this.cached(
      `snapshot:catalogue:${manifestData.revision}`,
      isCatalogueSnapshot,
      24 * 60 * 60_000,
      () =>
        this.request(
          `${PUBLIC_CONTENT_BASE_URL}/${manifestData!.resources.catalogue}`,
          isCatalogueSnapshot,
          undefined,
          undefined,
          forceRefresh
        ),
      manifestData.revision,
      forceRefresh
    );
    if (result.data) {
      PublicApiClient.registerFeedItems(result.data.events);
    }
    return manifestStale && result.data ? { ...result, stale: true } : result;
  }

  async getHomepageBundleFromSnapshot(forceRefresh = false): Promise<ApiResult<HomepageBundle>> {
    const manifest = await this.getSnapshotManifest(forceRefresh);
    if (!manifest.data) {
      return { data: null, error: manifest.error };
    }
    const [homepageSnapshot, catalogueSnapshot] = await Promise.all([
      this.getHomepageSnapshot(forceRefresh, manifest.data),
      this.getEventsCatalogueSnapshot(forceRefresh, manifest.data),
    ]);
    if (homepageSnapshot.data && catalogueSnapshot.data) {
      const merged: HomepageBundle = {
        ...homepageSnapshot.data,
        events: catalogueSnapshot.data.events.map(catalogueEventToFeedItem),
      };
      PublicApiClient.registerFeedItems(merged.events);
      return {
        data: merged,
        error: null,
        fromCache: Boolean(homepageSnapshot.fromCache && catalogueSnapshot.fromCache),
        stale: Boolean(manifest.stale || homepageSnapshot.stale || catalogueSnapshot.stale),
      };
    }
    return {
      data: null,
      error: homepageSnapshot.error || catalogueSnapshot.error || error('NETWORK_ERROR', 'Snapshot bundle unavailable.'),
    };
  }

  async getEventsCatalogueWithSnapshot(): Promise<ApiResult<EventsCatalogueSnapshot>> {
    const snapshot = await this.getEventsCatalogueSnapshot();
    if (snapshot.data) return snapshot;
    return snapshot;
  }

  async getCategoriesSnapshot(): Promise<ApiResult<CategoriesSnapshot>> {
    const manifest = await this.getSnapshotManifest();
    if (!manifest.data) return manifest as ApiResult<CategoriesSnapshot>;
    return this.cached(
      `snapshot:categories:${manifest.data.revision}`,
      isCategoriesSnapshot,
      24 * 60 * 60_000,
      () => this.request(`${PUBLIC_CONTENT_BASE_URL}/${manifest.data!.resources.categories}`, isCategoriesSnapshot),
      manifest.data.revision,
    );
  }

  async getEventDetailsWithSnapshot(identifier: string): Promise<ApiResult<EventDetails>> {
    const snapshot = await this.getSnapshotManifest();
    if (snapshot.data) {
      const detailUrl = `${PUBLIC_CONTENT_BASE_URL}/${snapshot.data.resources.event_details_dir.replace(/\/+$/, '')}/${encodeURIComponent(identifier)}.json`;
      const detail = await this.request(
        detailUrl,
        (val): val is { event: EventDetails } | EventDetails => isSnapshotDetailPayload(val) || isDetails(val)
      );
      if (detail.data) {
        const unwrapped = 'event' in detail.data && (detail.data as any).event
          ? ((detail.data as any).event as EventDetails)
          : (detail.data as EventDetails);
        return { data: unwrapped, error: null };
      }
    }
    return { data: null, error: error('HTTP_ERROR', 'This event could not be found.', { status: 404 }) };
  }

  invalidate(): void {
    this.cache.clearMemory();
    this.snapshotRevision = undefined;
  }
}
