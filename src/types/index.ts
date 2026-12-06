export interface HubcapGame {
  game_id: string;
  game_name: string;
  header_image: string;
  uploaded_date: string;
  manifest_available: boolean;
  manifest_size: number;
  manifest_updated: string;
  app_type: string;
}

export interface HubcapLibraryResponse {
  status: string;
  total_count: number;
  limit: number;
  offset: number;
  search: string | null;
  sort_by: string;
  games: HubcapGame[];
  timestamp: string;
}

export interface HubcapStatusResponse {
  app_id: string;
  game_name: string;
  status: string;
  manifest_file_exists: boolean;
  auto_update_enabled: boolean | null;
  update_in_progress: boolean;
  file_size: number;
  file_modified: string;
  file_age_days: number;
  needs_update: boolean;
  update_reason: string | null;
  timestamp: string;
}

export interface SteamMovie {
  id: number;
  name: string;
  thumbnail: string;
  hls_h264?: string;
  dash_h264?: string;
  dash_av1?: string;
  webm?: {
    480?: string;
    max?: string;
  };
  mp4?: {
    480?: string;
    max?: string;
  };
  highlight?: boolean;
}

export interface SteamAppDetailsData {
  name: string;
  steam_appid: number;
  short_description?: string;
  detailed_description?: string;
  about_the_game?: string;
  header_image?: string;
  background?: string;
  is_free?: boolean;
  developers?: string[];
  publishers?: string[];
  genres?: Array<{
    id: string;
    description: string;
  }>;
  release_date?: {
    coming_soon?: boolean;
    date?: string;
  };
  price_overview?: {
    currency: string;
    initial: number;
    final: number;
    discount_percent?: number;
    initial_formatted?: string;
    final_formatted?: string;
  };
  movies?: SteamMovie[];
  screenshots?: Array<{
    id: number;
    path_thumbnail: string;
    path_full: string;
  }>;
  pc_requirements?:
    | {
        minimum?: string;
        recommended?: string;
      }
    | unknown[];
  supported_languages?: string;
  categories?: Array<{
    id: number;
    description: string;
  }>;
  metacritic?: {
    score: number;
    url?: string;
  };
  recommendations?: {
    total: number;
  };
  platforms?: {
    windows?: boolean;
    mac?: boolean;
    linux?: boolean;
  };
  dlc?: number[];
}

export interface UserOwnedDlc {
  id: string;
  user_id: string;
  game_app_id: string;
  dlc_app_id: string;
  dlc_name: string;
  header_image?: string | null;
  price_paid_coins: number;
  is_enabled: boolean;
  purchased_at?: string;
}

export interface StoreGame {
  id: string;
  app_id: string;
  name: string;
  short_description?: string | null;
  header_image: string;
  background_image?: string | null;
  developers?: string[];
  publishers?: string[];
  genres?: string[];
  release_date?: string | null;
  is_free: boolean;
  steam_price_vnd: number;
  price_coins: number;
  is_active: boolean;
  is_featured?: boolean;
  featured_order?: number;
  sale_type?: 'percent' | 'fixed_price' | null;
  sale_value?: number | null;
  sale_ends_at?: string | null;
  vietnamese_patch_url?: string | null;
  vietnamese_patch_install_dir?: string | null;
  vietnamese_patch_executable?: string | null;
  vietnamese_patch_launch_options?: string | null;
  view_count?: number;
  created_at?: string;
  updated_at?: string;
}

export function getEffectiveGamePrice(game: StoreGame): {
  isOnSale: boolean;
  originalPrice: number;
  finalPrice: number;
  discountPct: number;
  endsAt: string | null;
} {
  const originalPrice = game.is_free ? 0 : Math.max(0, Number(game.price_coins || 0));
  if (
    game.is_free ||
    originalPrice <= 0 ||
    !game.sale_ends_at ||
    new Date(game.sale_ends_at).getTime() <= Date.now()
  ) {
    return {
      isOnSale: false,
      originalPrice,
      finalPrice: originalPrice,
      discountPct: 0,
      endsAt: null,
    };
  }

  let finalPrice = originalPrice;
  if (game.sale_type === 'percent' && game.sale_value && game.sale_value > 0 && game.sale_value < 100) {
    finalPrice = Math.max(0, Math.round((originalPrice * (100 - game.sale_value)) / 100));
  } else if (
    game.sale_type === 'fixed_price' &&
    game.sale_value !== null &&
    game.sale_value !== undefined
  ) {
    finalPrice = Math.min(originalPrice, Math.max(0, Math.round(game.sale_value)));
  }

  const isOnSale = finalPrice < originalPrice;
  const discountPct =
    isOnSale && originalPrice > 0
      ? Math.max(1, Math.round(((originalPrice - finalPrice) / originalPrice) * 100))
      : 0;

  return {
    isOnSale,
    originalPrice,
    finalPrice,
    discountPct,
    endsAt: isOnSale ? game.sale_ends_at : null,
  };
}

export interface SupabaseTokenRecord {
  id?: string;
  service_name: string;
  token_value: string;
  label?: string;
  notes?: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface FixTagDefinition {
  id: string;
  label: string;
  color: 'emerald' | 'cyan' | 'purple' | 'rose' | 'indigo' | 'amber';
  desc: string;
}

export const FIX_TAGS: FixTagDefinition[] = [
  { id: 'tested', label: 'Tested', color: 'emerald', desc: 'Đã kiểm nghiệm hoạt động tốt' },
  { id: 'online', label: 'Online', color: 'cyan', desc: 'Chơi qua mạng / Online multiplayer' },
  { id: 'bypass', label: 'Bypass', color: 'purple', desc: 'Vượt bảo vệ DRM / Bypass' },
  { id: 'unstable', label: 'Không Ổn Định', color: 'rose', desc: 'Có thể giật lag hoặc chập chờn' },
  { id: 'specific_version', label: 'Phiên Bản Cụ Thể', color: 'indigo', desc: 'Chỉ tương thích bản game nhất định' },
  { id: 'extra_steps', label: 'Cần Thiết Lập Thêm', color: 'amber', desc: 'Cần làm thêm bước thiết lập phụ' },
];

export function normalizeFixTags(fix: Partial<GameFix>): string[] {
  const result: string[] = [];
  if (Array.isArray(fix.tags)) {
    for (const t of fix.tags) {
      const match = FIX_TAGS.find(
        (def) => def.label.toLowerCase() === t.toLowerCase() || def.id.toLowerCase() === t.toLowerCase()
      );
      const label = match ? match.label : t.trim();
      if (label && !result.includes(label)) {
        result.push(label);
      }
    }
  }

  // Fallback: check embedded comments in description <!-- TAGS:tag1,tag2 -->
  if (fix.description && fix.description.includes('<!-- TAGS:')) {
    const match = fix.description.match(/<!-- TAGS:(.*?) -->/);
    if (match && match[1]) {
      const embedded = match[1].split(',').map((s) => s.trim()).filter(Boolean);
      for (const t of embedded) {
        const defMatch = FIX_TAGS.find(
          (def) => def.label.toLowerCase() === t.toLowerCase() || def.id.toLowerCase() === t.toLowerCase()
        );
        const label = defMatch ? defMatch.label : t;
        if (label && !result.includes(label)) {
          result.push(label);
        }
      }
    }
  }

  // Fallback: match from fix_title if title contains tag keyword
  if (result.length === 0 && fix.fix_title) {
    const titleLower = fix.fix_title.toLowerCase();
    for (const def of FIX_TAGS) {
      if (titleLower.includes(def.label.toLowerCase())) {
        result.push(def.label);
      }
    }
  }

  return result;
}

export interface GameFix {
  id: string;
  app_id: string;
  game_name: string;
  banner_url: string;
  fix_title: string;
  version?: string;
  description?: string;
  download_url: string;
  exe_name?: string;
  folder_name?: string;
  expected_build_id?: string | null;
  pinned_manifests?: Record<string, string> | null;
  launch_options?: string | null;
  file_size?: string;
  author?: string;
  tags?: string[];
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface GameSaveFileInfo {
  relative_path: string;
  full_path: string;
  size_bytes: number;
  modified_time: string;
}

export interface GameSaveSummary {
  app_id: string;
  game_name: string;
  account_id: string;
  local_save_path?: string | null;
  storage_type: string;
  file_count: number;
  total_size_bytes: number;
  last_modified: string;
  save_count: number;
  banner_url?: string | null;
}

export interface GameSaveEntry {
  id: string;
  name: string;
  app_id: string;
  created_at: string;
  file_count: number;
  total_size_bytes: number;
  is_active: boolean;
  gdrive_folder_id?: string | null;
  save_type?: 'auto' | 'manual';
  content_hash?: string | null;
  created_ts?: number;
  files: GameSaveFileInfo[];
}

export interface JunkCategory {
  id: string;
  name: string;
  description: string;
  icon: string;
  size_bytes: number;
  file_count: number;
  default_checked: boolean;
  danger_level: 'safe' | 'recommended' | 'optional';
}

export interface SteamCleanerReport {
  total_bytes: number;
  total_files: number;
  is_steam_running: boolean;
  steam_path: string;
  categories: JunkCategory[];
}

export interface CleanResult {
  freed_bytes: number;
  removed_files: number;
  steam_restarted: boolean;
  success: boolean;
  message: string;
}

export interface DiskInfo {
  mount_point: string;
  name: string;
  file_system: string;
  total_bytes: number;
  available_bytes: number;
  used_bytes: number;
  is_removable: boolean;
}

export interface StorageLayer {
  id: string;
  label: string;
  color: string;
  bytes: number;
  percent: number;
}

export interface DiskStorageBreakdown {
  mount_point: string;
  total_bytes: number;
  used_bytes: number;
  free_bytes: number;
  is_steam_running: boolean;
  layers: StorageLayer[];
  categories: JunkCategory[];
}

export interface Voucher {
  id: string;
  code: string;
  discount_type: 'fixed' | 'percent';
  discount_value: number;
  max_uses: number;
  used_count: number;
  max_uses_per_user?: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface VoucherValidationResult {
  valid: boolean;
  code: string;
  discount_type: 'fixed' | 'percent';
  discount_value: number;
  discount_coins: number;
  final_price_coins: number;
  remaining_uses: number;
  max_uses_per_user?: number;
}

export interface Giftcode {
  id: string;
  code: string;
  reward_type: 'coin' | 'game';
  coin_amount?: number | null;
  game_id?: string | null;
  app_id?: string | null;
  game_name?: string | null;
  max_uses?: number;
  used_count?: number;
  max_uses_per_user?: number;
  is_redeemed: boolean;
  redeemed_by?: string | null;
  redeemed_at?: string | null;
  created_at?: string;
}

export interface AppMaintenanceSettings {
  id: number;
  is_locked: boolean;
  announcement_enabled: boolean;
  template_key: string;
  title: string;
  message: string;
  eta_text?: string | null;
  updated_at?: string;
}

export interface UserNotification {
  id: string;
  target_user_id?: string | null;
  title: string;
  message: string;
  category: 'info' | 'promo' | 'update' | 'warning';
  created_at: string;
}

export interface GiftcodeRedeemResult {
  success: boolean;
  reward_type: 'coin' | 'game';
  coin_amount?: number;
  app_id?: string;
  game_name?: string;
  new_balance: number;
  total_deposited_coins?: number;
}

export type BadgeRequirementType =
  | 'owned_games'
  | 'total_deposited'
  | 'admin_granted'
  | 'total_gems_spent'
  | 'played_games_count'
  | 'played_hours'
  | 'sines_pass_days';

export interface Badge {
  id: string;
  name: string;
  svg_icon: string;
  requirement_type: BadgeRequirementType;
  requirement_value: number;
  badge_group?: string | null;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export function isBadgeImageUrl(icon?: string | null): boolean {
  const val = (icon || '').trim().toLowerCase();
  return val.startsWith('http://') || val.startsWith('https://') || val.startsWith('data:image/');
}

export type MarketItemType = 'avatar' | 'frame' | 'background';

export interface MarketItem {
  id: string;
  item_type: MarketItemType;
  name: string;
  image_url: string;
  price_gems: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export function isVideoMediaUrl(url?: string | null): boolean {
  return /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test((url || '').trim());
}

export function getFrameScale(url?: string | null): number {
  const match = (url || '').match(/#scale=([\d.]+)/i);
  if (!match) return 1;
  const parsed = Number(match[1]);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(1.8, Math.max(0.7, parsed));
}

export function stripFrameScale(url?: string | null): string {
  return (url || '').trim().replace(/#scale=[\d.]+/i, '');
}

export function withFrameScale(url: string, scale: number): string {
  const clean = stripFrameScale(url);
  if (!clean) return clean;
  const clamped = Math.min(1.8, Math.max(0.7, scale));
  if (Math.abs(clamped - 1) < 0.005) return clean;
  return `${clean}#scale=${clamped.toFixed(2)}`;
}

export interface SupportLink {
  id: string;
  platform: 'discord' | 'facebook' | 'youtube' | string;
  label: string;
  url: string;
  sort_order: number;
  is_active: boolean;
}

export interface TopupPublicConfig {
  is_enabled: boolean;
  is_configured: boolean;
  vnd_per_coin: number;
  min_coins: number;
}

export interface TopupOrder {
  id: string;
  user_id: string;
  order_code: string;
  amount_vnd: number;
  coins_amount: number;
  status: 'pending' | 'paid' | 'expired' | 'cancelled' | string;
  sepay_transaction_id?: string | null;
  sepay_reference_code?: string | null;
  paid_at?: string | null;
  expires_at: string;
  created_at: string;
}

export type TabType =
  | 'games'
  | 'game-detail'
  | 'library'
  | 'sinesx'
  | 'market'
  | 'friends'
  | 'topup'
  | 'profile'
  | 'fixes'
  | 'saves'
  | 'cleaner'
  | 'translator'
  | 'settings'
  | 'admin';
