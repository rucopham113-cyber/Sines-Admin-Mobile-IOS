import { invoke } from '@tauri-apps/api/core';
import { fetchLibraryChunkFromSupabase, saveLibraryChunkToSupabase } from './supabase';
import {
  HubcapGame,
  HubcapLibraryResponse,
  HubcapStatusResponse,
  SteamAppDetailsData
} from '../types';

const HUBCAP_BASE_URL = 'https://hubcapmanifest.com/api/v1';

// Check if running inside Tauri desktop environment
function isTauri(): boolean {
  return typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);
}

let inMemoryToken: string | null = null;
let inMemoryRyuuToken: string | null = null;

export function setActiveToken(token: string | null): void {
  inMemoryToken = token;
  if (token) {
    localStorage.setItem('hubcap_api_key', token.trim());
  }
}

export function getStoredHubcapKey(): string {
  if (inMemoryToken) return inMemoryToken;
  return localStorage.getItem('hubcap_api_key') || '';
}

export function setStoredHubcapKey(key: string): void {
  inMemoryToken = key.trim();
  localStorage.setItem('hubcap_api_key', key.trim());
}

export function setActiveRyuuToken(token: string | null): void {
  inMemoryRyuuToken = token;
  if (token) {
    localStorage.setItem('ryuu_api_key', token.trim());
  }
}

export function getStoredRyuuKey(): string {
  if (inMemoryRyuuToken) return inMemoryRyuuToken;
  const stored = localStorage.getItem('ryuu_api_key');
  if (stored && stored.trim().length > 0) return stored.trim();
  // Default fallback key provided by user if none is set yet
  return '1MtzVV5WuYptmyQa';
}

export function setStoredRyuuKey(key: string): void {
  inMemoryRyuuToken = key.trim();
  localStorage.setItem('ryuu_api_key', key.trim());
}

export interface FetchLibraryParams {
  limit?: number;
  offset?: number;
  search?: string;
  sortBy?: string;
  includeAdult?: boolean;
  bypassCache?: boolean;
}

// ============================================================================
// SMART MULTI-TIER CACHE & PREFETCH SYSTEM
// Hubcap server takes ~8.5-9s per query regardless of limit due to database size (171k+ games).
// By grouping into chunks of 64 items (4 pages of 16 games), caching them locally and in-memory,
// and prefetching adjacent chunks in the background, pages load INSTANTLY (0ms) on clicks.
// ============================================================================

const CHUNK_SIZE = 64; // 4 pages of 16 games
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes: cache is fresh
const STALE_MAX_MS = 7 * 24 * 60 * 60 * 1000; // older entries are still shown instantly, then refreshed in background

interface CacheEntry {
  games: HubcapGame[];
  total_count: number;
  timestamp: number;
}

export function getSteamHeaderUrl(appId: string | number): string {
  const cleanId = String(appId).trim();
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${cleanId}/header.jpg`;
}

export function getSteamFallbackHeaderUrl(appId: string | number): string {
  const cleanId = String(appId).trim();
  return `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${cleanId}/header.jpg`;
}

function normalizeGames(games: HubcapGame[]): HubcapGame[] {
  if (!Array.isArray(games)) return [];
  return games.map((g) => {
    let img = (g.header_image || '').trim();
    if (!img || !img.startsWith('http')) {
      img = getSteamHeaderUrl(g.game_id);
    }
    return {
      ...g,
      header_image: img,
    };
  });
}

const memoryCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<any>>();

function getStorageCacheKey(key: string): string {
  return `hubcap_cache_v6_${key}`;
}

function readStorageCache(key: string, allowStale = false): CacheEntry | null {
  try {
    const raw = localStorage.getItem(getStorageCacheKey(key));
    if (!raw) return null;
    const parsed: CacheEntry = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.games)) return null;
    const age = Date.now() - parsed.timestamp;
    if (age > (allowStale ? STALE_MAX_MS : CACHE_TTL_MS)) {
      localStorage.removeItem(getStorageCacheKey(key));
      return null;
    }
    parsed.games = normalizeGames(parsed.games);
    return parsed;
  } catch {
    return null;
  }
}

function writeStorageCache(key: string, entry: CacheEntry): void {
  try {
    localStorage.setItem(getStorageCacheKey(key), JSON.stringify(entry));
  } catch {
    // Quota exceeded: prune older cache keys
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('hubcap_cache_')) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(getStorageCacheKey(key), JSON.stringify(entry));
    } catch {
      // Ignore fallback if still fails
    }
  }
}

export function clearHubcapCache(): void {
  memoryCache.clear();
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('hubcap_cache_')) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => localStorage.removeItem(k));
  } catch {}
}

/**
 * Returns cached games for the default initial view (page 1) synchronously if available,
 * allowing instant 0ms first render without waiting for network.
 */
export function getInitialCachedGames(): { games: HubcapGame[]; total_count: number } | null {
  const defaultKey = 'chunk___updated_true_0';
  const mem = memoryCache.get(defaultKey);
  if (mem && mem.games?.length >= 16) {
    return { games: mem.games.slice(0, 16), total_count: mem.total_count };
  }
  const disk = readStorageCache(defaultKey, true);
  if (disk && disk.games?.length >= 16) {
    memoryCache.set(defaultKey, disk);
    return { games: disk.games.slice(0, 16), total_count: disk.total_count };
  }
  return null;
}

async function rawFetchHubcapLibrary(
  params: { limit: number; offset: number; search?: string; sortBy?: string; includeAdult?: boolean }
): Promise<HubcapLibraryResponse> {
  const apiKey = getStoredHubcapKey();
  const limit = params.limit;
  const offset = params.offset;
  const search = params.search?.trim() || '';
  const sortBy = params.sortBy || 'updated';
  const includeAdult = params.includeAdult ?? true;

  if (isTauri()) {
    try {
      const res = await invoke<HubcapLibraryResponse>('hubcap_get_library', {
        apiKey: apiKey || null,
        limit,
        offset,
        search: search || null,
        sortBy: sortBy || null,
        includeAdult,
      });
      if (res && res.games) {
        res.games = normalizeGames(res.games);
      }
      return res;
    } catch (err: unknown) {
      console.warn('Tauri invoke hubcap_get_library failed, falling back:', err);
      throw new Error(typeof err === 'string' ? err : (err as Error).message);
    }
  }

  // Fallback for standard browser environment
  const query = new URLSearchParams({
    limit: limit.toString(),
    offset: offset.toString(),
    sort_by: sortBy,
    include_adult: includeAdult ? 'true' : 'false',
  });
  if (search) {
    query.set('search', search);
  }

  const headers: Record<string, string> = {
    'Accept': 'application/json',
  };
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  const res = await fetch(`${HUBCAP_BASE_URL}/library?${query.toString()}`, {
    method: 'GET',
    headers,
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Hubcap API error (${res.status}): ${errorText || res.statusText}`);
  }

  const data: HubcapLibraryResponse = await res.json();
  if (data && data.games) {
    data.games = normalizeGames(data.games);
  }
  return data;
}

function prefetchNeighborChunks(opts: {
  search: string;
  sortBy: string;
  includeAdult: boolean;
  chunkOffset: number;
  totalCount: number;
}) {
  const { search, sortBy, includeAdult, chunkOffset, totalCount } = opts;
  const offsets = [chunkOffset + CHUNK_SIZE, chunkOffset - CHUNK_SIZE].filter(
    (o) => o >= 0 && o < totalCount
  );
  for (const o of offsets) {
    const key = `chunk_${search}_${sortBy}_${includeAdult}_${o}`;
    if (!memoryCache.has(key) && !readStorageCache(key)) {
      refreshChunk(key, { search, sortBy, includeAdult, chunkOffset: o });
    }
  }
}

// In-flight key includes auth state so a token-less early request is never reused by a keyed one.
function flightKey(chunkKey: string): string {
  return `${chunkKey}|${getStoredHubcapKey() ? 'auth' : 'anon'}`;
}

function storeChunk(chunkKey: string, entry: CacheEntry) {
  memoryCache.set(chunkKey, entry);
  writeStorageCache(chunkKey, entry);
}

/**
 * Refreshes one chunk in the background. Tries the shared Supabase cache first (fast);
 * only calls the slow Hubcap API if the shared copy is missing or stale, then shares the result.
 */
function refreshChunk(
  chunkKey: string,
  p: { search: string; sortBy: string; includeAdult: boolean; chunkOffset: number }
) {
  const fKey = flightKey(chunkKey);
  if (inFlightRequests.has(fKey)) return;
  const pr = (async () => {
    const shared = await fetchLibraryChunkFromSupabase(chunkKey);
    if (shared && shared.games.length && Date.now() - shared.timestamp <= CACHE_TTL_MS) {
      storeChunk(chunkKey, {
        games: normalizeGames(shared.games),
        total_count: shared.total_count,
        timestamp: shared.timestamp,
      });
      return;
    }
    const res = await rawFetchHubcapLibrary({
      limit: CHUNK_SIZE,
      offset: p.chunkOffset,
      search: p.search,
      sortBy: p.sortBy,
      includeAdult: p.includeAdult,
    });
    if (res && res.games) {
      const entry: CacheEntry = {
        games: res.games,
        total_count: res.total_count ?? res.games.length,
        timestamp: Date.now(),
      };
      storeChunk(chunkKey, entry);
      shareChunk(chunkKey, p.search, entry);
    }
  })()
    .catch(() => {})
    .finally(() => {
      inFlightRequests.delete(fKey);
    });
  inFlightRequests.set(fKey, pr);
}

function shareChunk(chunkKey: string, search: string, entry: CacheEntry) {
  if (search.length > 60) return;
  saveLibraryChunkToSupabase(chunkKey, entry.games, entry.total_count);
}
export async function fetchHubcapLibrary(params: FetchLibraryParams = {}): Promise<HubcapLibraryResponse> {
  const limit = params.limit ?? 16;
  const offset = params.offset ?? 0;
  const search = params.search?.trim() || '';
  const sortBy = params.sortBy || 'updated';
  const includeAdult = params.includeAdult ?? true;
  const bypassCache = params.bypassCache ?? false;

  // Use 64-game chunk caching when limit is 16 (standard 4-column store)
  if (limit === 16) {
    const chunkOffset = Math.floor(offset / CHUNK_SIZE) * CHUNK_SIZE;
    const indexInChunk = offset - chunkOffset;
    const chunkKey = `chunk_${search}_${sortBy}_${includeAdult}_${chunkOffset}`;

    // 1. Serve cache instantly (stale-while-revalidate) if not bypassing
    if (!bypassCache) {
      let cached = memoryCache.get(chunkKey);
      if (!cached) {
        cached = readStorageCache(chunkKey, true) || undefined;
        if (cached) memoryCache.set(chunkKey, cached);
      }

      if (cached && Array.isArray(cached.games)) {
        if (Date.now() - cached.timestamp > CACHE_TTL_MS) {
          refreshChunk(chunkKey, { search, sortBy, includeAdult, chunkOffset });
        } else {
          prefetchNeighborChunks({ search, sortBy, includeAdult, chunkOffset, totalCount: cached.total_count });
        }

        return {
          status: 'success',
          games: cached.games.slice(indexInChunk, indexInChunk + 16),
          total_count: cached.total_count,
          limit: 16,
          offset,
          search: search || null,
          sort_by: sortBy,
          timestamp: new Date().toISOString(),
        };
      }
    }

    // 2a. Shared cache on Supabase (fast) before the slow Hubcap API
    if (!bypassCache) {
      const shared = await fetchLibraryChunkFromSupabase(chunkKey);
      if (shared && shared.games.length && Date.now() - shared.timestamp <= STALE_MAX_MS) {
        const entry: CacheEntry = {
          games: normalizeGames(shared.games),
          total_count: shared.total_count,
          timestamp: shared.timestamp,
        };
        storeChunk(chunkKey, entry);
        if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
          refreshChunk(chunkKey, { search, sortBy, includeAdult, chunkOffset });
        } else {
          prefetchNeighborChunks({ search, sortBy, includeAdult, chunkOffset, totalCount: entry.total_count });
        }
        return {
          status: 'success',
          games: entry.games.slice(indexInChunk, indexInChunk + 16),
          total_count: entry.total_count,
          limit: 16,
          offset,
          search: search || null,
          sort_by: sortBy,
          timestamp: new Date().toISOString(),
        };
      }
    }

    // 2b. Fetch chunk from Hubcap with in-flight deduplication
    const fKey = flightKey(chunkKey);
    let reqPromise = inFlightRequests.get(fKey);
    if (!reqPromise) {
      reqPromise = rawFetchHubcapLibrary({
        limit: CHUNK_SIZE,
        offset: chunkOffset,
        search,
        sortBy,
        includeAdult,
      }).finally(() => {
        inFlightRequests.delete(fKey);
      });
      inFlightRequests.set(fKey, reqPromise);
    }

    const chunkRes = await reqPromise;

    const entry: CacheEntry = {
      games: chunkRes.games || [],
      total_count: chunkRes.total_count ?? (chunkRes.games ? chunkRes.games.length : 0),
      timestamp: Date.now(),
    };
    storeChunk(chunkKey, entry);
    if (entry.games.length) shareChunk(chunkKey, search, entry);

    // Trigger prefetch for next chunk
    prefetchNeighborChunks({ search, sortBy, includeAdult, chunkOffset, totalCount: entry.total_count });

    return {
      status: 'success',
      games: entry.games.slice(indexInChunk, indexInChunk + 16),
      total_count: entry.total_count,
      limit: 16,
      offset,
      search: search || null,
      sort_by: sortBy,
      timestamp: new Date().toISOString(),
    };
  }

  // Fallback for custom limits
  return rawFetchHubcapLibrary({ limit, offset, search, sortBy, includeAdult });
}

export async function fetchGameStatus(appId: string): Promise<HubcapStatusResponse> {
  const apiKey = getStoredHubcapKey();

  if (isTauri()) {
    try {
      const res = await invoke<HubcapStatusResponse>('hubcap_get_status', {
        apiKey: apiKey || null,
        appId,
      });
      return res;
    } catch (err: unknown) {
      throw new Error(typeof err === 'string' ? err : (err as Error).message);
    }
  }

  const headers: Record<string, string> = {
    'Accept': 'application/json',
  };
  if (apiKey) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  const res = await fetch(`${HUBCAP_BASE_URL}/status/${encodeURIComponent(appId)}`, {
    method: 'GET',
    headers,
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Hubcap API error (${res.status}): ${errorText || res.statusText}`);
  }

  return await res.json();
}

const steamDetailsCache = new Map<string, SteamAppDetailsData>();
const steamDetailsInFlight = new Map<string, Promise<SteamAppDetailsData | null>>();

function hasRichSteamDetails(data: SteamAppDetailsData | null): boolean {
  if (!data) return false;
  return Boolean(
    data.detailed_description ||
      data.about_the_game ||
      (data.screenshots && data.screenshots.length > 0) ||
      (data.movies && data.movies.length > 0) ||
      data.pc_requirements
  );
}

/**
 * Fetch game details (Trailer, Name, Description) from Steam Store API
 * https://store.steampowered.com/api/appdetails?appids={APP_ID}
 */
export async function fetchSteamAppDetails(appId: string): Promise<SteamAppDetailsData | null> {
  const cleanId = String(appId).trim();
  if (!cleanId) return null;

  const cached = steamDetailsCache.get(cleanId);
  if (cached) return cached;

  const existingReq = steamDetailsInFlight.get(cleanId);
  if (existingReq) return existingReq;

  const work = (async (): Promise<SteamAppDetailsData | null> => {
    // Helper to extract data from Steam Store API response format
    const extractData = (res: any): SteamAppDetailsData | null => {
      if (!res) return null;
      let dataObj = res;
      if (typeof dataObj === 'string') {
        try {
          dataObj = JSON.parse(dataObj);
        } catch {
          return null;
        }
      }
      // Check direct key or first value
      const entry =
        dataObj[cleanId] ||
        (typeof dataObj === 'object' && dataObj !== null ? (Object.values(dataObj)[0] as any) : null);

      if (entry && entry.success && entry.data) {
        return entry.data;
      }
      // If response was already the data object
      if (dataObj.steam_appid || dataObj.name) {
        return dataObj;
      }
      return null;
    };

    const fetchViaJina = async (): Promise<SteamAppDetailsData | null> => {
      for (const params of ['cc=vn&l=vietnamese', 'cc=us&l=english']) {
        try {
          const res = await fetch(
            `https://r.jina.ai/https://store.steampowered.com/api/appdetails?appids=${cleanId}&${params}`
          );
          if (!res.ok) continue;
          const body = await res.text();
          const prefix = `{"${cleanId}":`;
          const start = body.indexOf(prefix);
          const end = body.lastIndexOf('}');
          if (start >= 0 && end > start) {
            const rawJson = body
              .slice(start, end + 1)
              .replace(/shared\.akamai\.steamstatic\.com/g, 'shared.fastly.steamstatic.com')
              .replace(/steamcdn-a\.akamaihd\.net/g, 'cdn.cloudflare.steamstatic.com');
            const data = extractData(JSON.parse(rawJson));
            if (hasRichSteamDetails(data)) return data;
          }
        } catch {}
      }
      return null;
    };

    // 1. Primary (100% r.jina.ai): fast, unblocked in Vietnam with zero direct-Steam timeout
    const jinaData = await fetchViaJina();
    if (hasRichSteamDetails(jinaData)) {
      steamDetailsCache.set(cleanId, jinaData!);
      return jinaData;
    }

    // 2. Fallback: Tauri native command / basic stub
    if (isTauri()) {
      try {
        const res = await invoke<any>('steam_get_app_details', {
          appId: cleanId,
          app_id: cleanId,
        });
        const tauriData = extractData(res);
        if (hasRichSteamDetails(tauriData)) {
          steamDetailsCache.set(cleanId, tauriData!);
          return tauriData;
        }
        if (tauriData) return tauriData;
      } catch (err) {
        console.warn('Tauri invoke steam_get_app_details failed:', err);
      }

      return {
        steam_appid: Number(cleanId) || 0,
        name: `Steam App ${cleanId}`,
        header_image: getSteamHeaderUrl(cleanId),
      };
    }

    for (const params of ['cc=vn&l=vietnamese', 'cc=us&l=vietnamese', 'cc=us&l=english']) {
      try {
        const res = await fetch(`/steam-store/api/appdetails?appids=${cleanId}&${params}`);
        if (res.ok) {
          const json = await res.json();
          const data = extractData(json);
          if (data) {
            if (hasRichSteamDetails(data)) steamDetailsCache.set(cleanId, data);
            return data;
          }
        }
      } catch {}
    }

    // 3. Tertiary: Direct fetch with US catalog fallback
    try {
      const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${cleanId}&cc=us&l=english`);
      if (res.ok) {
        const json = await res.json();
        const data = extractData(json);
        if (data) {
          if (hasRichSteamDetails(data)) steamDetailsCache.set(cleanId, data);
          return data;
        }
      }
    } catch {}

    return {
      steam_appid: Number(cleanId) || 0,
      name: `Steam App ${cleanId}`,
      header_image: getSteamHeaderUrl(cleanId),
    };
  })().finally(() => {
    steamDetailsInFlight.delete(cleanId);
  });

  steamDetailsInFlight.set(cleanId, work);
  return work;
}

/**
 * Batch-fetch Steam price_overview for many App IDs (chunks of 50 with cc=vn + cc=us fallback).
 */
export async function fetchSteamBatchPrices(
  appIds: string[]
): Promise<Record<string, NonNullable<SteamAppDetailsData['price_overview']>>> {
  const cleanIds = Array.from(
    new Set(appIds.map((id) => String(id).trim()).filter((id) => /^\d+$/.test(id)))
  );
  if (cleanIds.length === 0) return {};

  if (isTauri()) {
    try {
      const res = await invoke<Record<string, NonNullable<SteamAppDetailsData['price_overview']>>>(
        'steam_get_batch_prices',
        { appIds: cleanIds, app_ids: cleanIds }
      );
      return res && typeof res === 'object' ? res : {};
    } catch (err) {
      console.warn('Tauri invoke steam_get_batch_prices failed:', err);
      return {};
    }
  }

  const out: Record<string, NonNullable<SteamAppDetailsData['price_overview']>> = {};
  const parseBatch = (
    json: Record<string, { success?: boolean; data?: { price_overview?: SteamAppDetailsData['price_overview'] } }>
  ) => {
    for (const [id, entry] of Object.entries(json || {})) {
      const po = entry?.success ? entry?.data?.price_overview : undefined;
      if (po) out[id] = po;
    }
  };

  for (let i = 0; i < cleanIds.length; i += 50) {
    const chunk = cleanIds.slice(i, i + 50);
    try {
      const res = await fetch(
        `/steam-store/api/appdetails?appids=${chunk.join(',')}&filters=price_overview&cc=vn`
      );
      if (res.ok) parseBatch(await res.json());
    } catch {}

    const missing = chunk.filter((id) => !out[id]);
    if (missing.length > 0) {
      try {
        const resUs = await fetch(
          `/steam-store/api/appdetails?appids=${missing.join(',')}&filters=price_overview&cc=us`
        );
        if (resUs.ok) parseBatch(await resUs.json());
      } catch {}
    }
  }

  return out;
}

/**
 * Download standard Steam Depot Manifest Lua script for the specified game
 */
export function downloadLuaScript(gameId: string, gameName: string): void {
  const cleanName = gameName.trim();
  const fileContent = `-- Steam Depot Manifest Lua
-- Game: ${cleanName}
-- App ID: ${gameId}
-- Generated at: ${new Date().toISOString()}

addappid(${gameId})
`;

  const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${gameId}.lua`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

// Fallback preview data when user is offline or hasn't added an API key yet
export const DEMO_GAMES: HubcapGame[] = [
  {
    game_id: "440",
    game_name: "Team Fortress 2",
    header_image: "https://cdn.cloudflare.steamstatic.com/steam/apps/440/header.jpg",
    uploaded_date: "2025-10-18T12:34:56",
    manifest_available: true,
    manifest_size: 15728640,
    manifest_updated: "2025-10-18T14:22:10",
    app_type: "game"
  },
  {
    game_id: "400",
    game_name: "Portal",
    header_image: "https://cdn.cloudflare.steamstatic.com/steam/apps/400/header.jpg",
    uploaded_date: "2025-09-12T08:15:20",
    manifest_available: true,
    manifest_size: 24508928,
    manifest_updated: "2025-09-12T10:00:00",
    app_type: "game"
  },
  {
    game_id: "730",
    game_name: "Counter-Strike 2",
    header_image: "https://cdn.cloudflare.steamstatic.com/steam/apps/730/header.jpg",
    uploaded_date: "2026-01-10T15:45:00",
    manifest_available: true,
    manifest_size: 35651584,
    manifest_updated: "2026-01-11T09:12:30",
    app_type: "game"
  },
  {
    game_id: "1091500",
    game_name: "Cyberpunk 2077",
    header_image: "https://cdn.cloudflare.steamstatic.com/steam/apps/1091500/header.jpg",
    uploaded_date: "2026-03-01T18:20:00",
    manifest_available: true,
    manifest_size: 89128960,
    manifest_updated: "2026-03-02T11:00:00",
    app_type: "game"
  },
  {
    game_id: "1245620",
    game_name: "ELDEN RING",
    header_image: "https://cdn.cloudflare.steamstatic.com/steam/apps/1245620/header.jpg",
    uploaded_date: "2026-02-14T20:10:00",
    manifest_available: true,
    manifest_size: 62914560,
    manifest_updated: "2026-02-15T04:30:00",
    app_type: "game"
  },
  {
    game_id: "271590",
    game_name: "Grand Theft Auto V",
    header_image: "https://cdn.cloudflare.steamstatic.com/steam/apps/271590/header.jpg",
    uploaded_date: "2026-01-20T11:00:00",
    manifest_available: true,
    manifest_size: 115343360,
    manifest_updated: "2026-01-21T02:15:00",
    app_type: "game"
  }
];
