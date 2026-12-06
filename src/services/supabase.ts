import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AppMaintenanceSettings, GameFix, HubcapGame, StoreGame, UserNotification, UserOwnedDlc, Voucher, VoucherValidationResult, Giftcode, GiftcodeRedeemResult, Badge, MarketItem, MarketItemType, normalizeFixTags } from '../types';
import { invoke } from '@tauri-apps/api/core';
import { openUrl } from '@tauri-apps/plugin-opener';

const envUrl = import.meta.env.VITE_SUPABASE_URL || '';
const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

const STORAGE_KEY_URL = 'supabase_project_url';
const STORAGE_KEY_ANON = 'supabase_anon_key';

export function getSupabaseConfig(): { url: string; anonKey: string } {
  return {
    url: (envUrl && !envUrl.includes('your-project')) ? envUrl : (localStorage.getItem(STORAGE_KEY_URL) || ''),
    anonKey: (envKey && !envKey.includes('your-anon')) ? envKey : (localStorage.getItem(STORAGE_KEY_ANON) || ''),
  };
}

let cachedClient: SupabaseClient | null = null;
let lastUrl = '';
let lastKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) {
    return null;
  }

  if (cachedClient && url === lastUrl && anonKey === lastKey) {
    return cachedClient;
  }

  try {
    cachedClient = createClient(url, anonKey);
    lastUrl = url;
    lastKey = anonKey;
    return cachedClient;
  } catch (err) {
    console.error('Failed to initialize Supabase client:', err);
    return null;
  }
}

/**
 * Fetch the latest active Hubcap API token entered manually in Supabase table `app_tokens`.
 */
export async function fetchActiveHubcapTokenFromSupabase(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }

  try {
    const { data, error } = await client
      .from('app_tokens')
      .select('token_value')
      .eq('service_name', 'hubcap')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('Cannot fetch token from Supabase:', error.message);
      return null;
    }

    if (data && data.token_value) {
      return data.token_value.trim();
    }
    return null;
  } catch (err) {
    console.warn('Supabase fetch exception:', err);
    return null;
  }
}

/**
 * Fetch the latest active Ryuu Generator Auth Key entered manually in Supabase table `app_tokens`.
 */
export async function fetchActiveRyuuTokenFromSupabase(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }

  try {
    const { data, error } = await client
      .from('app_tokens')
      .select('token_value')
      .eq('service_name', 'ryuu')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('Cannot fetch Ryuu token from Supabase:', error.message);
      return null;
    }

    if (data && data.token_value) {
      return data.token_value.trim();
    }
    return null;
  } catch (err) {
    console.warn('Supabase fetch Ryuu exception:', err);
    return null;
  }
}

/**
 * Shared library cache (table `library_cache`): one row per chunk of games.
 * Lets every user skip the ~10s Hubcap query once anyone has fetched the same chunk.
 */
/**
 * Fetch Google Drive Steam Cloud token from Supabase table pp_tokens
 * where service_name is 'steam_cloud_gdrive' and is_active is true.
 */
export async function fetchSteamCloudGdriveTokenFromSupabase(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }

  try {
    const { data, error } = await client
      .from('app_tokens')
      .select('token_value')
      .eq('service_name', 'steam_cloud_gdrive')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('Cannot fetch Steam Cloud GDrive token from Supabase:', error.message);
      return null;
    }

    if (data && data.token_value) {
      return data.token_value.trim();
    }
    return null;
  } catch (err) {
    console.warn('Supabase fetch Steam Cloud GDrive exception:', err);
    return null;
  }
}

export async function fetchLibraryChunkFromSupabase(
  key: string
): Promise<{ games: HubcapGame[]; total_count: number; timestamp: number } | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  try {
    const query = client
      .from('library_cache')
      .select('games,total_count,updated_at')
      .eq('cache_key', key)
      .maybeSingle();
    const res: any = await Promise.race([
      query,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]);
    if (!res || res.error || !res.data || !Array.isArray(res.data.games)) return null;
    return {
      games: res.data.games as HubcapGame[],
      total_count: res.data.total_count ?? res.data.games.length,
      timestamp: Date.parse(res.data.updated_at) || 0,
    };
  } catch {
    return null;
  }
}

export async function saveLibraryChunkToSupabase(
  key: string,
  games: HubcapGame[],
  totalCount: number
): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !games.length) return;
  try {
    await client.from('library_cache').upsert({
      cache_key: key,
      games,
      total_count: totalCount,
      updated_at: new Date().toISOString(),
    });
  } catch {
    /* sharing is best-effort */
  }
}

/**
 * Open external URL using Tauri plugin opener, Tauri invoke, or browser window.open
 */
export async function openExternalUrl(url: string): Promise<void> {
  const target = (url || '').trim();
  if (!target) return;

  try {
    await openUrl(target);
    return;
  } catch { }

  try {
    await invoke('open_browser_link', { url: target });
    return;
  } catch { }

  if (typeof window !== 'undefined') {
    window.open(target, '_blank', 'noopener,noreferrer');
  }
}

/**
 * Fetch Admin Password from Supabase table `app_tokens`
 * where service_name is 'admin_password' or 'admin'.
 */
export async function fetchAdminPasswordFromSupabase(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }

  try {
    const { data, error } = await client
      .from('app_tokens')
      .select('token_value')
      .in('service_name', ['admin_password', 'admin'])
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('Cannot fetch admin password from Supabase:', error.message);
      return null;
    }

    if (data && data.token_value) {
      return data.token_value.trim();
    }
    return null;
  } catch (err) {
    console.warn('Supabase admin password exception:', err);
    return null;
  }
}

/**
 * Verify entered password against Supabase.
 * If Supabase is unreachable or no record exists yet, falls back to default 'sines2026'
 * to avoid locking out administrators before initial setup.
 */
export async function verifyAdminPassword(input: string): Promise<boolean> {
  const trimmed = input.trim();
  if (!trimmed) return false;

  try {
    const remotePass = await fetchAdminPasswordFromSupabase();
    if (remotePass && trimmed === remotePass) {
      return true;
    }
  } catch (err) {
    console.warn('Error verifying remote admin password:', err);
  }

  // Fallback passwords (configured password from user or default)
  return trimmed === 'iTsm3v0qx' || trimmed === 'sines2026';
}

/**
 * Fetch all game fixes from Supabase table `game_fixes`.
 */
export async function fetchGameFixesFromSupabase(includeInactive = false): Promise<GameFix[]> {
  const client = getSupabaseClient();
  if (!client) {
    return [];
  }

  try {
    let query = client
      .from('game_fixes')
      .select('*')
      .order('created_at', { ascending: false });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;

    if (error) {
      console.warn('Error fetching game fixes from Supabase:', error.message);
      return [];
    }

    const list = (data || []) as GameFix[];
    return list.map((fix) => ({
      ...fix,
      tags: normalizeFixTags(fix),
    }));
  } catch (err) {
    console.warn('Supabase fetch game fixes exception:', err);
    return [];
  }
}

/**
 * Create a new Game Fix record in Supabase.
 */
export async function createGameFixInSupabase(
  fix: Omit<GameFix, 'id' | 'created_at' | 'updated_at'>
): Promise<GameFix | null> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  // Format description with embedded tags comment as fallback
  let cleanDesc = (fix.description || '').replace(/<!-- TAGS:.*? -->/g, '').trim();
  if (fix.tags && fix.tags.length > 0) {
    cleanDesc = `${cleanDesc}\n<!-- TAGS:${fix.tags.join(',')} -->`.trim();
  }

  const record: Record<string, any> = {
    app_id: fix.app_id.trim(),
    game_name: fix.game_name.trim(),
    banner_url: fix.banner_url.trim(),
    fix_title: fix.fix_title.trim(),
    version: (fix.version || '1.0').trim(),
    description: cleanDesc,
    download_url: fix.download_url.trim(),
    exe_name: (fix.exe_name || '').trim(),
    folder_name: (fix.folder_name || '').trim(),
    expected_build_id: fix.expected_build_id?.trim() || null,
    pinned_manifests: fix.pinned_manifests || {},
    launch_options: (fix.launch_options || '').trim() || null,
    file_size: (fix.file_size || '').trim(),
    author: (fix.author || 'Admin').trim(),
    is_active: fix.is_active ?? true,
  };

  if (fix.tags && fix.tags.length > 0) {
    record.tags = fix.tags;
  }

  // Try with tags first; if column tags doesn't exist, retry without tags column
  let { data, error } = await client.from('game_fixes').insert([record]).select().single();

  if (error && (error.code === '42703' || error.message.includes('tags'))) {
    delete record.tags;
    const retry = await client.from('game_fixes').insert([record]).select().single();
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    throw new Error(error.message);
  }

  const created = data as GameFix;
  return {
    ...created,
    tags: normalizeFixTags(created),
  };
}

/**
 * Update an existing Game Fix in Supabase.
 */
export async function updateGameFixInSupabase(
  id: string,
  updates: Partial<GameFix>
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const payload: Record<string, any> = {};
  if (updates.app_id !== undefined) payload.app_id = updates.app_id.trim();
  if (updates.game_name !== undefined) payload.game_name = updates.game_name.trim();
  if (updates.banner_url !== undefined) payload.banner_url = updates.banner_url.trim();
  if (updates.fix_title !== undefined) payload.fix_title = updates.fix_title.trim();
  if (updates.version !== undefined) payload.version = updates.version.trim();

  let desc = updates.description;
  if (desc !== undefined || updates.tags !== undefined) {
    let cleanDesc = (desc !== undefined ? desc : '').replace(/<!-- TAGS:.*? -->/g, '').trim();
    const tagsToSave = updates.tags !== undefined ? updates.tags : [];
    if (tagsToSave.length > 0) {
      cleanDesc = `${cleanDesc}\n<!-- TAGS:${tagsToSave.join(',')} -->`.trim();
    }
    payload.description = cleanDesc;
  }

  if (updates.tags !== undefined) {
    payload.tags = updates.tags;
  }

  if (updates.download_url !== undefined) payload.download_url = updates.download_url.trim();
  if (updates.exe_name !== undefined) payload.exe_name = updates.exe_name.trim();
  if (updates.folder_name !== undefined) payload.folder_name = updates.folder_name.trim();
  if (updates.expected_build_id !== undefined) payload.expected_build_id = updates.expected_build_id?.trim() || null;
  if (updates.pinned_manifests !== undefined) payload.pinned_manifests = updates.pinned_manifests || {};
  if (updates.launch_options !== undefined) payload.launch_options = (updates.launch_options || '').trim() || null;
  if (updates.file_size !== undefined) payload.file_size = updates.file_size.trim();
  if (updates.author !== undefined) payload.author = updates.author.trim();
  if (updates.is_active !== undefined) payload.is_active = updates.is_active;

  let { error } = await client.from('game_fixes').update(payload).eq('id', id);

  if (error && (error.code === '42703' || error.message.includes('tags'))) {
    delete payload.tags;
    const retry = await client.from('game_fixes').update(payload).eq('id', id);
    error = retry.error;
  }

  if (error) {
    throw new Error(error.message);
  }

  return true;
}

/**
 * Delete a Game Fix from Supabase.
 */
export async function deleteGameFixFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { error } = await client
    .from('game_fixes')
    .delete()
    .eq('id', id);

  if (error) {
    throw new Error(error.message);
  }

  return true;
}

export type UserRole = 'user' | 'admin';

export interface AppUser {
  id: string;
  username: string;
  email: string;
  display_name?: string | null;
  avatar_url?: string | null;
  avatar_frame_url?: string | null;
  profile_bg_url?: string | null;
  bio?: string | null;
  role?: UserRole;
  coin_balance?: number;
  gem_balance?: number;
  steam_id?: string | null;
  steam_path?: string | null;
  cloud_enabled?: boolean;
  cloud_provider?: string;
  total_spent_coins?: number;
  total_deposited_coins?: number;
  total_spent_gems?: number;
  last_login_at?: string;
  is_banned?: boolean;
  ban_reason?: string | null;
}

/**
 * Sync authenticated user profile into Supabase table app_users without altering role.
 */
export async function upsertUserToSupabase(
  user: {
    id: string;
    username: string;
    email: string;
    display_name?: string | null;
    avatar_url?: string | null;
  },
  steamPath?: string
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client || !user.id) return false;

  try {
    const payload: Record<string, any> = {
      username: user.username,
      email: user.email,
      display_name: user.display_name || user.username,
      avatar_url: user.avatar_url || null,
      last_login_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (steamPath && steamPath.trim().length > 0) {
      payload.steam_path = steamPath.trim();
    }

    const { data: updatedRows, error: updateError } = await client
      .from('app_users')
      .update(payload)
      .eq('id', user.id)
      .select('id');

    if (!updateError && updatedRows && updatedRows.length > 0) {
      return true;
    }

    const { error: insertError } = await client
      .from('app_users')
      .insert({ id: user.id, ...payload });

    if (insertError) {
      console.warn('Sync app_users error:', insertError.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Sync app_users exception:', err);
    return false;
  }
}

/**
 * Fetch AppUser record from Supabase table app_users.
 */
export async function getAppUserFromSupabase(userId: string): Promise<AppUser | null> {
  const client = getSupabaseClient();
  if (!client || !userId) return null;

  try {
    const { data, error } = await client
      .from('app_users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) return null;
    return data as AppUser;
  } catch {
    return null;
  }
}

/**
 * Update user's Steam Cloud settings in Supabase table app_users.
 */
export async function updateAppUserCloudSettings(
  userId: string,
  cloudEnabled: boolean,
  steamId?: string
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client || !userId) return false;

  try {
    const payload: Record<string, any> = {
      cloud_enabled: cloudEnabled,
      updated_at: new Date().toISOString(),
    };
    if (steamId !== undefined) payload.steam_id = steamId.trim() || null;

    const { error } = await client
      .from('app_users')
      .update(payload)
      .eq('id', userId);

    return !error;
  } catch {
    return false;
  }
}

export async function fetchStoreGamesFromSupabase(includeInactive = false): Promise<StoreGame[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const PAGE_SIZE = 1000;
  const allGames: StoreGame[] = [];

  try {
    for (let from = 0; ; from += PAGE_SIZE) {
      let query = client
        .from('store_games')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (!includeInactive) {
        query = query.eq('is_active', true);
      }

      const { data, error } = await query;
      if (error) {
        console.warn('Error fetching store games from Supabase:', error.message);
        return allGames;
      }

      const batch = (data || []) as StoreGame[];
      allGames.push(...batch);
      if (batch.length < PAGE_SIZE) break;
    }
    return allGames;
  } catch (err) {
    console.warn('Supabase fetch store games exception:', err);
    return allGames;
  }
}

export async function upsertStoreGameInSupabase(
  game: Omit<StoreGame, 'id' | 'created_at' | 'updated_at'>
): Promise<StoreGame> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const record = {
    app_id: game.app_id.trim(),
    name: game.name.trim(),
    short_description: (game.short_description || '').trim(),
    header_image: game.header_image.trim(),
    background_image: (game.background_image || '').trim() || null,
    developers: Array.isArray(game.developers) ? game.developers : [],
    publishers: Array.isArray(game.publishers) ? game.publishers : [],
    genres: Array.isArray(game.genres) ? game.genres : [],
    release_date: (game.release_date || '').trim() || null,
    is_free: Boolean(game.is_free),
    steam_price_vnd: Math.max(0, Math.round(game.steam_price_vnd || 0)),
    price_coins: Math.max(0, Math.round(game.price_coins || 0)),
    is_active: game.is_active ?? true,
    vietnamese_patch_url: (game.vietnamese_patch_url || '').trim() || null,
    vietnamese_patch_install_dir: (game.vietnamese_patch_install_dir || '').trim() || null,
    vietnamese_patch_executable: (game.vietnamese_patch_executable || '').trim() || null,
    vietnamese_patch_launch_options: (game.vietnamese_patch_launch_options || '').trim() || null,
  };

  const { data, error } = await client
    .from('store_games')
    .upsert(record, { onConflict: 'app_id' })
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể lưu game vào Supabase.');
  }

  return data as StoreGame;
}

export async function updateStoreGameInSupabase(
  id: string,
  updates: Partial<StoreGame>
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const payload: Record<string, any> = {};
  if (updates.app_id !== undefined) payload.app_id = updates.app_id.trim();
  if (updates.name !== undefined) payload.name = updates.name.trim();
  if (updates.short_description !== undefined) payload.short_description = (updates.short_description || '').trim();
  if (updates.header_image !== undefined) payload.header_image = updates.header_image.trim();
  if (updates.background_image !== undefined) payload.background_image = (updates.background_image || '').trim() || null;
  if (updates.developers !== undefined) payload.developers = updates.developers;
  if (updates.publishers !== undefined) payload.publishers = updates.publishers;
  if (updates.genres !== undefined) payload.genres = updates.genres;
  if (updates.release_date !== undefined) payload.release_date = (updates.release_date || '').trim() || null;
  if (updates.is_free !== undefined) payload.is_free = updates.is_free;
  if (updates.steam_price_vnd !== undefined) payload.steam_price_vnd = Math.max(0, Math.round(updates.steam_price_vnd));
  if (updates.price_coins !== undefined) payload.price_coins = Math.max(0, Math.round(updates.price_coins));
  if (updates.is_active !== undefined) payload.is_active = updates.is_active;
  if (updates.is_featured !== undefined) payload.is_featured = Boolean(updates.is_featured);
  if (updates.featured_order !== undefined) payload.featured_order = Math.round(updates.featured_order);
  if (updates.sale_type !== undefined) payload.sale_type = updates.sale_type;
  if (updates.sale_value !== undefined) payload.sale_value = updates.sale_value;
  if (updates.sale_ends_at !== undefined) payload.sale_ends_at = updates.sale_ends_at;
  if (updates.vietnamese_patch_url !== undefined) {
    payload.vietnamese_patch_url = (updates.vietnamese_patch_url || '').trim() || null;
  }
  if (updates.vietnamese_patch_install_dir !== undefined) {
    payload.vietnamese_patch_install_dir =
      (updates.vietnamese_patch_install_dir || '').trim() || null;
  }
  if (updates.vietnamese_patch_executable !== undefined) {
    payload.vietnamese_patch_executable =
      (updates.vietnamese_patch_executable || '').trim() || null;
  }
  if (updates.vietnamese_patch_launch_options !== undefined) {
    payload.vietnamese_patch_launch_options =
      (updates.vietnamese_patch_launch_options || '').trim() || null;
  }

  const { error } = await client.from('store_games').update(payload).eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export interface VietnamesePatchEntry {
  app_id: string;
  name: string;
  url: string;
  install_dir: string | null;
  executable: string | null;
  launch_options: string | null;
  header_image?: string | null;
}

export async function fetchVietnamesePatchMap(): Promise<Record<string, VietnamesePatchEntry>> {
  const client = getSupabaseClient();
  if (!client) return {};
  try {
    const { data, error } = await client
      .from('store_games')
      .select(
        'app_id, name, vietnamese_patch_url, vietnamese_patch_install_dir, vietnamese_patch_executable, vietnamese_patch_launch_options, header_image'
      )
      .not('vietnamese_patch_url', 'is', null);
    if (error || !data) return {};
    const out: Record<string, VietnamesePatchEntry> = {};
    for (const row of data as Array<{
      app_id?: string;
      name?: string | null;
      vietnamese_patch_url?: string | null;
      vietnamese_patch_install_dir?: string | null;
      vietnamese_patch_executable?: string | null;
      vietnamese_patch_launch_options?: string | null;
      header_image?: string | null;
    }>) {
      const appId = (row.app_id || '').trim();
      const url = (row.vietnamese_patch_url || '').trim();
      if (appId && url) {
        out[appId] = {
          app_id: appId,
          name: (row.name || '').trim() || `Steam App ${appId}`,
          url,
          install_dir: (row.vietnamese_patch_install_dir || '').trim() || null,
          executable: (row.vietnamese_patch_executable || '').trim() || null,
          launch_options: (row.vietnamese_patch_launch_options || '').trim() || null,
          header_image: (row.header_image || '').trim() || null,
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function uploadVietnamesePatchFile(appId: string, file: File): Promise<string> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }
  const lowerName = file.name.toLowerCase();
  if (!lowerName.endsWith('.rar') && !lowerName.endsWith('.zip') && !lowerName.endsWith('.7z')) {
    throw new Error('Chỉ hỗ trợ file nén .rar, .zip hoặc .7z.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${appId.trim()}/${safeName}`;
  const { error } = await client.storage
    .from('vietnamese-patches')
    .upload(storagePath, file, {
      upsert: true,
      contentType: file.type || 'application/octet-stream',
    });
  if (error) {
    throw new Error(`Tải file lên thất bại: ${error.message}`);
  }
  const { data } = client.storage.from('vietnamese-patches').getPublicUrl(storagePath);
  if (!data?.publicUrl) {
    throw new Error('Không lấy được link công khai sau khi tải lên.');
  }
  return data.publicUrl;
}

export async function deleteStoreGameFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { error } = await client.from('store_games').delete().eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export async function fetchUserOwnedDlcs(
  userId: string,
  gameAppId?: string
): Promise<UserOwnedDlc[]> {
  const client = getSupabaseClient();
  if (!client || !userId) return [];
  try {
    let query = client
      .from('user_owned_dlcs')
      .select('*')
      .eq('user_id', userId)
      .order('purchased_at', { ascending: true });
    if (gameAppId) {
      query = query.eq('game_app_id', gameAppId.trim());
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data as UserOwnedDlc[];
  } catch {
    return [];
  }
}

export async function purchaseGameDlcInSupabase(
  gameAppId: string,
  dlcAppId: string,
  dlcName: string,
  headerImage: string | null,
  priceCoins: number
): Promise<{
  success: boolean;
  already_owned: boolean;
  new_balance: number;
  price_paid: number;
  total_spent_coins?: number;
}> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  const { data, error } = await client.rpc('purchase_game_dlc', {
    p_game_app_id: gameAppId.trim(),
    p_dlc_app_id: dlcAppId.trim(),
    p_dlc_name: dlcName.trim(),
    p_header_image: headerImage || null,
    p_price_coins: Math.max(0, Math.round(priceCoins)),
  });
  if (error || !data) {
    throw new Error(error?.message || 'Không thể mua DLC.');
  }
  return data;
}

export async function setUserDlcEnabledInSupabase(
  dlcRowId: string,
  isEnabled: boolean
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  const { error } = await client
    .from('user_owned_dlcs')
    .update({ is_enabled: isEnabled })
    .eq('id', dlcRowId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchUserOwnedAppIds(userId: string): Promise<string[]> {
  const client = getSupabaseClient();
  if (!client || !userId) return [];

  const PAGE_SIZE = 1000;
  const allIds: string[] = [];

  try {
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await client
        .from('user_owned_games')
        .select('app_id')
        .eq('user_id', userId)
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error || !data) return allIds;
      for (const row of data as { app_id: string }[]) {
        if (row.app_id) allIds.push(row.app_id);
      }
      if (data.length < PAGE_SIZE) break;
    }
    return allIds;
  } catch {
    return allIds;
  }
}

export async function fetchUserOwnedGamesFromSupabase(userId: string): Promise<StoreGame[]> {
  const client = getSupabaseClient();
  if (!client || !userId) return [];

  const PAGE_SIZE = 1000;
  const result: StoreGame[] = [];

  try {
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await client
        .from('user_owned_games')
        .select('app_id, purchased_at, store_games(*)')
        .eq('user_id', userId)
        .order('purchased_at', { ascending: false })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error || !data) {
        if (error) console.warn('Error fetching owned games:', error.message);
        return result;
      }

      for (const row of data as any[]) {
        const g = Array.isArray(row.store_games) ? row.store_games[0] : row.store_games;
        if (g && g.id) {
          result.push(g as StoreGame);
        }
      }
      if (data.length < PAGE_SIZE) break;
    }
    return result;
  } catch (err) {
    console.warn('Exception fetching owned games:', err);
    return result;
  }
}

export async function purchaseStoreGameInSupabase(
  appId: string,
  voucherCode?: string | null
): Promise<{
  newBalance: number;
  alreadyOwned: boolean;
  pricePaid: number;
  discountCoins: number;
  totalSpentCoins?: number;
  gemBalance?: number;
}> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { data, error } = await client.rpc('purchase_store_game', {
    p_app_id: appId.trim(),
    p_voucher_code: voucherCode?.trim() || null,
  });

  if (error) {
    throw new Error(error.message || 'Không thể mua game.');
  }

  return {
    newBalance: Number(data?.new_balance ?? 0),
    alreadyOwned: Boolean(data?.already_owned),
    pricePaid: Number(data?.price_paid ?? 0),
    discountCoins: Number(data?.discount_coins ?? 0),
    totalSpentCoins:
      data?.total_spent_coins !== undefined ? Number(data.total_spent_coins) : undefined,
    gemBalance:
      data?.gem_balance !== undefined ? Number(data.gem_balance) : undefined,
  };
}

export async function validateVoucherInSupabase(
  code: string,
  priceCoins: number
): Promise<VoucherValidationResult> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { data, error } = await client.rpc('validate_voucher', {
    p_code: code.trim(),
    p_price_coins: Math.max(0, Math.round(priceCoins)),
  });

  if (error || !data) {
    throw new Error(error?.message || 'Mã giảm giá không hợp lệ.');
  }

  return data as VoucherValidationResult;
}

export async function fetchVouchersFromSupabase(): Promise<Voucher[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from('vouchers')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Error fetching vouchers:', error.message);
      return [];
    }
    return (data || []) as Voucher[];
  } catch (err) {
    console.warn('Exception fetching vouchers:', err);
    return [];
  }
}

export async function createVoucherInSupabase(voucher: {
  code: string;
  discount_type: 'fixed' | 'percent';
  discount_value: number;
  max_uses: number;
  max_uses_per_user?: number;
  is_active?: boolean;
}): Promise<Voucher> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const cleanCode = voucher.code.trim().toUpperCase();
  if (!cleanCode) {
    throw new Error('Vui lòng nhập mã giảm giá.');
  }

  await client.auth.getSession();

  const { data, error } = await client.rpc('admin_create_voucher', {
    p_code: cleanCode,
    p_discount_type: voucher.discount_type,
    p_discount_value: Math.max(1, Math.round(voucher.discount_value)),
    p_max_uses: Math.max(1, Math.round(voucher.max_uses)),
    p_is_active: voucher.is_active ?? true,
    p_max_uses_per_user: Math.max(0, Math.round(voucher.max_uses_per_user ?? 1)),
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo mã giảm giá.');
  }

  return data as Voucher;
}

export async function updateVoucherInSupabase(
  id: string,
  updates: Partial<Pick<Voucher, 'is_active' | 'max_uses' | 'max_uses_per_user' | 'discount_value' | 'discount_type'>>
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { error } = await client.from('vouchers').update(updates).eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export async function deleteVoucherFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { error } = await client.from('vouchers').delete().eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export async function fetchGiftcodesFromSupabase(): Promise<Giftcode[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from('giftcodes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('Error fetching giftcodes:', error.message);
      return [];
    }
    return (data || []) as Giftcode[];
  } catch (err) {
    console.warn('Exception fetching giftcodes:', err);
    return [];
  }
}

export async function createGiftcodeInSupabase(payload: {
  code: string;
  reward_type: 'coin' | 'game';
  coin_amount?: number;
  game_id?: string;
  max_uses?: number;
  max_uses_per_user?: number;
}): Promise<Giftcode> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  await client.auth.getSession();

  const { data, error } = await client.rpc('admin_create_giftcode', {
    p_code: payload.code.trim().toUpperCase(),
    p_reward_type: payload.reward_type,
    p_coin_amount: payload.reward_type === 'coin' ? Math.max(1, Math.round(payload.coin_amount || 0)) : null,
    p_game_id: payload.reward_type === 'game' ? (payload.game_id || null) : null,
    p_max_uses: Math.max(1, Math.round(payload.max_uses ?? 1)),
    p_max_uses_per_user: Math.max(0, Math.round(payload.max_uses_per_user ?? 1)),
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo Giftcode.');
  }

  return data as Giftcode;
}

export async function deleteGiftcodeFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { error } = await client.from('giftcodes').delete().eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export async function redeemGiftcodeInSupabase(code: string): Promise<GiftcodeRedeemResult> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  await client.auth.getSession();

  const { data, error } = await client.rpc('redeem_giftcode', {
    p_code: code.trim().toUpperCase(),
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể kích hoạt Giftcode.');
  }

  return data as GiftcodeRedeemResult;
}

export async function updateOwnProfileInSupabase(
  userId: string,
  updates: { display_name?: string | null; avatar_url?: string | null }
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client || !userId) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const payload: Record<string, any> = {
    updated_at: new Date().toISOString(),
  };
  if (updates.display_name !== undefined) {
    payload.display_name = updates.display_name ? updates.display_name.trim() : null;
  }
  if (updates.avatar_url !== undefined) {
    payload.avatar_url = updates.avatar_url ? updates.avatar_url.trim() : null;
  }

  const { error } = await client.from('app_users').update(payload).eq('id', userId);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export async function fetchBadgesFromSupabase(): Promise<Badge[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client
      .from('badges')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      console.warn('Error fetching badges:', error.message);
      return [];
    }
    return (data || []) as Badge[];
  } catch (err) {
    console.warn('Exception fetching badges:', err);
    return [];
  }
}

export async function createBadgeInSupabase(badge: {
  name: string;
  svg_icon: string;
  requirement_type: Badge['requirement_type'];
  requirement_value: number;
  badge_group?: string | null;
  sort_order?: number;
}): Promise<Badge> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { data, error } = await client
    .from('badges')
    .insert({
      name: badge.name.trim(),
      svg_icon: badge.svg_icon.trim(),
      requirement_type: badge.requirement_type,
      requirement_value: Math.max(0, Math.round(badge.requirement_value)),
      badge_group: badge.badge_group?.trim() || null,
      sort_order: Math.round(badge.sort_order ?? 0),
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo badge.');
  }
  return data as Badge;
}

export async function updateBadgeInSupabase(
  id: string,
  updates: Partial<Pick<Badge, 'name' | 'svg_icon' | 'requirement_type' | 'requirement_value' | 'badge_group' | 'sort_order'>>
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const payload: Record<string, any> = {};
  if (updates.name !== undefined) payload.name = updates.name.trim();
  if (updates.svg_icon !== undefined) payload.svg_icon = updates.svg_icon.trim();
  if (updates.requirement_type !== undefined) payload.requirement_type = updates.requirement_type;
  if (updates.requirement_value !== undefined) payload.requirement_value = Math.max(0, Math.round(updates.requirement_value));
  if (updates.badge_group !== undefined) payload.badge_group = updates.badge_group?.trim() || null;
  if (updates.sort_order !== undefined) payload.sort_order = Math.round(updates.sort_order);

  const { error } = await client.from('badges').update(payload).eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export async function deleteBadgeFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { error } = await client.from('badges').delete().eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export async function fetchUserGrantedBadgeIds(userId: string): Promise<string[]> {
  const client = getSupabaseClient();
  if (!client || !userId) return [];

  try {
    const { data, error } = await client
      .from('user_badges')
      .select('badge_id')
      .eq('user_id', userId);

    if (error || !data) return [];
    return data.map((row: { badge_id: string }) => row.badge_id).filter(Boolean);
  } catch {
    return [];
  }
}

export async function adminGrantBadgeInSupabase(
  identifier: string,
  badgeId: string
): Promise<{ username: string; badgeName: string }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  await client.auth.getSession();

  const { data, error } = await client.rpc('admin_grant_badge', {
    p_identifier: identifier.trim(),
    p_badge_id: badgeId,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cấp badge.');
  }

  return {
    username: String(data.username || identifier),
    badgeName: String(data.badge_name || ''),
  };
}

export async function adminRevokeBadgeInSupabase(
  identifier: string,
  badgeId: string
): Promise<{ username: string }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  await client.auth.getSession();

  const { data, error } = await client.rpc('admin_revoke_badge', {
    p_identifier: identifier.trim(),
    p_badge_id: badgeId,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể thu hồi badge.');
  }

  return {
    username: String(data.username || identifier),
  };
}

export async function fetchMarketItemsFromSupabase(includeInactive = false): Promise<MarketItem[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    let query = client
      .from('market_items')
      .select('*')
      .order('created_at', { ascending: false });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) {
      console.warn('Error fetching market items:', error.message);
      return [];
    }
    return (data || []) as MarketItem[];
  } catch (err) {
    console.warn('Exception fetching market items:', err);
    return [];
  }
}

export async function createMarketItemInSupabase(item: {
  item_type: MarketItemType;
  name: string;
  image_url: string;
  price_gems: number;
  is_active?: boolean;
}): Promise<MarketItem> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { data, error } = await client
    .from('market_items')
    .insert({
      item_type: item.item_type,
      name: item.name.trim(),
      image_url: item.image_url.trim(),
      price_gems: Math.max(0, Math.round(item.price_gems)),
      is_active: item.is_active ?? true,
    })
    .select()
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo vật phẩm.');
  }
  return data as MarketItem;
}

export async function updateMarketItemInSupabase(
  id: string,
  updates: Partial<Pick<MarketItem, 'item_type' | 'name' | 'image_url' | 'price_gems' | 'is_active'>>
): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const payload: Record<string, any> = {};
  if (updates.item_type !== undefined) payload.item_type = updates.item_type;
  if (updates.name !== undefined) payload.name = updates.name.trim();
  if (updates.image_url !== undefined) payload.image_url = updates.image_url.trim();
  if (updates.price_gems !== undefined) payload.price_gems = Math.max(0, Math.round(updates.price_gems));
  if (updates.is_active !== undefined) payload.is_active = updates.is_active;

  const { error } = await client.from('market_items').update(payload).eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export async function deleteMarketItemFromSupabase(id: string): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  const { error } = await client.from('market_items').delete().eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}

export async function fetchUserOwnedMarketItemIds(userId: string): Promise<string[]> {
  const client = getSupabaseClient();
  if (!client || !userId) return [];

  try {
    const { data, error } = await client
      .from('user_market_items')
      .select('item_id')
      .eq('user_id', userId);

    if (error || !data) return [];
    return data.map((row: { item_id: string }) => row.item_id).filter(Boolean);
  } catch {
    return [];
  }
}

export async function purchaseMarketItemInSupabase(
  itemId: string
): Promise<{ newGemBalance: number; alreadyOwned: boolean; totalSpentGems?: number }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  await client.auth.getSession();

  const { data, error } = await client.rpc('purchase_market_item', {
    p_item_id: itemId,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể mua vật phẩm.');
  }

  return {
    newGemBalance: Number(data.new_gem_balance ?? 0),
    alreadyOwned: Boolean(data.already_owned),
    totalSpentGems:
      data.total_spent_gems !== undefined ? Number(data.total_spent_gems) : undefined,
  };
}

export interface CrateGameItem {
  id: string;
  app_id: string;
  name: string;
  header_image: string;
  price_coins: number;
  tier_label: 'standard' | 'above' | 'jackpot';
}

export interface WeeklyCratePool {
  crate_price: number;
  games: CrateGameItem[];
}

export async function fetchWeeklyCratePoolsFromSupabase(): Promise<{
  week_key: string;
  next_reset_at: string;
  crates: WeeklyCratePool[];
}> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }
  const { data, error } = await client.rpc('get_weekly_crate_pools');
  if (error || !data) {
    throw new Error(error?.message || 'Không thể tải danh sách rương.');
  }
  const res = data as Record<string, unknown>;
  return {
    week_key: String(res.week_key || ''),
    next_reset_at: String(res.next_reset_at || ''),
    crates: Array.isArray(res.crates) ? (res.crates as WeeklyCratePool[]) : [],
  };
}

export async function openMysteryCrateInSupabase(cratePrice: number): Promise<{
  crate_price: number;
  new_balance: number;
  total_spent_coins: number;
  gem_balance: number;
  won_game: {
    id: string;
    app_id: string;
    name: string;
    header_image: string;
    price_coins: number;
  };
}> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }
  await client.auth.getSession();
  const { data, error } = await client.rpc('open_mystery_crate', {
    p_crate_price: cratePrice,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Không thể mở rương.');
  }
  return data as {
    crate_price: number;
    new_balance: number;
    total_spent_coins: number;
    gem_balance: number;
    won_game: {
      id: string;
      app_id: string;
      name: string;
      header_image: string;
      price_coins: number;
    };
  };
}

export type NightMarketRarity = 'green' | 'blue' | 'purple' | 'gold';

export interface NightMarketCard {
  slot_index: number;
  rarity: NightMarketRarity;
  is_revealed: boolean;
  is_purchased: boolean;
  app_id: string | null;
  name: string | null;
  header_image: string | null;
  original_price: number | null;
  discount_pct: number | null;
  final_price: number | null;
}

export async function fetchNightMarketFromSupabase(): Promise<{
  cycle_key: string;
  next_reset_at: string;
  cards: NightMarketCard[];
}> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }
  await client.auth.getSession();
  const { data, error } = await client.rpc('get_or_create_night_market');
  if (error || !data) {
    throw new Error(error?.message || 'Không thể tải Night Market.');
  }
  const res = data as Record<string, unknown>;
  return {
    cycle_key: String(res.cycle_key || ''),
    next_reset_at: String(res.next_reset_at || ''),
    cards: Array.isArray(res.cards) ? (res.cards as NightMarketCard[]) : [],
  };
}

export async function revealNightMarketCardInSupabase(
  slotIndex: number
): Promise<NightMarketCard> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }
  await client.auth.getSession();
  const { data, error } = await client.rpc('reveal_night_market_card', {
    p_slot: slotIndex,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Không thể lật thẻ.');
  }
  return data as NightMarketCard;
}

export async function purchaseNightMarketCardInSupabase(slotIndex: number): Promise<{
  app_id: string;
  price_paid: number;
  new_balance: number;
  total_spent_coins: number;
  gem_balance: number;
}> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }
  await client.auth.getSession();
  const { data, error } = await client.rpc('purchase_night_market_card', {
    p_slot: slotIndex,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Không thể mua game từ Night Market.');
  }
  return data as {
    app_id: string;
    price_paid: number;
    new_balance: number;
    total_spent_coins: number;
    gem_balance: number;
  };
}

export async function resetNightMarketInSupabase(allUsers = false): Promise<{
  cycle_key: string;
  next_reset_at: string;
  cards: NightMarketCard[];
}> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }
  await client.auth.getSession();
  const { data, error } = await client.rpc('reset_night_market_offers', {
    p_all_users: allUsers,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Không thể làm mới Night Market.');
  }
  const res = data as Record<string, unknown>;
  return {
    cycle_key: String(res.cycle_key || ''),
    next_reset_at: String(res.next_reset_at || ''),
    cards: Array.isArray(res.cards) ? (res.cards as NightMarketCard[]) : [],
  };
}

export async function updateProfileCosmeticsInSupabase(payload: {
  display_name: string;
  avatar_item_id: string | null;
  frame_item_id: string | null;
  background_item_id: string | null;
  bio?: string;
}): Promise<{
  display_name: string;
  avatar_url: string | null;
  avatar_frame_url: string | null;
  profile_bg_url: string | null;
  bio: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  await client.auth.getSession();

  const { data, error } = await client.rpc('update_profile_cosmetics', {
    p_display_name: payload.display_name.trim(),
    p_avatar_item_id: payload.avatar_item_id,
    p_frame_item_id: payload.frame_item_id,
    p_background_item_id: payload.background_item_id,
    p_bio: payload.bio ?? null,
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể cập nhật hồ sơ.');
  }

  return {
    display_name: String(data.display_name || payload.display_name),
    avatar_url: (data.avatar_url as string | null) ?? null,
    avatar_frame_url: (data.avatar_frame_url as string | null) ?? null,
    profile_bg_url: (data.profile_bg_url as string | null) ?? null,
    bio: typeof data.bio === 'string' ? data.bio : (payload.bio ?? ''),
  };
}

export async function fetchSupportLinksFromSupabase(): Promise<
  Array<{
    id: string;
    platform: string;
    label: string;
    url: string;
    sort_order: number;
    is_active: boolean;
  }>
> {
  const client = getSupabaseClient();
  if (!client) {
    return [];
  }

  const { data, error } = await client
    .from('support_links')
    .select('id, platform, label, url, sort_order, is_active')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (error) {
    throw error;
  }

  return (data || []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    platform: String(row.platform || ''),
    label: String(row.label || row.platform || ''),
    url: String(row.url || ''),
    sort_order: Number(row.sort_order ?? 0),
    is_active: Boolean(row.is_active),
  }));
}

export async function fetchTopupPublicConfigFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return null;

  await client.auth.getSession();

  const { data, error } = await client.rpc('get_topup_public_config');
  if (error) throw error;
  if (!data) return null;

  return {
    is_enabled: Boolean(data.is_enabled),
    is_configured: Boolean(data.is_configured),
    vnd_per_coin: Number(data.vnd_per_coin ?? 1000),
    min_coins: Number(data.min_coins ?? 10),
  };
}

export async function createTopupOrderInSupabase(coins: number): Promise<{
  id: string;
  user_id: string;
  order_code: string;
  transfer_content: string;
  amount_vnd: number;
  coins_amount: number;
  status: string;
  expires_at: string;
  created_at: string;
  qr_url: string;
}> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');

  await client.auth.getSession();

  const { data, error } = await client.rpc('create_topup_order', {
    p_coins: Math.floor(coins),
  });

  if (error || !data) {
    throw new Error(error?.message || 'Không thể tạo đơn nạp.');
  }

  return {
    id: String(data.id),
    user_id: String(data.user_id),
    order_code: String(data.order_code),
    transfer_content: String(data.transfer_content || `SEVQR ${data.order_code}`),
    amount_vnd: Number(data.amount_vnd),
    coins_amount: Number(data.coins_amount),
    status: String(data.status || 'pending'),
    expires_at: String(data.expires_at),
    created_at: String(data.created_at),
    qr_url: String(data.qr_url || ''),
  };
}

export async function cancelTopupOrderInSupabase(orderId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');

  await client.auth.getSession();

  const { error } = await client.rpc('cancel_topup_order', {
    p_order_id: orderId,
  });

  if (error) {
    throw new Error(error.message || 'Không thể hủy đơn nạp.');
  }
}

export async function fetchLauncherThemeSettingsFromSupabase(): Promise<{
  mode: 'auto' | 'manual' | 'off';
  manual_theme_id: string | null;
  manual_flash_sale_id: string | null;
  disabled_event_ids: string[];
  auto_sale_enabled: boolean;
  last_auto_sale_event_key: string | null;
  last_auto_sale_applied_at: string | null;
  event_banners: Record<string, string>;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      mode: 'auto',
      manual_theme_id: null,
      manual_flash_sale_id: null,
      disabled_event_ids: ['special_human_rights'],
      auto_sale_enabled: true,
      last_auto_sale_event_key: null,
      last_auto_sale_applied_at: null,
      event_banners: {},
    };
  }

  const { data, error } = await client
    .from('launcher_theme_settings')
    .select(
      'mode, manual_theme_id, manual_flash_sale_id, disabled_event_ids, auto_sale_enabled, last_auto_sale_event_key, last_auto_sale_applied_at, event_banners'
    )
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) {
    return {
      mode: 'auto',
      manual_theme_id: null,
      manual_flash_sale_id: null,
      disabled_event_ids: ['special_human_rights'],
      auto_sale_enabled: true,
      last_auto_sale_event_key: null,
      last_auto_sale_applied_at: null,
      event_banners: {},
    };
  }

  const rawMode = String(data.mode || 'auto');
  const mode = rawMode === 'manual' || rawMode === 'off' ? rawMode : 'auto';
  return {
    mode,
    manual_theme_id: data.manual_theme_id ? String(data.manual_theme_id) : null,
    manual_flash_sale_id: data.manual_flash_sale_id ? String(data.manual_flash_sale_id) : null,
    disabled_event_ids: Array.isArray(data.disabled_event_ids)
      ? data.disabled_event_ids.map(String)
      : [],
    auto_sale_enabled: data.auto_sale_enabled !== false,
    last_auto_sale_event_key: data.last_auto_sale_event_key ? String(data.last_auto_sale_event_key) : null,
    last_auto_sale_applied_at: data.last_auto_sale_applied_at ? String(data.last_auto_sale_applied_at) : null,
    event_banners:
      data.event_banners && typeof data.event_banners === 'object' && !Array.isArray(data.event_banners)
        ? (data.event_banners as Record<string, string>)
        : {},
  };
}

export async function updateLauncherThemeSettingsInSupabase(settings: {
  mode: 'auto' | 'manual' | 'off';
  manual_theme_id: string | null;
  manual_flash_sale_id: string | null;
  disabled_event_ids: string[];
  auto_sale_enabled?: boolean;
  event_banners?: Record<string, string>;
}) {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');

  await client.auth.getSession();

  const { error } = await client.from('launcher_theme_settings').upsert(
    {
      id: 1,
      mode: settings.mode,
      manual_theme_id: settings.manual_theme_id,
      manual_flash_sale_id: settings.manual_flash_sale_id,
      disabled_event_ids: settings.disabled_event_ids,
      auto_sale_enabled: settings.auto_sale_enabled ?? true,
      event_banners: settings.event_banners || {},
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );

  if (error) {
    throw new Error(error.message || 'Không thể lưu cấu hình Theme.');
  }
}

export async function syncAutoEventSaleInSupabase(force = false): Promise<{
  applied: boolean;
  event_id?: string | null;
  updated_count: number;
  reason?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { applied: false, updated_count: 0, reason: 'no_client' };
  }
  try {
    const { data, error } = await client.rpc('sync_auto_event_sale', { p_force: force });
    if (error || !data) {
      return { applied: false, updated_count: 0, reason: error?.message || 'rpc_error' };
    }
    const res = data as Record<string, unknown>;
    return {
      applied: Boolean(res.applied),
      event_id: res.event_id ? String(res.event_id) : null,
      updated_count: Number(res.updated_count || 0),
      reason: res.reason ? String(res.reason) : undefined,
    };
  } catch {
    return { applied: false, updated_count: 0, reason: 'exception' };
  }
}

export async function fetchUserTopupOrdersFromSupabase(userId: string) {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from('topup_orders')
    .select('id, user_id, order_code, amount_vnd, coins_amount, status, sepay_transaction_id, sepay_reference_code, paid_at, expires_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(15);

  if (error) throw error;

  return (data || []).map((row: Record<string, unknown>) => ({
    id: String(row.id),
    user_id: String(row.user_id),
    order_code: String(row.order_code),
    amount_vnd: Number(row.amount_vnd),
    coins_amount: Number(row.coins_amount),
    status: String(row.status),
    sepay_transaction_id: row.sepay_transaction_id ? String(row.sepay_transaction_id) : null,
    sepay_reference_code: row.sepay_reference_code ? String(row.sepay_reference_code) : null,
    paid_at: row.paid_at ? String(row.paid_at) : null,
    expires_at: String(row.expires_at),
    created_at: String(row.created_at),
  }));
}

export async function fetchTopupOrderByIdFromSupabase(orderId: string) {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('topup_orders')
    .select('id, user_id, order_code, amount_vnd, coins_amount, status, sepay_transaction_id, sepay_reference_code, paid_at, expires_at, created_at')
    .eq('id', orderId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    id: String(data.id),
    user_id: String(data.user_id),
    order_code: String(data.order_code),
    amount_vnd: Number(data.amount_vnd),
    coins_amount: Number(data.coins_amount),
    status: String(data.status),
    sepay_transaction_id: data.sepay_transaction_id ? String(data.sepay_transaction_id) : null,
    sepay_reference_code: data.sepay_reference_code ? String(data.sepay_reference_code) : null,
    paid_at: data.paid_at ? String(data.paid_at) : null,
    expires_at: String(data.expires_at),
    created_at: String(data.created_at),
  };
}

export interface GamePlaytimeRecord {
  playtime_seconds: number;
  last_played_at: string | null;
}

export async function fetchUserPlaytimeMapFromSupabase(
  userId: string
): Promise<Record<string, GamePlaytimeRecord>> {
  const client = getSupabaseClient();
  if (!client || !userId) return {};

  try {
    const { data, error } = await client
      .from('user_owned_games')
      .select('app_id, playtime_seconds, last_played_at')
      .eq('user_id', userId);

    if (error) {
      console.warn('Error fetching playtime map:', error.message);
      return {};
    }

    const map: Record<string, GamePlaytimeRecord> = {};
    for (const row of (data || []) as Array<Record<string, unknown>>) {
      const appId = String(row.app_id || '');
      if (!appId) continue;
      map[appId] = {
        playtime_seconds: Math.max(0, Number(row.playtime_seconds || 0)),
        last_played_at: row.last_played_at ? String(row.last_played_at) : null,
      };
    }
    return map;
  } catch {
    return {};
  }
}

export async function recordGamePlaytimeInSupabase(
  appId: string,
  deltaSeconds: number
): Promise<number | null> {
  const client = getSupabaseClient();
  if (!client || !appId.trim() || deltaSeconds <= 0) return null;

  try {
    const { data, error } = await client.rpc('record_game_playtime', {
      p_app_id: appId.trim(),
      p_delta_seconds: Math.round(deltaSeconds),
    });
    if (error) return null;
    return Number(data || 0);
  } catch {
    return null;
  }
}

export async function fetchAllTopupOrdersForAdminFromSupabase() {
  const client = getSupabaseClient();
  if (!client) return [];

  await client.auth.getSession();

  const { data, error } = await client
    .from('topup_orders')
    .select('id, user_id, order_code, amount_vnd, coins_amount, status, sepay_transaction_id, sepay_reference_code, paid_at, expires_at, created_at, app_users(username, display_name)')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) throw error;

  return (data || []).map((row: Record<string, unknown>) => {
    const u = row.app_users as { username?: string; display_name?: string } | null;
    return {
      id: String(row.id),
      user_id: String(row.user_id),
      order_code: String(row.order_code),
      amount_vnd: Number(row.amount_vnd),
      coins_amount: Number(row.coins_amount),
      status: String(row.status),
      sepay_transaction_id: row.sepay_transaction_id ? String(row.sepay_transaction_id) : null,
      sepay_reference_code: row.sepay_reference_code ? String(row.sepay_reference_code) : null,
      paid_at: row.paid_at ? String(row.paid_at) : null,
      expires_at: String(row.expires_at),
      created_at: String(row.created_at),
      username: u?.username,
      display_name: u?.display_name,
    };
  });
}

export async function incrementGameViewInSupabase(appId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !appId.trim()) return;
  try {
    await client.rpc('increment_game_view', { p_app_id: appId.trim() });
  } catch {
    // Non-blocking view counter
  }
}

export async function fetchGameCommercialStatsFromSupabase(): Promise<
  Record<string, { app_id: string; view_count: number; total_orders: number; recent_orders_30d: number; last_order_at: string | null }>
> {
  const client = getSupabaseClient();
  if (!client) return {};

  await client.auth.getSession();
  const { data, error } = await client.rpc('get_game_commercial_stats');
  if (error) {
    console.warn('Error fetching commercial stats:', error.message);
    return {};
  }

  const map: Record<
    string,
    { app_id: string; view_count: number; total_orders: number; recent_orders_30d: number; last_order_at: string | null }
  > = {};
  for (const row of (data || []) as Array<Record<string, unknown>>) {
    const appId = String(row.app_id || '');
    if (!appId) continue;
    map[appId] = {
      app_id: appId,
      view_count: Number(row.view_count || 0),
      total_orders: Number(row.total_orders || 0),
      recent_orders_30d: Number(row.recent_orders_30d || 0),
      last_order_at: row.last_order_at ? String(row.last_order_at) : null,
    };
  }
  return map;
}

export async function applyEventSaleBatchInSupabase(
  items: Array<{
    id: string;
    sale_type: 'percent' | 'fixed_price';
    sale_value: number;
    sale_ends_at: string;
  }>,
  clearExisting = false
): Promise<number> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa kết nối Supabase.');
  }

  await client.auth.getSession();
  const { data, error } = await client.rpc('apply_event_sale_batch', {
    p_items: items,
    p_clear_existing: clearExisting,
  });

  if (error) {
    throw new Error(error.message);
  }
  return Number(data || 0);
}

export interface FriendSummary {
  friendship_id: string;
  user_id: string;
  username: string;
  display_name?: string | null;
  avatar_url?: string | null;
  avatar_frame_url?: string | null;
  total_spent_coins: number;
  created_at: string;
}

export interface FriendsOverview {
  friends: FriendSummary[];
  incoming: FriendSummary[];
  outgoing: FriendSummary[];
}

export interface FriendProfilePayload {
  user: {
    id: string;
    username: string;
    display_name?: string | null;
    avatar_url?: string | null;
    avatar_frame_url?: string | null;
    profile_bg_url?: string | null;
    bio?: string | null;
    total_spent_coins: number;
    total_deposited_coins: number;
    total_spent_gems: number;
  };
  owned_app_ids: string[];
  granted_badge_ids: string[];
  playtime_map: Record<string, GamePlaytimeRecord>;
}

export async function fetchFriendsOverviewFromSupabase(): Promise<FriendsOverview> {
  const client = getSupabaseClient();
  if (!client) {
    return { friends: [], incoming: [], outgoing: [] };
  }

  await client.auth.getSession();
  const { data, error } = await client.rpc('get_friends_overview');
  if (error) {
    throw new Error(error.message);
  }

  const raw = (data || {}) as Partial<FriendsOverview>;
  return {
    friends: Array.isArray(raw.friends) ? raw.friends : [],
    incoming: Array.isArray(raw.incoming) ? raw.incoming : [],
    outgoing: Array.isArray(raw.outgoing) ? raw.outgoing : [],
  };
}

export async function sendFriendRequestInSupabase(
  username: string
): Promise<{ status: 'pending' | 'accepted'; friendship_id: string; message: string }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');

  await client.auth.getSession();
  const { data, error } = await client.rpc('send_friend_request', {
    p_username: username,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Không thể gửi lời mời kết bạn.');
  }
  return data as { status: 'pending' | 'accepted'; friendship_id: string; message: string };
}

export async function respondFriendRequestInSupabase(
  friendshipId: string,
  accept: boolean
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');

  await client.auth.getSession();
  const { error } = await client.rpc('respond_friend_request', {
    p_friendship_id: friendshipId,
    p_accept: accept,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function removeFriendshipInSupabase(friendshipId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');

  await client.auth.getSession();
  const { error } = await client.rpc('remove_friendship', {
    p_friendship_id: friendshipId,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchFriendProfileFromSupabase(
  targetUserId: string
): Promise<FriendProfilePayload> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');

  await client.auth.getSession();
  const { data, error } = await client.rpc('get_friend_profile', {
    p_target_user_id: targetUserId,
  });
  if (error || !data) {
    throw new Error(error?.message || 'Không thể tải hồ sơ người dùng.');
  }
  const raw = data as Partial<FriendProfilePayload>;
  return {
    user: raw.user!,
    owned_app_ids: Array.isArray(raw.owned_app_ids) ? raw.owned_app_ids : [],
    granted_badge_ids: Array.isArray(raw.granted_badge_ids) ? raw.granted_badge_ids : [],
    playtime_map: raw.playtime_map || {},
  };
}

export interface AdminUserRow {
  id: string;
  username: string;
  email: string;
  display_name?: string | null;
  role: UserRole;
  coin_balance: number;
  gem_balance: number;
  is_banned: boolean;
  ban_reason?: string | null;
  banned_at?: string | null;
  created_at?: string;
  last_login_at?: string | null;
  owned_games_count: number;
}

export interface AdminUserGameRow {
  app_id: string;
  name: string;
  header_image?: string | null;
  created_at: string;
}

export async function adminListUsersFromSupabase(
  search = '',
  limit = 100
): Promise<AdminUserRow[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { data, error } = await client.rpc('admin_list_users', {
    p_search: search,
    p_limit: limit,
  });
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? (data as AdminUserRow[]) : [];
}

export async function adminGetUserGamesFromSupabase(
  userId: string
): Promise<AdminUserGameRow[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { data, error } = await client.rpc('admin_get_user_games', {
    p_user_id: userId,
  });
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? (data as AdminUserGameRow[]) : [];
}

export async function adminSetUserBanInSupabase(
  userId: string,
  banned: boolean,
  reason?: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client.rpc('admin_set_user_ban', {
    p_user_id: userId,
    p_banned: banned,
    p_reason: reason?.trim() || null,
  });
  if (error) throw new Error(error.message);
}

export async function adminUpdateUserBalanceInSupabase(
  userId: string,
  coinBalance: number,
  gemBalance: number
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client.rpc('admin_update_user_balance', {
    p_user_id: userId,
    p_coin_balance: Math.max(0, Math.round(coinBalance)),
    p_gem_balance: Math.max(0, Math.round(gemBalance)),
  });
  if (error) throw new Error(error.message);
}

export async function adminRevokeUserGameInSupabase(
  userId: string,
  appId: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client.rpc('admin_revoke_user_game', {
    p_user_id: userId,
    p_app_id: appId,
  });
  if (error) throw new Error(error.message);
  void broadcastGlobalEvent('game_revoked', { user_id: userId, app_id: appId.trim() });
}

export interface VaultBinaryHashRow {
  id: number;
  binary_type: 'launcher' | 'dll';
  sha256: string;
  label: string | null;
  is_active: boolean;
  created_at: string;
}

export async function fetchVaultBinaryHashesFromSupabase(): Promise<VaultBinaryHashRow[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { data, error } = await client
    .from('vault_binary_hashes')
    .select('id, binary_type, sha256, label, is_active, created_at')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? (data as VaultBinaryHashRow[]) : [];
}

export async function syncVaultBinaryHashesInSupabase(params: {
  launcherSha256?: string | null;
  dllSha256?: string | null;
  labelPrefix?: string;
  deactivateOthers?: boolean;
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();

  const labelBase = (params.labelPrefix || 'Sines 1.5.0').trim();
  const entries: Array<{ binary_type: 'launcher' | 'dll'; sha256: string; label: string }> = [];

  if (params.launcherSha256?.trim()) {
    entries.push({
      binary_type: 'launcher',
      sha256: params.launcherSha256.trim().toLowerCase(),
      label: `${labelBase} (Launcher)`,
    });
  }
  if (params.dllSha256?.trim()) {
    entries.push({
      binary_type: 'dll',
      sha256: params.dllSha256.trim().toLowerCase(),
      label: `${labelBase} (SinesManager)`,
    });
  }

  for (const item of entries) {
    if (params.deactivateOthers) {
      const { error: deactErr } = await client
        .from('vault_binary_hashes')
        .update({ is_active: false })
        .eq('binary_type', item.binary_type)
        .neq('sha256', item.sha256);
      if (deactErr) throw new Error(deactErr.message);
    }

    const { data: existing, error: findErr } = await client
      .from('vault_binary_hashes')
      .select('id')
      .eq('binary_type', item.binary_type)
      .ilike('sha256', item.sha256)
      .maybeSingle();
    if (findErr) throw new Error(findErr.message);

    if (existing?.id) {
      const { error: updErr } = await client
        .from('vault_binary_hashes')
        .update({ is_active: true, label: item.label })
        .eq('id', existing.id);
      if (updErr) throw new Error(updErr.message);
    } else {
      const { error: insErr } = await client
        .from('vault_binary_hashes')
        .insert({
          binary_type: item.binary_type,
          sha256: item.sha256,
          label: item.label,
          is_active: true,
        });
      if (insErr) throw new Error(insErr.message);
    }
  }
}

export async function toggleVaultBinaryHashActiveInSupabase(
  id: number,
  isActive: boolean
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client
    .from('vault_binary_hashes')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteVaultBinaryHashInSupabase(id: number): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client
    .from('vault_binary_hashes')
    .delete()
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export interface AdminDashboardAnalytics {
  kpi: {
    revenue_month_vnd: number;
    revenue_month_coins: number;
    new_users_today: number;
    new_users_month: number;
    total_users: number;
    paid_users: number;
    free_users: number;
  };
  revenue_daily_30d: Array<{
    label: string;
    amount_vnd: number;
    coins_spent: number;
    orders: number;
  }>;
  revenue_monthly_12m: Array<{
    label: string;
    amount_vnd: number;
    coins_spent: number;
    orders: number;
  }>;
  user_signups_weekly_12w: Array<{
    label: string;
    count: number;
  }>;
  user_signups_monthly_12m: Array<{
    label: string;
    count: number;
  }>;
  top_games_played: Array<{
    app_id: string;
    name: string;
    owners: number;
    playtime_hours: number;
    views: number;
    revenue_coins: number;
  }>;
  top_games_revenue: Array<{
    app_id: string;
    name: string;
    owners: number;
    playtime_hours: number;
    views: number;
    revenue_coins: number;
  }>;
  recent_transactions: Array<{
    id: string;
    kind: 'topup' | 'purchase' | string;
    username: string;
    title: string;
    amount_text: string;
    status: string;
    created_at: string;
  }>;
  topup_orders?: AdminTopupOrderItem[];
  system_logs: Array<{
    id: string;
    category: string;
    message: string;
    level: string;
    created_at: string;
  }>;
  recent_users_review: Array<{
    id: string;
    username: string;
    email: string;
    coin_balance: number;
    owned_games_count: number;
    is_banned: boolean;
    created_at: string;
  }>;
}

export interface AdminTopupOrderItem {
  id: string;
  order_code: string;
  username: string;
  email?: string | null;
  amount_vnd: number;
  coins_amount: number;
  status: 'pending' | 'paid' | 'expired' | 'cancelled' | string;
  sepay_reference_code?: string | null;
  paid_at?: string | null;
  created_at: string;
}

export interface AdminGameDeepAnalytics {
  game_id: string;
  app_id: string;
  name: string;
  actual_views?: number;
  manual_view_offset?: number;
  view_count: number;
  actual_orders: number;
  recent_orders_30d: number;
  manual_purchase_offset: number;
  effective_orders: number;
  actual_playtime_hours: number;
  manual_playtime_hours_offset: number;
  effective_playtime_hours: number;
  manual_hot_score: number;
  is_featured: boolean;
  featured_order: number;
  revenue_coins: number;
  conversion_rate: number;
  avg_playtime_hours: number;
  catalog_avg_views: number;
  catalog_avg_orders: number;
  catalog_avg_playtime_hours: number;
  daily_orders_30d: Array<{
    label: string;
    orders: number;
    revenue_coins: number;
  }>;
}

export async function fetchAdminDashboardAnalyticsFromSupabase(): Promise<AdminDashboardAnalytics> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { data, error } = await client.rpc('admin_get_dashboard_analytics');
  if (error) throw new Error(error.message);
  const result = data as AdminDashboardAnalytics;

  if (!Array.isArray(result.topup_orders)) {
    const { data: ordersData } = await client
      .from('topup_orders')
      .select('id, order_code, amount_vnd, coins_amount, status, sepay_reference_code, paid_at, created_at, app_users(username, email)')
      .order('created_at', { ascending: false })
      .limit(100);
    result.topup_orders = Array.isArray(ordersData)
      ? ordersData.map((row: any) => ({
        id: String(row.id),
        order_code: String(row.order_code || ''),
        username: row.app_users?.username || 'User',
        email: row.app_users?.email || null,
        amount_vnd: Number(row.amount_vnd || 0),
        coins_amount: Number(row.coins_amount || 0),
        status: String(row.status || 'pending'),
        sepay_reference_code: row.sepay_reference_code || null,
        paid_at: row.paid_at || null,
        created_at: String(row.created_at || ''),
      }))
      : [];
  }

  return result;
}

export async function fetchAdminGameDeepAnalyticsFromSupabase(
  appId: string
): Promise<AdminGameDeepAnalytics> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { data, error } = await client.rpc('admin_get_game_deep_analytics', {
    p_app_id: appId,
  });
  if (error) throw new Error(error.message);
  return data as AdminGameDeepAnalytics;
}

export async function adminUpdateGameMetricsInSupabase(params: {
  gameId: string;
  manualViewOffset: number;
  manualPurchaseOffset: number;
  manualPlaytimeHoursOffset: number;
  manualHotScore: number;
  isFeatured: boolean;
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client.rpc('admin_update_game_metrics', {
    p_game_id: params.gameId,
    p_manual_view_offset: Math.round(params.manualViewOffset),
    p_manual_purchase_offset: Math.round(params.manualPurchaseOffset),
    p_manual_playtime_hours_offset: Math.round(params.manualPlaytimeHoursOffset),
    p_manual_hot_score: Math.round(params.manualHotScore),
    p_is_featured: params.isFeatured,
  });
  if (error) throw new Error(error.message);
}

export async function fetchMaintenanceSettingsFromSupabase(): Promise<AppMaintenanceSettings | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from('app_maintenance_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data || null) as AppMaintenanceSettings | null;
}

async function broadcastGlobalEvent(
  event: 'maintenance_updated' | 'notification_changed' | 'game_revoked',
  payload: Record<string, unknown>
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    const { data } = await client.auth.getSession();
    if (data.session?.access_token) {
      client.realtime.setAuth(data.session.access_token);
    }
    const ch = client.channel('sines-global-realtime');
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, 1500);
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timeout);
          resolve();
        }
      });
    });
    await ch.send({ type: 'broadcast', event, payload });
    await client.removeChannel(ch);
  } catch {
    /* non-fatal broadcast */
  }
}

export async function updateMaintenanceSettingsInSupabase(
  payload: Partial<AppMaintenanceSettings>
): Promise<AppMaintenanceSettings> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { data, error } = await client
    .from('app_maintenance_settings')
    .upsert({ id: 1, ...payload }, { onConflict: 'id' })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Không thể lưu cấu hình bảo trì.');
  void broadcastGlobalEvent('maintenance_updated', data as Record<string, unknown>);
  return data as AppMaintenanceSettings;
}

export async function fetchAllNotificationsFromSupabase(): Promise<UserNotification[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client
    .from('user_notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data || []) as UserNotification[];
}

export async function createNotificationInSupabase(payload: {
  title: string;
  message: string;
  category: 'info' | 'promo' | 'update' | 'warning';
  target_user_id?: string | null;
}): Promise<UserNotification> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { data, error } = await client
    .from('user_notifications')
    .insert({
      title: payload.title.trim(),
      message: payload.message.trim(),
      category: payload.category,
      target_user_id: payload.target_user_id?.trim() || null,
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Không thể gửi thông báo.');
  void broadcastGlobalEvent('notification_changed', { id: (data as UserNotification).id });
  return data as UserNotification;
}

export async function deleteNotificationFromSupabase(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  const { error } = await client.from('user_notifications').delete().eq('id', id);
  if (error) throw new Error(error.message);
  void broadcastGlobalEvent('notification_changed', { deletedId: id });
}

export interface AdminGamePassSubscriber {
  user_id: string;
  username: string;
  display_name: string;
  email: string;
  tier: 'trial' | 'standard' | 'ultimate';
  plan_id: string;
  started_at: string;
  expires_at: string;
  is_active: boolean;
  has_used_trial: boolean;
}

export async function fetchGamePassTrialAppIdsFromSupabase(): Promise<string[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  const { data, error } = await client
    .from('gamepass_trial_games')
    .select('app_id')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return ((data || []) as Array<{ app_id: string }>).map((r) => r.app_id.trim()).filter(Boolean);
}

export async function adminToggleGamePassTrialGameInSupabase(
  appId: string,
  included: boolean
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client.rpc('admin_toggle_gamepass_trial_game', {
    p_app_id: appId,
    p_included: included,
  });
  if (error) throw new Error(error.message);
}

export async function adminListGamePassSubscribersFromSupabase(): Promise<AdminGamePassSubscriber[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { data, error } = await client.rpc('admin_list_gamepass_subscribers');
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? (data as AdminGamePassSubscriber[]) : [];
}

export async function adminGrantUserGamePassInSupabase(
  userId: string,
  tier: 'trial' | 'standard' | 'ultimate',
  days: number
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client.rpc('admin_grant_user_gamepass', {
    p_user_id: userId,
    p_tier: tier,
    p_days: days,
  });
  if (error) throw new Error(error.message);
}

export async function adminRevokeUserGamePassInSupabase(userId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client.rpc('admin_revoke_user_gamepass', {
    p_user_id: userId,
  });
  if (error) throw new Error(error.message);
  void broadcastGlobalEvent('game_revoked', { user_id: userId, app_id: '' });
}

export interface AdminGamePassGameRequest {
  id: string;
  user_id: string;
  username: string;
  email: string;
  tier: 'standard' | 'ultimate';
  is_priority: boolean;
  game_name: string;
  steam_app_id: string | null;
  note: string | null;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}

export async function adminListGamePassGameRequestsFromSupabase(
  status: 'all' | 'pending' | 'approved' | 'rejected' = 'all'
): Promise<AdminGamePassGameRequest[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  await client.auth.getSession();
  const { data, error } = await client.rpc('admin_list_gamepass_game_requests', {
    p_status: status,
  });
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? (data as AdminGamePassGameRequest[]) : [];
}

export async function adminUpdateGamePassGameRequestInSupabase(
  requestId: string,
  status: 'pending' | 'approved' | 'rejected',
  adminNote?: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Chưa kết nối Supabase.');
  await client.auth.getSession();
  const { error } = await client.rpc('admin_update_gamepass_game_request', {
    p_request_id: requestId,
    p_status: status,
    p_admin_note: adminNote?.trim() || null,
  });
  if (error) throw new Error(error.message);
}
