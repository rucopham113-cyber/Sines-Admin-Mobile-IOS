import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Wrench,
  Lock,
  Search,
  Edit2,
  Trash2,
  ExternalLink,
  Check,
  AlertCircle,
  Loader2,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
  Gamepad2,
  Coins,
  Ticket,
  Shuffle,
  Copy,
  X,
  Gift,
  Images,
  ChevronUp,
  ChevronDown,
  Award,
  ShoppingBag,
  Gem,
  Tag,
  Palette,
  Eye,
  Sparkles,
  Users,
  ShieldCheck,
  BarChart3,
  SlidersHorizontal,
  Languages,
  Menu,
  LogOut,
  Bell,
  Crown,
  Upload
} from 'lucide-react';
import { AdminUsersSection } from './AdminUsersSection';
import { AdminHashSection } from './AdminHashSection';
import { AdminStatsSection } from './AdminStatsSection';
import { AdminGameClassificationSection } from './AdminGameClassificationSection';
import { AdminVietnamesePatchesSection } from './AdminVietnamesePatchesSection';
import { AdminMaintenanceSection } from './AdminMaintenanceSection';
import { AdminGamePassSection } from './AdminGamePassSection';
import { GameFix, StoreGame, SteamAppDetailsData, TabType, Voucher, Giftcode, Badge, BadgeRequirementType, MarketItem, MarketItemType, getEffectiveGamePrice, getFrameScale, isVideoMediaUrl, stripFrameScale, withFrameScale } from '../types';
import {
  EVENT_THEMES,
  EventTier,
  LauncherThemeSettings,
  resolveActiveLauncherTheme
} from '../services/eventThemes';
import {
  GameCommercialStats,
  LIFECYCLE_LABELS,
  PERFORMANCE_LABELS,
  POLICY_TIER_LABELS,
  classifyCatalog,
  generateEventSalePlan,
  getEventSaleRule,
} from '../services/eventSaleEngine';
import { fetchSteamAppDetails, fetchSteamBatchPrices, getSteamHeaderUrl } from '../services/api';
import {
  fetchGameFixesFromSupabase,
  createGameFixInSupabase,
  updateGameFixInSupabase,
  deleteGameFixFromSupabase,
  fetchLauncherThemeSettingsFromSupabase,
  updateLauncherThemeSettingsInSupabase,
  fetchStoreGamesFromSupabase,
  upsertStoreGameInSupabase,
  updateStoreGameInSupabase,
  deleteStoreGameFromSupabase,
  fetchVouchersFromSupabase,
  createVoucherInSupabase,
  updateVoucherInSupabase,
  deleteVoucherFromSupabase,
  fetchGiftcodesFromSupabase,
  createGiftcodeInSupabase,
  deleteGiftcodeFromSupabase,
  fetchBadgesFromSupabase,
  createBadgeInSupabase,
  updateBadgeInSupabase,
  deleteBadgeFromSupabase,
  adminGrantBadgeInSupabase,
  adminRevokeBadgeInSupabase,
  fetchMarketItemsFromSupabase,
  createMarketItemInSupabase,
  updateMarketItemInSupabase,
  deleteMarketItemFromSupabase,
  fetchGameCommercialStatsFromSupabase,
  applyEventSaleBatchInSupabase,
  syncAutoEventSaleInSupabase,
  openExternalUrl
} from '../services/supabase';

interface AdminTabProps {
  isAdmin: boolean;
  username?: string;
  onLogout?: () => void;
  onNavigate: (tab: TabType) => void;
  onFixesUpdated?: () => void;
  onStoreGamesUpdated?: () => void;
  onBadgesUpdated?: () => void;
  onMarketItemsUpdated?: () => void;
  onThemeSettingsUpdated?: () => void;
}

function extractSteamAppId(raw: string): string {
  const linkMatch = raw.match(/\/app\/(\d+)/i);
  if (linkMatch) return linkMatch[1];
  return raw.trim();
}

function extractMultipleSteamAppIds(raw: string): string[] {
  const tokens = raw.split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const token of tokens) {
    const linkMatch = token.match(/\/app\/(\d+)/i);
    const id = linkMatch ? linkMatch[1] : (/^\d{2,}$/.test(token) ? token : '');
    if (id && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

interface BulkGameDraft {
  app_id: string;
  name: string;
  header_image: string;
  background_image: string;
  short_description: string;
  developers: string[];
  publishers: string[];
  genres: string[];
  release_date: string;
  steam_price_vnd: number;
  price_coins: number;
  is_free: boolean;
  loading: boolean;
}

const MAX_GAME_PRICE_COINS = 299;

function sanitizeSvg(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .trim();
}

function computeCoinsFromSteamVnd(steamVnd: number): number {
  const exact = (Math.max(0, steamVnd) * 0.25) / 1000;
  const floor = Math.floor(exact);
  const frac = exact - floor;
  const rounded = Math.max(0, frac > 0.5 + 1e-9 ? Math.ceil(exact) : floor);
  return Math.min(MAX_GAME_PRICE_COINS, rounded);
}

function computeVndAndCoinsFromPriceOverview(
  po?: SteamAppDetailsData['price_overview'] | null
): { steamVnd: number; coins: number } {
  if (!po) return { steamVnd: 0, coins: 0 };
  const rawMinor = po.initial || po.final || 0;
  const rawSteamVnd = po.currency === 'VND' ? rawMinor / 100 : (rawMinor / 100) * 25000;
  const coins = computeCoinsFromSteamVnd(rawSteamVnd);
  return { steamVnd: Math.round(rawSteamVnd), coins };
}

function computeSteamVndAndCoins(details: SteamAppDetailsData): {
  isFree: boolean;
  steamVnd: number;
  coins: number;
} {
  if (details.is_free) {
    return { isFree: true, steamVnd: 0, coins: 0 };
  }

  const { steamVnd, coins } = computeVndAndCoinsFromPriceOverview(details.price_overview);
  return { isFree: false, steamVnd, coins };
}

export const AdminTab: React.FC<AdminTabProps> = ({
  isAdmin,
  username,
  onLogout,
  onNavigate,
  onFixesUpdated,
  onStoreGamesUpdated,
  onBadgesUpdated,
  onMarketItemsUpdated,
  onThemeSettingsUpdated
}) => {
  // Sidebar section: 'games' | 'carousel' | 'sales' | 'themes' | 'vouchers' | 'giftcodes' | 'badges' | 'cosmetics' | 'fixes' | 'vietnamese' | 'users' | 'hash' | 'stats' | 'classification' | 'notifications' | 'maintenance'
  const [adminSection, setAdminSection] = useState<'games' | 'carousel' | 'sales' | 'themes' | 'vouchers' | 'giftcodes' | 'badges' | 'cosmetics' | 'fixes' | 'vietnamese' | 'gamepass' | 'users' | 'hash' | 'stats' | 'classification' | 'notifications' | 'maintenance'>('games');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleShellTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) {
      swipeStartRef.current = null;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('.m-scroll-x')) {
      swipeStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleShellTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dy) > 48) return;
    if (!mobileNavOpen && dx > 55) {
      setMobileNavOpen(true);
    } else if (mobileNavOpen && dx < -55) {
      setMobileNavOpen(false);
    }
  };
  const [carouselSearch, setCarouselSearch] = useState<string>('');
  const [gamesPage, setGamesPage] = useState<number>(1);
  const [carouselPage, setCarouselPage] = useState<number>(1);
  const [updatingCarousel, setUpdatingCarousel] = useState<boolean>(false);
  const adminMainRef = useRef<HTMLDivElement | null>(null);

  // ============================================================================
  // STORE GAMES STATE
  // ============================================================================
  const [storeGames, setStoreGames] = useState<StoreGame[]>([]);
  const [loadingGames, setLoadingGames] = useState<boolean>(false);
  const [gameListSearch, setGameListSearch] = useState<string>('');

  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [gAppId, setGAppId] = useState<string>('');
  const [gName, setGName] = useState<string>('');
  const [gHeaderImage, setGHeaderImage] = useState<string>('');
  const [gBackgroundImage, setGBackgroundImage] = useState<string>('');
  const [gShortDesc, setGShortDesc] = useState<string>('');
  const [gVietnamesePatchUrl, setGVietnamesePatchUrl] = useState<string>('');
  const [gDevelopers, setGDevelopers] = useState<string[]>([]);
  const [gPublishers, setGPublishers] = useState<string[]>([]);
  const [gGenres, setGGenres] = useState<string[]>([]);
  const [gReleaseDate, setGReleaseDate] = useState<string>('');
  const [gIsFree, setGIsFree] = useState<boolean>(false);
  const [gSteamPriceVnd, setGSteamPriceVnd] = useState<number>(0);
  const [gPriceCoins, setGPriceCoins] = useState<number>(0);
  const [gIsActive, setGIsActive] = useState<boolean>(true);

  const [isSearchingGameSteam, setIsSearchingGameSteam] = useState<boolean>(false);
  const [gameStatusMessage, setGameStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submittingGame, setSubmittingGame] = useState<boolean>(false);
  const gameLookupTimeoutRef = useRef<number | null>(null);

  // Bulk upload popup state (2+ App IDs)
  const [bulkModalOpen, setBulkModalOpen] = useState<boolean>(false);
  const [bulkItems, setBulkItems] = useState<BulkGameDraft[]>([]);
  const [bulkSubmitting, setBulkSubmitting] = useState<boolean>(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkSkippedCount, setBulkSkippedCount] = useState<number>(0);

  // ============================================================================
  // FIXES STATE
  // ============================================================================
  const [fixes, setFixes] = useState<GameFix[]>([]);
  const [loadingFixes, setLoadingFixes] = useState<boolean>(false);
  const [listSearch, setListSearch] = useState<string>('');

  const [editingFixId, setEditingFixId] = useState<string | null>(null);
  const [appId, setAppId] = useState<string>('');
  const [fixGameSearch, setFixGameSearch] = useState<string>('');
  const [fixGamePickerOpen, setFixGamePickerOpen] = useState<boolean>(false);
  const fixPickerRef = useRef<HTMLDivElement | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string>('');
  const [exeName, setExeName] = useState<string>('');
  const [folderName, setFolderName] = useState<string>('');
  const [expectedBuildId, setExpectedBuildId] = useState<string>('');
  const [pinnedManifestsText, setPinnedManifestsText] = useState<string>('');
  const [fixLaunchOptions, setFixLaunchOptions] = useState<string>('');
  const [isActive, setIsActive] = useState<boolean>(true);

  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // ============================================================================
  // TIMED GAME SALES STATE
  // ============================================================================
  const [saleGameId, setSaleGameId] = useState<string>('');
  const [saleGameSearch, setSaleGameSearch] = useState<string>('');
  const [salePickerOpen, setSalePickerOpen] = useState<boolean>(false);
  const salePickerRef = useRef<HTMLDivElement | null>(null);
  const [saleType, setSaleType] = useState<'percent' | 'fixed_price'>('percent');
  const [saleValue, setSaleValue] = useState<number>(20);
  const [saleHours, setSaleHours] = useState<number>(24);
  const [savingSale, setSavingSale] = useState<boolean>(false);
  const [saleStatus, setSaleStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // ============================================================================
  // EVENT SALE ENGINE STATE
  // ============================================================================
  const [salesSubTab, setSalesSubTab] = useState<'engine' | 'manual'>('engine');
  const [commercialStats, setCommercialStats] = useState<Record<string, GameCommercialStats>>({});
  const [loadingStats, setLoadingStats] = useState<boolean>(false);
  const [engineEventId, setEngineEventId] = useState<string>('mega_new_year');
  const [engineTargetCount, setEngineTargetCount] = useState<number>(120);
  const [engineHours, setEngineHours] = useState<number>(72);
  const [engineClearExisting, setEngineClearExisting] = useState<boolean>(true);
  const [engineExcludedIds, setEngineExcludedIds] = useState<Record<string, boolean>>({});
  const [applyingEngineSale, setApplyingEngineSale] = useState<boolean>(false);
  const [syncingAutoSale, setSyncingAutoSale] = useState<boolean>(false);
  const [engineStatus, setEngineStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // ============================================================================
  // EVENT THEME SETTINGS STATE
  // ============================================================================
  const [themeSettings, setThemeSettings] = useState<LauncherThemeSettings>({
    mode: 'auto',
    manual_theme_id: null,
    manual_flash_sale_id: null,
    disabled_event_ids: ['special_human_rights'],
    event_banners: {},
  });
  const [themeTierTab, setThemeTierTab] = useState<EventTier>('mega_sale');
  const [themeSearch, setThemeSearch] = useState<string>('');
  const [savingTheme, setSavingTheme] = useState<boolean>(false);
  const [themeStatus, setThemeStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // ============================================================================
  // VOUCHERS STATE
  // ============================================================================
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loadingVouchers, setLoadingVouchers] = useState<boolean>(false);
  const [voucherSearch, setVoucherSearch] = useState<string>('');
  const [vCode, setVCode] = useState<string>('');
  const [vType, setVType] = useState<'fixed' | 'percent'>('percent');
  const [vValue, setVValue] = useState<number>(10);
  const [vMaxUses, setVMaxUses] = useState<number>(10);
  const [vMaxUsesPerUser, setVMaxUsesPerUser] = useState<number>(1);
  const [vActive, setVActive] = useState<boolean>(true);
  const [submittingVoucher, setSubmittingVoucher] = useState<boolean>(false);
  const [voucherStatus, setVoucherStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedVoucherId, setCopiedVoucherId] = useState<string | null>(null);

  // ============================================================================
  // GIFTCODES STATE
  // ============================================================================
  const [giftcodes, setGiftcodes] = useState<Giftcode[]>([]);
  const [loadingGiftcodes, setLoadingGiftcodes] = useState<boolean>(false);
  const [giftcodeSearch, setGiftcodeSearch] = useState<string>('');
  const [gcCode, setGcCode] = useState<string>('');
  const [gcType, setGcType] = useState<'coin' | 'game'>('coin');
  const [gcCoinAmount, setGcCoinAmount] = useState<number>(50);
  const [gcMaxUses, setGcMaxUses] = useState<number>(1);
  const [gcMaxUsesPerUser, setGcMaxUsesPerUser] = useState<number>(1);
  const [gcGameId, setGcGameId] = useState<string>('');
  const [gcGameSearch, setGcGameSearch] = useState<string>('');
  const [gcGamePickerOpen, setGcGamePickerOpen] = useState<boolean>(false);
  const gcPickerRef = useRef<HTMLDivElement | null>(null);
  const [submittingGc, setSubmittingGc] = useState<boolean>(false);
  const [gcStatus, setGcStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedGcId, setCopiedGcId] = useState<string | null>(null);

  // ============================================================================
  // BADGES STATE
  // ============================================================================
  const [badges, setBadges] = useState<Badge[]>([]);
  const [loadingBadges, setLoadingBadges] = useState<boolean>(false);
  const [editingBadgeId, setEditingBadgeId] = useState<string | null>(null);
  const [bName, setBName] = useState<string>('');
  const [bSvgIcon, setBSvgIcon] = useState<string>('');
  const [bGroup, setBGroup] = useState<string>('');
  const [bGroupCreating, setBGroupCreating] = useState<boolean>(false);
  const [bReqType, setBReqType] = useState<BadgeRequirementType>('owned_games');
  const [bReqValue, setBReqValue] = useState<number>(1);
  const [submittingBadge, setSubmittingBadge] = useState<boolean>(false);
  const [uploadingBadgeImage, setUploadingBadgeImage] = useState<boolean>(false);
  const badgeFileInputRef = useRef<HTMLInputElement | null>(null);
  const [expandedBadgeGroups, setExpandedBadgeGroups] = useState<Record<string, boolean>>({});
  const [badgeStatus, setBadgeStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [grantBadgeId, setGrantBadgeId] = useState<string>('');
  const [grantIdentifier, setGrantIdentifier] = useState<string>('');
  const [grantingBadge, setGrantingBadge] = useState<boolean>(false);
  const [grantStatus, setGrantStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // ============================================================================
  // MARKET COSMETICS STATE
  // ============================================================================
  const [marketItems, setMarketItems] = useState<MarketItem[]>([]);
  const [loadingMarketItems, setLoadingMarketItems] = useState<boolean>(false);
  const [marketFilterType, setMarketFilterType] = useState<'all' | MarketItemType>('all');
  const [marketSearch, setMarketSearch] = useState<string>('');
  const [editingMarketId, setEditingMarketId] = useState<string | null>(null);
  const [mType, setMType] = useState<MarketItemType>('frame');
  const [mName, setMName] = useState<string>('');
  const [mImageUrl, setMImageUrl] = useState<string>('');
  const [mFrameScale, setMFrameScale] = useState<number>(1);
  const [mPriceGems, setMPriceGems] = useState<number>(50);
  const [mIsActive, setMIsActive] = useState<boolean>(true);
  const [submittingMarket, setSubmittingMarket] = useState<boolean>(false);
  const [marketStatus, setMarketStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (gcPickerRef.current && !gcPickerRef.current.contains(e.target as Node)) {
        setGcGamePickerOpen(false);
      }
      if (fixPickerRef.current && !fixPickerRef.current.contains(e.target as Node)) {
        setFixGamePickerOpen(false);
      }
      if (salePickerRef.current && !salePickerRef.current.contains(e.target as Node)) {
        setSalePickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const loadCommercialStats = async () => {
    setLoadingStats(true);
    try {
      const map = await fetchGameCommercialStatsFromSupabase();
      setCommercialStats(map);
    } catch (err) {
      console.warn('Failed to load commercial stats:', err);
    } finally {
      setLoadingStats(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadStoreGames();
      loadFixes();
      loadVouchers();
      loadGiftcodes();
      loadBadges();
      loadMarketItems();
      loadCommercialStats();
      fetchLauncherThemeSettingsFromSupabase()
        .then((cfg) => setThemeSettings(cfg))
        .catch(() => {});
    }
  }, [isAdmin]);

  const loadMarketItems = async () => {
    setLoadingMarketItems(true);
    try {
      const data = await fetchMarketItemsFromSupabase(true);
      setMarketItems(data);
    } catch (err) {
      console.warn('Failed to load market items in admin tab:', err);
    } finally {
      setLoadingMarketItems(false);
    }
  };

  const loadBadges = async () => {
    setLoadingBadges(true);
    try {
      const data = await fetchBadgesFromSupabase();
      setBadges(data);
    } catch (err) {
      console.warn('Failed to load badges in admin tab:', err);
    } finally {
      setLoadingBadges(false);
    }
  };

  const loadGiftcodes = async () => {
    setLoadingGiftcodes(true);
    try {
      const data = await fetchGiftcodesFromSupabase();
      setGiftcodes(data);
    } catch (err) {
      console.warn('Failed to load giftcodes in admin tab:', err);
    } finally {
      setLoadingGiftcodes(false);
    }
  };

  const loadVouchers = async () => {
    setLoadingVouchers(true);
    try {
      const data = await fetchVouchersFromSupabase();
      setVouchers(data);
    } catch (err) {
      console.warn('Failed to load vouchers in admin tab:', err);
    } finally {
      setLoadingVouchers(false);
    }
  };

  const loadStoreGames = async () => {
    setLoadingGames(true);
    try {
      const data = await fetchStoreGamesFromSupabase(true);
      setStoreGames(data);
    } catch (err) {
      console.warn('Failed to load store games in admin tab:', err);
    } finally {
      setLoadingGames(false);
    }
  };

  const loadFixes = async () => {
    setLoadingFixes(true);
    try {
      const data = await fetchGameFixesFromSupabase(true);
      setFixes(data);
    } catch (err) {
      console.warn('Failed to load fixes in admin tab:', err);
    } finally {
      setLoadingFixes(false);
    }
  };

  // ============================================================================
  // STORE GAME HANDLERS
  // ============================================================================
  const openBulkUploadModal = async (rawIds: string[], skippedCount = 0) => {
    const existingSet = new Set(storeGames.map((g) => String(g.app_id).trim()));
    const ids = rawIds.filter((id) => !existingSet.has(id));
    const totalSkipped = skippedCount + (rawIds.length - ids.length);

    if (ids.length === 0) {
      setGameStatusMessage({
        type: 'error',
        text: `Tất cả ${totalSkipped} App ID đã có trên Cửa Hàng — đã bỏ qua.`,
      });
      return;
    }

    setBulkError(null);
    setBulkSkippedCount(totalSkipped);
    setBulkItems(
      ids.map((id) => ({
        app_id: id,
        name: `Steam App ${id}`,
        header_image: getSteamHeaderUrl(id),
        background_image: '',
        short_description: '',
        developers: [],
        publishers: [],
        genres: [],
        release_date: '',
        steam_price_vnd: 0,
        price_coins: 0,
        is_free: true,
        loading: true,
      }))
    );
    setBulkModalOpen(true);

    // Phase 1: Batch-fetch Steam prices in chunks of 50 (avoids 200-req rate limit for 1,000+ games)
    const batchPriceMap: Record<string, NonNullable<SteamAppDetailsData['price_overview']>> = {};
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      try {
        const prices = await fetchSteamBatchPrices(chunk);
        Object.assign(batchPriceMap, prices);
        if (Object.keys(prices).length > 0) {
          setBulkItems((prev) =>
            prev.map((item) => {
              const po = prices[item.app_id];
              if (!po) return item;
              const { steamVnd, coins } = computeVndAndCoinsFromPriceOverview(po);
              return {
                ...item,
                steam_price_vnd: steamVnd,
                price_coins: coins,
                is_free: coins === 0,
              };
            })
          );
        }
      } catch {
        /* continue next chunk */
      }
    }

    // Phase 2: Metadata (use SteamCMD API for large batches > 80 to avoid Steam Store throttling)
    let cursor = 0;
    const useSteamCmdBulk = ids.length > 80;
    const workerCount = Math.min(useSteamCmdBulk ? 6 : 3, ids.length);
    const runWorker = async () => {
      while (cursor < ids.length) {
        const idx = cursor++;
        const id = ids[idx];
        const batchPo = batchPriceMap[id];
        const batchPricing = batchPo ? computeVndAndCoinsFromPriceOverview(batchPo) : null;

        try {
          if (useSteamCmdBulk) {
            const res = await fetch(`https://api.steamcmd.net/v1/info/${id}`);
            const json = res.ok ? await res.json() : null;
            const common = json?.data?.[id]?.common;
            const associations = common?.associations as
              | Record<string, { type?: string; name?: string }>
              | undefined;
            const devs: string[] = [];
            const pubs: string[] = [];
            if (associations && typeof associations === 'object') {
              for (const assoc of Object.values(associations)) {
                if (!assoc?.name) continue;
                if (assoc.type === 'developer') devs.push(assoc.name);
                else if (assoc.type === 'publisher') pubs.push(assoc.name);
              }
            }
            const name =
              typeof common?.name === 'string' && common.name.trim()
                ? common.name.trim()
                : `Steam App ${id}`;
            const rawHeader = common?.header_image;
            const headerPath =
              typeof rawHeader === 'string'
                ? rawHeader
                : rawHeader?.english ||
                  (rawHeader && typeof rawHeader === 'object'
                    ? (Object.values(rawHeader)[0] as string | undefined)
                    : undefined) ||
                  common?.library_assets_full?.library_header?.image?.english;
            const heroPath = common?.library_assets_full?.library_hero?.image?.english as
              | string
              | undefined;
            const headerImage = headerPath
              ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/${headerPath}`
              : getSteamHeaderUrl(id);
            const backgroundImage = heroPath
              ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/${heroPath}`
              : '';
            const rawReleaseTs = Number(common?.steam_release_date);
            const releaseDate =
              Number.isFinite(rawReleaseTs) && rawReleaseTs > 0
                ? new Date(rawReleaseTs * 1000).toISOString().slice(0, 10)
                : '';
            const finalCoins = batchPricing ? batchPricing.coins : 0;
            setBulkItems((prev) =>
              prev.map((item) =>
                item.app_id === id
                  ? {
                      ...item,
                      name,
                      header_image: headerImage,
                      background_image: backgroundImage,
                      developers: devs,
                      publishers: pubs,
                      release_date: releaseDate,
                      steam_price_vnd: batchPricing ? batchPricing.steamVnd : 0,
                      price_coins: finalCoins,
                      is_free: finalCoins === 0,
                      loading: false,
                    }
                  : item
              )
            );
          } else {
            const details = await fetchSteamAppDetails(id);
            if (details && details.name && !details.name.startsWith(`Steam App ${id}`)) {
              const pricing = computeSteamVndAndCoins(details);
              const resolvedSteamVnd =
                pricing.coins > 0 ? pricing.steamVnd : batchPricing?.steamVnd ?? 0;
              const resolvedCoins =
                pricing.coins > 0 ? pricing.coins : batchPricing?.coins ?? 0;
              const finalCoins = details.is_free ? 0 : resolvedCoins;
              setBulkItems((prev) =>
                prev.map((item) =>
                  item.app_id === id
                    ? {
                        ...item,
                        name: details.name,
                        header_image: details.header_image || getSteamHeaderUrl(id),
                        background_image: details.background || '',
                        short_description: details.short_description || '',
                        developers: Array.isArray(details.developers) ? details.developers : [],
                        publishers: Array.isArray(details.publishers) ? details.publishers : [],
                        genres: Array.isArray(details.genres)
                          ? details.genres.map((g) => g.description).filter(Boolean)
                          : [],
                        release_date: details.release_date?.date || '',
                        steam_price_vnd: finalCoins === 0 ? 0 : resolvedSteamVnd,
                        price_coins: finalCoins,
                        is_free: finalCoins === 0,
                        loading: false,
                      }
                    : item
                )
              );
            } else {
              const fallbackCoins = batchPricing ? batchPricing.coins : 0;
              setBulkItems((prev) =>
                prev.map((item) =>
                  item.app_id === id
                    ? {
                        ...item,
                        loading: false,
                        steam_price_vnd: batchPricing ? batchPricing.steamVnd : 0,
                        price_coins: fallbackCoins,
                        is_free: fallbackCoins === 0,
                      }
                    : item
                )
              );
            }
          }
        } catch {
          const fallbackCoins = batchPricing ? batchPricing.coins : 0;
          setBulkItems((prev) =>
            prev.map((item) =>
              item.app_id === id
                ? {
                    ...item,
                    loading: false,
                    steam_price_vnd: batchPricing ? batchPricing.steamVnd : 0,
                    price_coins: fallbackCoins,
                    is_free: fallbackCoins === 0,
                  }
                : item
            )
          );
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, runWorker));
  };

  const handleBulkSaveGames = async () => {
    if (bulkSubmitting || bulkItems.length === 0) return;
    setBulkError(null);
    setBulkSubmitting(true);
    try {
      for (const item of bulkItems) {
        await upsertStoreGameInSupabase({
          app_id: item.app_id,
          name: item.name.trim() || `Steam App ${item.app_id}`,
          short_description: item.short_description,
          header_image: item.header_image || getSteamHeaderUrl(item.app_id),
          background_image: item.background_image,
          developers: item.developers,
          publishers: item.publishers,
          genres: item.genres,
          release_date: item.release_date,
          is_free: item.price_coins === 0,
          steam_price_vnd: item.steam_price_vnd,
          price_coins: Math.min(MAX_GAME_PRICE_COINS, Math.max(0, Math.round(item.price_coins))),
          is_active: true,
        });
      }
      const savedCount = bulkItems.length;
      setBulkModalOpen(false);
      setBulkItems([]);
      resetGameForm();
      setGameStatusMessage({
        type: 'success',
        text: `Đã đưa ${savedCount} game lên Cửa Hàng!`,
      });
      await loadStoreGames();
      onStoreGamesUpdated?.();
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setBulkError(msg || 'Không thể lưu danh sách game.');
    } finally {
      setBulkSubmitting(false);
    }
  };

  const handleGameSteamLookup = async (idToSearch?: string) => {
    const cleanId = extractSteamAppId(idToSearch || gAppId);
    if (!cleanId || !/^\d+$/.test(cleanId)) return;

    setGAppId(cleanId);
    setIsSearchingGameSteam(true);
    setGameStatusMessage(null);

    const fallbackBanner = getSteamHeaderUrl(cleanId);
    if (!gHeaderImage) setGHeaderImage(fallbackBanner);

    try {
      const details = await fetchSteamAppDetails(cleanId);
      if (details && details.name && !details.name.startsWith(`Steam App ${cleanId}`)) {
        setGName(details.name);
        setGHeaderImage(details.header_image || fallbackBanner);
        setGBackgroundImage(details.background || '');
        setGShortDesc(details.short_description || '');
        setGDevelopers(Array.isArray(details.developers) ? details.developers : []);
        setGPublishers(Array.isArray(details.publishers) ? details.publishers : []);
        setGGenres(
          Array.isArray(details.genres)
            ? details.genres.map((g) => g.description).filter(Boolean)
            : []
        );
        setGReleaseDate(details.release_date?.date || '');

        const pricing = computeSteamVndAndCoins(details);
        setGIsFree(pricing.isFree);
        setGSteamPriceVnd(pricing.steamVnd);
        setGPriceCoins(pricing.coins);
      }
    } catch {
      // ignore lookup error
    } finally {
      setIsSearchingGameSteam(false);
    }
  };

  const handleGameAppIdChange = (val: string) => {
    setGAppId(val);

    if (gameLookupTimeoutRef.current) window.clearTimeout(gameLookupTimeoutRef.current);

    const multiIds = extractMultipleSteamAppIds(val);
    const existingSet = new Set(storeGames.map((g) => String(g.app_id).trim()));

    if (!editingGameId && multiIds.length >= 2) {
      const newIds = multiIds.filter((id) => !existingSet.has(id));
      const skippedCount = multiIds.length - newIds.length;
      gameLookupTimeoutRef.current = window.setTimeout(() => {
        if (newIds.length === 0) {
          setGameStatusMessage({
            type: 'error',
            text: `Tất cả ${skippedCount} App ID đã có trên Cửa Hàng — đã bỏ qua.`,
          });
          return;
        }
        openBulkUploadModal(newIds, skippedCount);
      }, 400);
      return;
    }

    if (!editingGameId && multiIds.length === 1 && multiIds[0].length >= 3) {
      const singleId = multiIds[0];
      if (existingSet.has(singleId)) {
        setGameStatusMessage({
          type: 'error',
          text: `App ID ${singleId} đã có trên Cửa Hàng — đã bỏ qua.`,
        });
        return;
      }
      gameLookupTimeoutRef.current = window.setTimeout(() => {
        handleGameSteamLookup(singleId);
      }, 650);
    } else if (editingGameId && multiIds.length === 1 && multiIds[0].length >= 3) {
      const singleId = multiIds[0];
      gameLookupTimeoutRef.current = window.setTimeout(() => {
        handleGameSteamLookup(singleId);
      }, 650);
    }
  };

  const resetGameForm = () => {
    setEditingGameId(null);
    setGAppId('');
    setGName('');
    setGHeaderImage('');
    setGBackgroundImage('');
    setGShortDesc('');
    setGVietnamesePatchUrl('');
    setGDevelopers([]);
    setGPublishers([]);
    setGGenres([]);
    setGReleaseDate('');
    setGIsFree(false);
    setGSteamPriceVnd(0);
    setGPriceCoins(0);
    setGIsActive(true);
    setGameStatusMessage(null);
  };

  const handleEditStoreGame = (game: StoreGame) => {
    setEditingGameId(game.id);
    setGAppId(game.app_id);
    setGName(game.name);
    setGHeaderImage(game.header_image);
    setGBackgroundImage(game.background_image || '');
    setGShortDesc(game.short_description || '');
    setGVietnamesePatchUrl(game.vietnamese_patch_url || '');
    setGDevelopers(game.developers || []);
    setGPublishers(game.publishers || []);
    setGGenres(game.genres || []);
    setGReleaseDate(game.release_date || '');
    setGIsFree(game.is_free);
    setGSteamPriceVnd(game.steam_price_vnd);
    setGPriceCoins(game.price_coins);
    setGIsActive(game.is_active);
    setGameStatusMessage(null);
    adminMainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleGameActive = async (game: StoreGame) => {
    try {
      await updateStoreGameInSupabase(game.id, { is_active: !game.is_active });
      setStoreGames((prev) =>
        prev.map((g) => (g.id === game.id ? { ...g, is_active: !g.is_active } : g))
      );
      onStoreGamesUpdated?.();
    } catch (err: unknown) {
      alert(`Lỗi cập nhật trạng thái: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const handleDeleteStoreGame = async (game: StoreGame) => {
    const ok = window.confirm(`Bạn có chắc chắn muốn xóa game "${game.name}" khỏi Cửa Hàng?`);
    if (!ok) return;

    try {
      await deleteStoreGameFromSupabase(game.id);
      setStoreGames((prev) => prev.filter((g) => g.id !== game.id));
      if (editingGameId === game.id) resetGameForm();
      onStoreGamesUpdated?.();
    } catch (err: unknown) {
      alert(`Lỗi khi xóa game: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const handleSubmitGameForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setGameStatusMessage(null);

    const cleanAppId = extractSteamAppId(gAppId);
    const cleanName = gName.trim();
    const cleanBanner = gHeaderImage.trim() || getSteamHeaderUrl(cleanAppId);

    if (!cleanAppId || !/^\d+$/.test(cleanAppId)) {
      setGameStatusMessage({ type: 'error', text: 'Vui lòng nhập Steam App ID hợp lệ (hoặc dán link Steam).' });
      return;
    }
    if (!cleanName) {
      setGameStatusMessage({ type: 'error', text: 'Vui lòng nhập tên game (hoặc bấm Tra cứu Steam).' });
      return;
    }

    setSubmittingGame(true);
    try {
      const payload = {
        app_id: cleanAppId,
        name: cleanName,
        short_description: gShortDesc,
        header_image: cleanBanner,
        background_image: gBackgroundImage,
        developers: gDevelopers,
        publishers: gPublishers,
        genres: gGenres,
        release_date: gReleaseDate,
        is_free: gIsFree,
        steam_price_vnd: Math.max(0, Math.round(gSteamPriceVnd)),
        price_coins: gIsFree
          ? 0
          : Math.min(MAX_GAME_PRICE_COINS, Math.max(0, Math.round(gPriceCoins))),
        is_active: gIsActive,
        vietnamese_patch_url: gVietnamesePatchUrl.trim() || null,
      };

      if (editingGameId) {
        await updateStoreGameInSupabase(editingGameId, payload);
        setGameStatusMessage({ type: 'success', text: `Đã cập nhật "${cleanName}" trên Cửa Hàng!` });
      } else {
        await upsertStoreGameInSupabase(payload);
        setGameStatusMessage({ type: 'success', text: `Đã đưa "${cleanName}" lên Cửa Hàng!` });
        resetGameForm();
      }

      await loadStoreGames();
      onStoreGamesUpdated?.();
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setGameStatusMessage({ type: 'error', text: `Lỗi lưu game: ${msg}` });
    } finally {
      setSubmittingGame(false);
    }
  };

  const featuredGames = useMemo(
    () =>
      storeGames
        .filter((g) => g.is_featured)
        .sort((a, b) => (a.featured_order ?? 0) - (b.featured_order ?? 0)),
    [storeGames]
  );

  const carouselCandidateGames = useMemo(() => {
    const q = carouselSearch.trim().toLowerCase();
    return storeGames.filter(
      (g) => g.is_active && (!q || g.name.toLowerCase().includes(q) || g.app_id.includes(q))
    );
  }, [storeGames, carouselSearch]);

  const handleToggleFeaturedGame = async (game: StoreGame) => {
    if (updatingCarousel) return;
    const willFeature = !game.is_featured;
    if (willFeature && featuredGames.length >= 12) {
      alert('Carousel chỉ hỗ trợ tối đa 12 game được ghim.');
      return;
    }

    setUpdatingCarousel(true);
    try {
      const nextOrder = willFeature
        ? (featuredGames.reduce((max, item) => Math.max(max, item.featured_order ?? 0), 0) + 1)
        : 0;
      await updateStoreGameInSupabase(game.id, {
        is_featured: willFeature,
        featured_order: nextOrder,
      });
      await loadStoreGames();
      onStoreGamesUpdated?.();
    } catch (err: unknown) {
      alert(`Lỗi cập nhật Carousel: ${typeof err === 'string' ? err : (err as Error).message}`);
    } finally {
      setUpdatingCarousel(false);
    }
  };

  const handleMoveFeaturedGame = async (index: number, direction: -1 | 1) => {
    if (updatingCarousel) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= featuredGames.length) return;

    const reordered = [...featuredGames];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    setUpdatingCarousel(true);
    try {
      for (let i = 0; i < reordered.length; i++) {
        await updateStoreGameInSupabase(reordered[i].id, {
          is_featured: true,
          featured_order: i + 1,
        });
      }
      await loadStoreGames();
      onStoreGamesUpdated?.();
    } catch (err: unknown) {
      alert(`Lỗi sắp xếp Carousel: ${typeof err === 'string' ? err : (err as Error).message}`);
    } finally {
      setUpdatingCarousel(false);
    }
  };

  // ============================================================================
  // VOUCHER HANDLERS
  // ============================================================================
  const handleGenerateRandomVoucher = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setVCode(`SINES-${suffix}`);
    setVoucherStatus(null);
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoucherStatus(null);
    const cleanCode = vCode.trim().toUpperCase();
    if (!cleanCode) {
      setVoucherStatus({ type: 'error', text: 'Vui lòng nhập hoặc tạo mã giảm giá.' });
      return;
    }
    if (vValue <= 0 || (vType === 'percent' && vValue > 100)) {
      setVoucherStatus({
        type: 'error',
        text: vType === 'percent' ? 'Phần trăm giảm phải từ 1% đến 100%.' : 'Số Coin giảm phải lớn hơn 0.',
      });
      return;
    }
    if (vMaxUses < 1) {
      setVoucherStatus({ type: 'error', text: 'Số lượt dùng tối đa phải lớn hơn 0.' });
      return;
    }

    setSubmittingVoucher(true);
    try {
      await createVoucherInSupabase({
        code: cleanCode,
        discount_type: vType,
        discount_value: vValue,
        max_uses: vMaxUses,
        max_uses_per_user: vMaxUsesPerUser,
        is_active: vActive,
      });
      setVoucherStatus({ type: 'success', text: `Đã tạo mã giảm giá "${cleanCode}"!` });
      setVCode('');
      await loadVouchers();
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setVoucherStatus({ type: 'error', text: msg || 'Không thể tạo mã giảm giá.' });
    } finally {
      setSubmittingVoucher(false);
    }
  };

  const handleToggleVoucherActive = async (voucher: Voucher) => {
    try {
      await updateVoucherInSupabase(voucher.id, { is_active: !voucher.is_active });
      setVouchers((prev) =>
        prev.map((v) => (v.id === voucher.id ? { ...v, is_active: !v.is_active } : v))
      );
    } catch (err: unknown) {
      alert(`Lỗi cập nhật voucher: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const handleDeleteVoucher = async (voucher: Voucher) => {
    const ok = window.confirm(`Bạn có chắc muốn xóa mã giảm giá "${voucher.code}"?`);
    if (!ok) return;
    try {
      await deleteVoucherFromSupabase(voucher.id);
      setVouchers((prev) => prev.filter((v) => v.id !== voucher.id));
    } catch (err: unknown) {
      alert(`Lỗi xóa voucher: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const handleCopyVoucherCode = async (voucher: Voucher) => {
    try {
      await navigator.clipboard.writeText(voucher.code);
      setCopiedVoucherId(voucher.id);
      window.setTimeout(() => {
        setCopiedVoucherId((prev) => (prev === voucher.id ? null : prev));
      }, 1800);
    } catch {
      /* ignore clipboard permission errors */
    }
  };

  const filteredVouchers = vouchers.filter((v) => {
    const q = voucherSearch.trim().toLowerCase();
    return !q || v.code.toLowerCase().includes(q);
  });

  // ============================================================================
  // GIFTCODE HANDLERS
  // ============================================================================
  const formatAdminGiftcodeKey = (raw: string): string => {
    const clean = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 12);
    const parts: string[] = [];
    for (let i = 0; i < clean.length; i += 3) {
      parts.push(clean.slice(i, i + 3));
    }
    return parts.join('-');
  };

  const handleGenerateRandomGiftcode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let raw = '';
    for (let i = 0; i < 12; i++) {
      raw += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setGcCode(formatAdminGiftcodeKey(raw));
    setGcStatus(null);
  };

  const handleCreateGiftcode = async (e: React.FormEvent) => {
    e.preventDefault();
    setGcStatus(null);
    const cleanInput = gcCode.trim().toUpperCase();
    const cleanAlphaNum = cleanInput.replace(/[^A-Z0-9]/g, '');
    const isCustomPromo = /^[A-Z0-9_-]{4,32}$/.test(cleanInput);
    if (cleanAlphaNum.length !== 12 && !isCustomPromo) {
      setGcStatus({
        type: 'error',
        text: 'Giftcode phải có dạng XXX-XXX-XXX-XXX (12 ký tự) hoặc mã tùy chỉnh 4–32 ký tự (A-Z, 0-9, _, -).',
      });
      return;
    }
    if (gcType === 'coin' && gcCoinAmount <= 0) {
      setGcStatus({ type: 'error', text: 'Số Coin tặng phải lớn hơn 0.' });
      return;
    }
    if (gcType === 'game' && !gcGameId) {
      setGcStatus({ type: 'error', text: 'Vui lòng chọn game để tặng.' });
      return;
    }

    setSubmittingGc(true);
    try {
      const created = await createGiftcodeInSupabase({
        code: cleanInput,
        reward_type: gcType,
        coin_amount: gcType === 'coin' ? gcCoinAmount : undefined,
        game_id: gcType === 'game' ? gcGameId : undefined,
        max_uses: gcMaxUses,
        max_uses_per_user: gcMaxUsesPerUser,
      });
      setGcStatus({ type: 'success', text: `Đã tạo Giftcode "${created.code}"!` });
      setGcCode('');
      await loadGiftcodes();
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setGcStatus({ type: 'error', text: msg || 'Không thể tạo Giftcode.' });
    } finally {
      setSubmittingGc(false);
    }
  };

  const handleDeleteGiftcode = async (gc: Giftcode) => {
    const ok = window.confirm(`Bạn có chắc muốn xóa Giftcode "${gc.code}"?`);
    if (!ok) return;
    try {
      await deleteGiftcodeFromSupabase(gc.id);
      setGiftcodes((prev) => prev.filter((item) => item.id !== gc.id));
    } catch (err: unknown) {
      alert(`Lỗi xóa Giftcode: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const handleCopyGiftcode = async (gc: Giftcode) => {
    try {
      await navigator.clipboard.writeText(gc.code);
      setCopiedGcId(gc.id);
      window.setTimeout(() => {
        setCopiedGcId((prev) => (prev === gc.id ? null : prev));
      }, 1800);
    } catch {
      /* ignore clipboard error */
    }
  };

  const filteredGiftcodes = giftcodes.filter((gc) => {
    const q = giftcodeSearch.trim().toLowerCase();
    return (
      !q ||
      gc.code.toLowerCase().includes(q) ||
      (gc.game_name || '').toLowerCase().includes(q)
    );
  });

  // ============================================================================
  // BADGE HANDLERS
  // ============================================================================
  const resetBadgeForm = () => {
    setEditingBadgeId(null);
    setBName('');
    setBSvgIcon('');
    setBGroup('');
    setBGroupCreating(false);
    setBReqType('owned_games');
    setBReqValue(1);
    setBadgeStatus(null);
  };

  const handleEditBadge = (badge: Badge) => {
    setEditingBadgeId(badge.id);
    setBName(badge.name);
    setBSvgIcon(badge.svg_icon);
    setBGroup(badge.badge_group || '');
    setBGroupCreating(false);
    setBReqType(badge.requirement_type);
    setBReqValue(badge.requirement_value);
    setBadgeStatus(null);
    adminMainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBadgeFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingBadgeImage(true);
    setBadgeStatus(null);
    try {
      const bitmap = await createImageBitmap(file);
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = bitmap.width;
      srcCanvas.height = bitmap.height;
      const srcCtx = srcCanvas.getContext('2d');
      if (!srcCtx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
      srcCtx.drawImage(bitmap, 0, 0);

      const { data, width, height } = srcCtx.getImageData(0, 0, bitmap.width, bitmap.height);
      let minX = width;
      let minY = height;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < height; y++) {
        const rowOffset = y * width * 4;
        for (let x = 0; x < width; x++) {
          const alpha = data[rowOffset + x * 4 + 3];
          if (alpha > 12) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      const cropX = maxX >= minX ? minX : 0;
      const cropY = maxY >= minY ? minY : 0;
      const cropW = maxX >= minX ? maxX - minX + 1 : width;
      const cropH = maxY >= minY ? maxY - minY + 1 : height;

      const OUT_SIZE = 160;
      const PAD = 4;
      const avail = OUT_SIZE - PAD * 2;
      const scale = Math.min(avail / cropW, avail / cropH);
      const drawW = Math.round(cropW * scale);
      const drawH = Math.round(cropH * scale);
      const drawX = Math.round((OUT_SIZE - drawW) / 2);
      const drawY = Math.round((OUT_SIZE - drawH) / 2);

      const outCanvas = document.createElement('canvas');
      outCanvas.width = OUT_SIZE;
      outCanvas.height = OUT_SIZE;
      const outCtx = outCanvas.getContext('2d');
      if (!outCtx) throw new Error('Không tạo được canvas đầu ra.');
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = 'high';
      outCtx.drawImage(srcCanvas, cropX, cropY, cropW, cropH, drawX, drawY, drawW, drawH);

      let dataUrl = outCanvas.toDataURL('image/webp', 0.92);
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = outCanvas.toDataURL('image/png');
      }
      setBSvgIcon(dataUrl);
      setBadgeStatus({
        type: 'success',
        text: `Đã tự cắt viền trong suốt (${cropW}x${cropH} → ${OUT_SIZE}x${OUT_SIZE}).`,
      });
    } catch (err) {
      setBadgeStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể xử lý ảnh badge.',
      });
    } finally {
      setUploadingBadgeImage(false);
    }
  };

  const handleSubmitBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    setBadgeStatus(null);

    const iconVal = bSvgIcon.trim();
    const isUrl =
      iconVal.toLowerCase().startsWith('http://') ||
      iconVal.toLowerCase().startsWith('https://') ||
      iconVal.toLowerCase().startsWith('data:image/');
    const isSvg = iconVal.toLowerCase().includes('<svg');

    if (!bName.trim()) {
      setBadgeStatus({ type: 'error', text: 'Vui lòng nhập tên badge.' });
      return;
    }
    if (!iconVal || (!isSvg && !isUrl)) {
      setBadgeStatus({ type: 'error', text: 'Vui lòng dán mã SVG hoặc link ảnh (https://...) hợp lệ.' });
      return;
    }

    setSubmittingBadge(true);
    try {
      if (editingBadgeId) {
        await updateBadgeInSupabase(editingBadgeId, {
          name: bName,
          svg_icon: iconVal,
          badge_group: bGroup.trim() || null,
          requirement_type: bReqType,
          requirement_value: bReqType === 'admin_granted' ? 0 : bReqValue,
        });
        setBadgeStatus({ type: 'success', text: `Đã cập nhật badge "${bName.trim()}"!` });
      } else {
        const nextOrder = badges.reduce((max, item) => Math.max(max, item.sort_order ?? 0), 0) + 1;
        await createBadgeInSupabase({
          name: bName,
          svg_icon: iconVal,
          badge_group: bGroup.trim() || null,
          requirement_type: bReqType,
          requirement_value: bReqType === 'admin_granted' ? 0 : bReqValue,
          sort_order: nextOrder,
        });
        resetBadgeForm();
        setBadgeStatus({ type: 'success', text: `Đã tạo badge "${bName.trim()}"!` });
      }
      await loadBadges();
      onBadgesUpdated?.();
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setBadgeStatus({ type: 'error', text: msg || 'Không thể lưu badge.' });
    } finally {
      setSubmittingBadge(false);
    }
  };

  const handleDeleteBadge = async (badge: Badge) => {
    const ok = window.confirm(`Bạn có chắc muốn xóa badge "${badge.name}"?`);
    if (!ok) return;
    try {
      await deleteBadgeFromSupabase(badge.id);
      if (editingBadgeId === badge.id) resetBadgeForm();
      await loadBadges();
      onBadgesUpdated?.();
    } catch (err: unknown) {
      alert(`Lỗi xóa badge: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const handleMoveBadge = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= badges.length) return;

    const prevBadges = badges;
    const reordered = [...badges];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    const updated = reordered.map((item, i) => ({ ...item, sort_order: i + 1 }));

    setBadges(updated);
    try {
      await Promise.all([
        updateBadgeInSupabase(updated[index].id, { sort_order: updated[index].sort_order }),
        updateBadgeInSupabase(updated[targetIdx].id, { sort_order: updated[targetIdx].sort_order }),
      ]);
      onBadgesUpdated?.();
    } catch (err: unknown) {
      setBadges(prevBadges);
      alert(`Lỗi sắp xếp badge: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const adminGrantedBadges = badges.filter((b) => b.requirement_type === 'admin_granted');

  const handleGrantOrRevokeBadge = async (mode: 'grant' | 'revoke') => {
    const targetBadgeId = grantBadgeId || adminGrantedBadges[0]?.id || '';
    if (!targetBadgeId || !grantIdentifier.trim() || grantingBadge) return;
    setGrantStatus(null);
    setGrantingBadge(true);
    try {
      if (mode === 'grant') {
        const res = await adminGrantBadgeInSupabase(grantIdentifier, targetBadgeId);
        setGrantStatus({
          type: 'success',
          text: `Đã cấp badge "${res.badgeName}" cho @${res.username}!`,
        });
      } else {
        const res = await adminRevokeBadgeInSupabase(grantIdentifier, targetBadgeId);
        setGrantStatus({
          type: 'success',
          text: `Đã thu hồi badge khỏi @${res.username}!`,
        });
      }
      onBadgesUpdated?.();
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setGrantStatus({ type: 'error', text: msg || 'Thao tác thất bại.' });
    } finally {
      setGrantingBadge(false);
    }
  };

  // ============================================================================
  // MARKET COSMETICS HANDLERS
  // ============================================================================
  const getDefaultMarketPrice = (type: MarketItemType): number =>
    type === 'avatar' ? 75 : 50;

  const resetMarketForm = (preserveType?: MarketItemType) => {
    const nextType = preserveType ?? mType;
    setEditingMarketId(null);
    setMType(nextType);
    setMName('');
    setMImageUrl('');
    setMFrameScale(1);
    setMPriceGems(getDefaultMarketPrice(nextType));
    setMIsActive(true);
    setMarketStatus(null);
  };

  const handleEditMarketItem = (item: MarketItem) => {
    setEditingMarketId(item.id);
    setMType(item.item_type);
    setMName(item.name);
    setMImageUrl(stripFrameScale(item.image_url));
    setMFrameScale(getFrameScale(item.image_url));
    setMPriceGems(item.price_gems);
    setMIsActive(item.is_active);
    setMarketStatus(null);
    adminMainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitMarketItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setMarketStatus(null);
    if (!mName.trim() || !mImageUrl.trim()) {
      setMarketStatus({ type: 'error', text: 'Vui lòng nhập tên và link ảnh/GIF vật phẩm.' });
      return;
    }

    const finalImageUrl =
      mType === 'frame' ? withFrameScale(mImageUrl.trim(), mFrameScale) : mImageUrl.trim();

    setSubmittingMarket(true);
    try {
      if (editingMarketId) {
        await updateMarketItemInSupabase(editingMarketId, {
          item_type: mType,
          name: mName,
          image_url: finalImageUrl,
          price_gems: mPriceGems,
          is_active: mIsActive,
        });
        setMarketStatus({ type: 'success', text: `Đã cập nhật "${mName.trim()}"!` });
      } else {
        await createMarketItemInSupabase({
          item_type: mType,
          name: mName,
          image_url: finalImageUrl,
          price_gems: mPriceGems,
          is_active: mIsActive,
        });
        const createdName = mName.trim();
        resetMarketForm(mType);
        setMarketStatus({ type: 'success', text: `Đã thêm "${createdName}" lên Chợ!` });
      }
      await loadMarketItems();
      onMarketItemsUpdated?.();
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setMarketStatus({ type: 'error', text: msg || 'Không thể lưu vật phẩm.' });
    } finally {
      setSubmittingMarket(false);
    }
  };

  const handleToggleMarketItemActive = async (item: MarketItem) => {
    try {
      await updateMarketItemInSupabase(item.id, { is_active: !item.is_active });
      setMarketItems((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, is_active: !m.is_active } : m))
      );
      onMarketItemsUpdated?.();
    } catch (err: unknown) {
      alert(`Lỗi cập nhật vật phẩm: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const handleDeleteMarketItem = async (item: MarketItem) => {
    const ok = window.confirm(`Bạn có chắc muốn xóa vật phẩm "${item.name}"?`);
    if (!ok) return;
    try {
      await deleteMarketItemFromSupabase(item.id);
      if (editingMarketId === item.id) resetMarketForm();
      await loadMarketItems();
      onMarketItemsUpdated?.();
    } catch (err: unknown) {
      alert(`Lỗi xóa vật phẩm: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const filteredMarketItems = marketItems.filter((item) => {
    if (marketFilterType !== 'all' && item.item_type !== marketFilterType) return false;
    const q = marketSearch.trim().toLowerCase();
    return !q || item.name.toLowerCase().includes(q);
  });

  // ============================================================================
  // FIXES HANDLERS
  // ============================================================================
  const parsePinnedManifestsText = (raw: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const part of raw.split(/[\r\n,;]+/)) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const sep = trimmed.includes(':') ? ':' : trimmed.includes('=') ? '=' : null;
      if (!sep) continue;
      const [d, m] = trimmed.split(sep).map((s) => s.trim());
      if (/^\d+$/.test(d) && /^\d+$/.test(m)) {
        out[d] = m;
      }
    }
    return out;
  };

  const formatPinnedManifests = (map?: Record<string, string> | null): string => {
    if (!map || typeof map !== 'object') return '';
    return Object.entries(map)
      .filter(([k, v]) => /^\d+$/.test(k) && /^\d+$/.test(String(v)))
      .map(([k, v]) => `${k}:${v}`)
      .join('\n');
  };

  const resetForm = () => {
    setEditingFixId(null);
    setAppId('');
    setFixGameSearch('');
    setFixGamePickerOpen(false);
    setDownloadUrl('');
    setExeName('');
    setFolderName('');
    setExpectedBuildId('');
    setPinnedManifestsText('');
    setFixLaunchOptions('');
    setIsActive(true);
    setStatusMessage(null);
  };

  const handleEditFix = (fix: GameFix) => {
    const matched = storeGames.find((g) => g.app_id === fix.app_id);
    setEditingFixId(fix.id);
    setAppId(fix.app_id);
    setFixGameSearch(matched ? `${matched.name} (${fix.app_id})` : fix.game_name || fix.app_id);
    setFixGamePickerOpen(false);
    setDownloadUrl(fix.download_url);
    setExeName(fix.exe_name || '');
    setFolderName(fix.folder_name || '');
    setExpectedBuildId(fix.expected_build_id || '');
    setPinnedManifestsText(formatPinnedManifests(fix.pinned_manifests));
    setFixLaunchOptions(fix.launch_options || '');
    setIsActive(fix.is_active);
    setStatusMessage(null);
    adminMainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleActive = async (fix: GameFix) => {
    try {
      await updateGameFixInSupabase(fix.id, { is_active: !fix.is_active });
      setFixes((prev) =>
        prev.map((f) => (f.id === fix.id ? { ...f, is_active: !f.is_active } : f))
      );
      onFixesUpdated?.();
    } catch (err: unknown) {
      alert(`Lỗi cập nhật trạng thái: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const handleDeleteFix = async (fix: GameFix) => {
    const ok = window.confirm(`Bạn có chắc chắn muốn xóa bản fix cho App ID ${fix.app_id} không?`);
    if (!ok) return;

    try {
      await deleteGameFixFromSupabase(fix.id);
      setFixes((prev) => prev.filter((f) => f.id !== fix.id));
      if (editingFixId === fix.id) {
        resetForm();
      }
      onFixesUpdated?.();
    } catch (err: unknown) {
      alert(`Lỗi khi xóa: ${typeof err === 'string' ? err : (err as Error).message}`);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    const cleanAppId = appId.trim();
    const cleanDownload = downloadUrl.trim();
    const matchedGameName = storeGames.find((g) => g.app_id === cleanAppId)?.name || `App ${cleanAppId}`;
    const autoBanner = getSteamHeaderUrl(cleanAppId);

    if (!cleanAppId) {
      setStatusMessage({ type: 'error', text: 'Vui lòng nhập Steam App ID.' });
      return;
    }
    if (!cleanDownload) {
      setStatusMessage({ type: 'error', text: 'Vui lòng nhập link tải (Download URL).' });
      return;
    }
    if (!/^https:\/\//i.test(cleanDownload)) {
      setStatusMessage({ type: 'error', text: 'Link tải phải bắt đầu bằng https:// (nên dùng GitHub raw, file .zip).' });
      return;
    }
    if (!exeName.trim() || !folderName.trim()) {
      setStatusMessage({ type: 'error', text: 'Vui lòng nhập tên file exe và tên folder game.' });
      return;
    }

    setSubmitting(true);
    try {
      const pinnedManifests = parsePinnedManifestsText(pinnedManifestsText);
      const cleanBuildId = expectedBuildId.trim() || null;
      const cleanLaunchOptions = fixLaunchOptions.trim() || null;

      if (editingFixId) {
        await updateGameFixInSupabase(editingFixId, {
          exe_name: exeName,
          folder_name: folderName,
          expected_build_id: cleanBuildId,
          pinned_manifests: pinnedManifests,
          launch_options: cleanLaunchOptions,
          app_id: cleanAppId,
          game_name: matchedGameName,
          banner_url: autoBanner,
          fix_title: 'Game Fix',
          version: '',
          file_size: '',
          download_url: cleanDownload,
          description: '',
          tags: [],
          is_active: isActive,
        });

        setStatusMessage({ type: 'success', text: 'Cập nhật bản Fix thành công!' });
      } else {
        await createGameFixInSupabase({
          exe_name: exeName,
          folder_name: folderName,
          expected_build_id: cleanBuildId,
          pinned_manifests: pinnedManifests,
          launch_options: cleanLaunchOptions,
          app_id: cleanAppId,
          game_name: matchedGameName,
          banner_url: autoBanner,
          fix_title: 'Game Fix',
          version: '',
          file_size: '',
          download_url: cleanDownload,
          description: '',
          tags: [],
          author: 'Admin',
          is_active: isActive,
        });

        setStatusMessage({ type: 'success', text: 'Tạo bản Fix mới thành công!' });
        resetForm();
      }

      await loadFixes();
      onFixesUpdated?.();
    } catch (err: unknown) {
      const msg = typeof err === 'string' ? err : (err as Error).message;
      setStatusMessage({ type: 'error', text: `Lỗi lưu bản fix: ${msg}` });
    } finally {
      setSubmitting(false);
    }
  };

  const ADMIN_LIST_PAGE_SIZE = 50;

  const filteredGames = useMemo(() => {
    const q = gameListSearch.trim().toLowerCase();
    if (!q) return storeGames;
    return storeGames.filter(
      (g) => g.name.toLowerCase().includes(q) || g.app_id.includes(q)
    );
  }, [storeGames, gameListSearch]);

  const gamesTotalPages = Math.max(1, Math.ceil(filteredGames.length / ADMIN_LIST_PAGE_SIZE));
  const safeGamesPage = Math.min(gamesPage, gamesTotalPages);
  const paginatedGames = useMemo(
    () =>
      filteredGames.slice(
        (safeGamesPage - 1) * ADMIN_LIST_PAGE_SIZE,
        safeGamesPage * ADMIN_LIST_PAGE_SIZE
      ),
    [filteredGames, safeGamesPage]
  );

  const carouselTotalPages = Math.max(
    1,
    Math.ceil(carouselCandidateGames.length / ADMIN_LIST_PAGE_SIZE)
  );
  const safeCarouselPage = Math.min(carouselPage, carouselTotalPages);
  const paginatedCarouselCandidates = useMemo(
    () =>
      carouselCandidateGames.slice(
        (safeCarouselPage - 1) * ADMIN_LIST_PAGE_SIZE,
        safeCarouselPage * ADMIN_LIST_PAGE_SIZE
      ),
    [carouselCandidateGames, safeCarouselPage]
  );

  const filteredFixes = fixes.filter((f) => {
    const q = listSearch.toLowerCase();
    return (
      f.app_id.includes(q) ||
      (f.folder_name || '').toLowerCase().includes(q) ||
      (f.exe_name || '').toLowerCase().includes(q) ||
      f.game_name.toLowerCase().includes(q)
    );
  });

  if (!isAdmin) {
    return (
      <div className="tab-container">
        <div className="admin-auth-card-wrapper">
          <div className="admin-login-box">
            <div className="admin-login-icon">
              <Lock size={24} />
            </div>
            <h3 className="admin-login-title">Không có quyền truy cập</h3>
            <p className="admin-login-desc">
              Chỉ tài khoản có vai trò <strong>admin</strong> mới được phép truy cập Admin Panel.
            </p>
            <div className="admin-login-actions" style={{ justifyContent: 'center', marginTop: '12px' }}>
              <button
                type="button"
                className="btn-steam-primary"
                onClick={() => onNavigate('games')}
              >
                Quay lại Cửa Hàng
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="admin-shell"
      onTouchStart={handleShellTouchStart}
      onTouchEnd={handleShellTouchEnd}
    >
      {/* Mobile Topbar */}
      <div className="admin-mobile-topbar">
        <button
          type="button"
          className="admin-mobile-menu-btn"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Mở menu quản trị"
        >
          <Menu size={18} />
          <span>Menu</span>
        </button>
        <img src="/sines-logo.png" alt="Sines Admin" className="admin-mobile-logo" />
      </div>

      {mobileNavOpen && (
        <div
          className="admin-drawer-backdrop"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Admin Sidebar (Drawer on Mobile) */}
      <aside className={`admin-sidebar ${mobileNavOpen ? 'open' : ''}`}>
        <div className="admin-sidebar-header-row">
          <div className="admin-sidebar-title">ADMIN PANEL</div>
          <button
            type="button"
            className="admin-sidebar-close-btn"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Đóng menu"
          >
            <X size={16} />
          </button>
        </div>
        <nav className="admin-sidebar-nav" onClick={() => setMobileNavOpen(false)}>
          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'games' ? 'active' : ''}`}
            onClick={() => setAdminSection('games')}
          >
            <Gamepad2 size={16} />
            <span>Game</span>
            <span className="admin-sidebar-count">{storeGames.length}</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'carousel' ? 'active' : ''}`}
            onClick={() => setAdminSection('carousel')}
          >
            <Images size={16} />
            <span>Carousel</span>
            <span className="admin-sidebar-count">{featuredGames.length}/12</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'sales' ? 'active' : ''}`}
            onClick={() => setAdminSection('sales')}
          >
            <Tag size={16} />
            <span>Giảm giá Game</span>
            <span className="admin-sidebar-count">
              {storeGames.filter((g) => getEffectiveGamePrice(g).isOnSale).length}
            </span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'themes' ? 'active' : ''}`}
            onClick={() => setAdminSection('themes')}
          >
            <Palette size={16} />
            <span>Theme Sự Kiện</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'vouchers' ? 'active' : ''}`}
            onClick={() => setAdminSection('vouchers')}
          >
            <Ticket size={16} />
            <span>Mã Giảm Giá</span>
            <span className="admin-sidebar-count">{vouchers.length}</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'giftcodes' ? 'active' : ''}`}
            onClick={() => setAdminSection('giftcodes')}
          >
            <Gift size={16} />
            <span>Giftcode</span>
            <span className="admin-sidebar-count">{giftcodes.length}</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'badges' ? 'active' : ''}`}
            onClick={() => setAdminSection('badges')}
          >
            <Award size={16} />
            <span>Badge</span>
            <span className="admin-sidebar-count">{badges.length}</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'cosmetics' ? 'active' : ''}`}
            onClick={() => setAdminSection('cosmetics')}
          >
            <ShoppingBag size={16} />
            <span>Vật phẩm Chợ</span>
            <span className="admin-sidebar-count">{marketItems.length}</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'fixes' ? 'active' : ''}`}
            onClick={() => setAdminSection('fixes')}
          >
            <Wrench size={16} />
            <span>Fixes</span>
            <span className="admin-sidebar-count">{fixes.length}</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'vietnamese' ? 'active' : ''}`}
            onClick={() => setAdminSection('vietnamese')}
          >
            <Languages size={16} />
            <span>Việt hóa</span>
            <span className="admin-sidebar-count">
              {storeGames.filter((g) => Boolean(g.vietnamese_patch_url)).length}
            </span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'gamepass' ? 'active' : ''}`}
            onClick={() => setAdminSection('gamepass')}
          >
            <Crown size={15} />
            <span>Sines Pass</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'users' ? 'active' : ''}`}
            onClick={() => setAdminSection('users')}
          >
            <Users size={16} />
            <span>Người dùng</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'hash' ? 'active' : ''}`}
            onClick={() => setAdminSection('hash')}
          >
            <ShieldCheck size={16} />
            <span>Hash</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'stats' ? 'active' : ''}`}
            onClick={() => setAdminSection('stats')}
          >
            <BarChart3 size={16} />
            <span>Thống kê</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'classification' ? 'active' : ''}`}
            onClick={() => setAdminSection('classification')}
          >
            <SlidersHorizontal size={16} />
            <span>Phân loại game</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'notifications' ? 'active' : ''}`}
            onClick={() => setAdminSection('notifications')}
          >
            <Bell size={16} />
            <span>Thông báo</span>
          </button>

          <button
            type="button"
            className={`admin-sidebar-item ${adminSection === 'maintenance' ? 'active' : ''}`}
            onClick={() => setAdminSection('maintenance')}
          >
            <Lock size={16} />
            <span>Bảo trì & Khóa app</span>
          </button>
        </nav>

        {username && (
          <div className="admin-sidebar-account">
            <div className="admin-sidebar-user">@{username}</div>
            {onLogout && (
              <button
                type="button"
                className="admin-sidebar-logout-btn"
                onClick={() => {
                  setMobileNavOpen(false);
                  onLogout();
                }}
              >
                <LogOut size={14} />
                <span>Đăng xuất</span>
              </button>
            )}
          </div>
        )}
      </aside>

      {/* Main Admin Content */}
      <div className="admin-main" ref={adminMainRef}>
        {adminSection === 'games' ? (
          <div className="tab-container">
            <header className="admin-page-header">
              <div className="header-title-row">
                <Gamepad2 className="header-icon" size={22} />
                <div>
                  <h2>QUẢN LÝ GAME CỬA HÀNG</h2>
                </div>
              </div>
            </header>

            <div className="admin-split-layout">
              <div className="admin-form-pane">
                <form onSubmit={handleSubmitGameForm} className="admin-editor-card">
                  {/* Banner Preview */}
                  <div className="admin-hero-banner-section">
                    <div className="admin-game-banner-hero">
                      {gHeaderImage || gAppId ? (
                        <img
                          src={gHeaderImage || getSteamHeaderUrl(gAppId)}
                          alt={gName || 'Preview'}
                          className="admin-hero-img"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src =
                              'https://via.placeholder.com/600x200/121215/FAFAFA?text=Steam+Header';
                          }}
                        />
                      ) : (
                        <div className="admin-hero-placeholder">
                          <Gamepad2 size={32} />
                          <span>Nhập 1 hoặc nhiều Steam App ID / link Steam</span>
                        </div>
                      )}

                      <div className="admin-hero-overlay">
                        <div className="admin-hero-info">
                          <div className="admin-hero-badges">
                            {gAppId && <span className="hero-appid-tag">STEAM APP ID: {gAppId}</span>}
                            {gIsFree ? (
                              <span className="hero-version-tag">MIỄN PHÍ</span>
                            ) : gSteamPriceVnd > 0 ? (
                              <span className="hero-version-tag">
                                Steam: {gSteamPriceVnd.toLocaleString('vi-VN')}₫ → {gPriceCoins} Coin ({(gPriceCoins * 1000).toLocaleString('vi-VN')}₫)
                              </span>
                            ) : null}
                          </div>
                          <h3 className="admin-hero-title">
                            {gName || 'Tên game sẽ hiển thị tại đây...'}
                          </h3>
                        </div>
                      </div>
                    </div>

                    {/* Steam App ID / Link Lookup Bar */}
                    <div className="admin-lookup-bar">
                      <div className="lookup-input-group">
                        <span className="lookup-label">App ID / Link:</span>
                        <textarea
                          rows={2}
                          className="lookup-input lookup-textarea"
                          placeholder="Nhập 1 hoặc nhiều App ID / link Steam (mỗi dòng hoặc cách nhau bằng dấu phẩy)..."
                          value={gAppId}
                          onChange={(e) => handleGameAppIdChange(e.target.value)}
                          onBlur={() => {
                            const ids = extractMultipleSteamAppIds(gAppId);
                            if (ids.length === 1) handleGameSteamLookup(ids[0]);
                          }}
                          required
                        />
                        {isSearchingGameSteam && (
                          <Loader2 size={16} className="spin-icon" style={{ flexShrink: 0, color: '#8E8E93' }} />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Form Body */}
                  <div className="admin-form-body">
                    <div className="admin-form-row">
                      <div className="admin-form-field" style={{ flex: 1 }}>
                        <label className="field-label">
                          Tên Game <span className="req">*</span>
                        </label>
                        <input
                          type="text"
                          className="steam-text-input"
                          placeholder="Tên game..."
                          value={gName}
                          onChange={(e) => setGName(e.target.value)}
                          required
                        />
                      </div>

                      <div className="admin-form-field" style={{ flex: 1 }}>
                        <label className="field-label">Link ảnh Header Steam</label>
                        <input
                          type="url"
                          className="steam-text-input"
                          placeholder="https://..."
                          value={gHeaderImage}
                          onChange={(e) => setGHeaderImage(e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Pricing Section */}
                    <div className="admin-price-grid">
                      <div className="admin-form-field">
                        <label className="field-label">Giá gốc Steam</label>
                        <input
                          type="text"
                          readOnly
                          disabled
                          className="steam-text-input admin-readonly-input"
                          value={
                            gIsFree
                              ? 'Miễn phí'
                              : `${gSteamPriceVnd.toLocaleString('vi-VN')}₫`
                          }
                        />
                      </div>

                      <div className="admin-form-field">
                        <label className="field-label">
                          Giá Cửa Hàng (Coin) <span className="req">*</span>
                        </label>
                        <div className="admin-coin-input-wrap">
                          <Coins size={15} className="admin-coin-icon" />
                          <input
                            type="number"
                            min={0}
                            step={1}
                            className="steam-text-input admin-coin-input"
                            value={gPriceCoins}
                            onChange={(e) => setGPriceCoins(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                          />
                          <span className="admin-coin-vnd">
                            = {(gPriceCoins * 1000).toLocaleString('vi-VN')}₫
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="admin-form-field">
                      <label className="field-label">Mô tả ngắn</label>
                      <textarea
                        className="steam-textarea"
                        rows={3}
                        placeholder="Mô tả game từ Steam..."
                        value={gShortDesc}
                        onChange={(e) => setGShortDesc(e.target.value)}
                      />
                    </div>

                    <div className="admin-form-field">
                      <label className="field-label">Link gói Việt hóa (.rar / .zip)</label>
                      <input
                        type="url"
                        className="steam-text-input"
                        placeholder="https://.../viet-hoa.rar"
                        value={gVietnamesePatchUrl}
                        onChange={(e) => setGVietnamesePatchUrl(e.target.value)}
                      />
                    </div>

                    {gameStatusMessage && (
                      <div className={`admin-status-bar ${gameStatusMessage.type}`}>
                        {gameStatusMessage.type === 'success' ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <AlertCircle size={16} />
                        )}
                        <span>{gameStatusMessage.text}</span>
                      </div>
                    )}

                    <div className="admin-form-footer">
                      <label className="admin-check-toggle">
                        <input
                          type="checkbox"
                          checked={gIsActive}
                          onChange={(e) => setGIsActive(e.target.checked)}
                        />
                        <span>Hiển thị trên Cửa Hàng</span>
                      </label>

                      <div className="admin-footer-buttons">
                        {editingGameId && (
                          <button
                            type="button"
                            className="btn-steam-secondary"
                            onClick={resetGameForm}
                          >
                            Hủy chỉnh sửa
                          </button>
                        )}
                        <button
                          type="submit"
                          className="btn-steam-primary"
                          disabled={submittingGame}
                        >
                          {submittingGame ? (
                            <>
                              <Loader2 size={15} className="spin-icon" />
                              <span>Đang lưu...</span>
                            </>
                          ) : (
                            <>
                              <Check size={16} />
                              <span>{editingGameId ? 'Cập nhật Game' : 'Đưa lên Cửa Hàng'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              </div>

              <div className="admin-list-pane">
                <div className="admin-list-view admin-panel-card">
                  <div className="admin-unified-list-title">
                    <h3>Danh sách Game trên Cửa Hàng ({storeGames.length})</h3>
                  </div>
                  <div className="admin-list-filter-bar">
                    <div className="admin-search-field-wrap">
                      <Search size={15} className="search-icon" />
                      <input
                        type="text"
                        placeholder="Tìm theo tên game hoặc App ID..."
                        value={gameListSearch}
                        onChange={(e) => {
                          setGameListSearch(e.target.value);
                          setGamesPage(1);
                        }}
                        className="steam-text-input"
                      />
                    </div>
                    <div className="admin-list-right-meta">
                      <button
                        type="button"
                        className="btn-steam-secondary"
                        onClick={loadStoreGames}
                        disabled={loadingGames}
                      >
                        <RefreshCw size={14} className={loadingGames ? 'spin-icon' : ''} />
                        <span>Làm mới</span>
                      </button>
                      <span className="admin-list-total-count">
                        Tổng số: <strong>{filteredGames.length}</strong> game
                      </span>
                    </div>
                  </div>

                  {loadingGames ? (
                    <div className="admin-list-loading-state">
                      <Loader2 size={28} className="spin-icon" />
                      <p>Đang tải danh sách game từ Supabase...</p>
                    </div>
                  ) : filteredGames.length === 0 ? (
                    <div className="admin-list-empty-box">
                      <Gamepad2 size={32} />
                      <h4>Chưa có game nào trên Cửa Hàng</h4>
                      <p>Nhập Steam App ID ở biểu mẫu phía trên để thêm game mới.</p>
                    </div>
                  ) : (
                    <>
                      <div className="admin-game-list admin-scroll-box">
                        {paginatedGames.map((g) => (
                          <div
                            key={g.id}
                            className={`admin-game-row ${!g.is_active ? 'is-hidden' : ''}`}
                          >
                            <img
                              src={g.header_image || getSteamHeaderUrl(g.app_id)}
                              alt={g.name}
                              loading="lazy"
                              className="admin-game-row-thumb"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src =
                                  'https://via.placeholder.com/140x65/121215/FAFAFA?text=Game';
                              }}
                            />

                          <div className="admin-game-row-info">
                            <div className="admin-game-row-title">{g.name}</div>
                            <div className="admin-game-row-meta">
                              <span>App ID: {g.app_id}</span>
                              {g.release_date && <span>• {g.release_date}</span>}
                              {g.genres && g.genres.length > 0 && (
                                <span>• {g.genres.slice(0, 2).join(', ')}</span>
                              )}
                            </div>
                          </div>

                          <div className="admin-game-row-price">
                            {g.is_free || g.price_coins === 0 ? (
                              <span className="admin-game-price-free">Miễn phí</span>
                            ) : (
                              <>
                                <div className="admin-game-price-coin">
                                  <Coins size={14} />
                                  <span>{g.price_coins.toLocaleString('vi-VN')} Coin</span>
                                </div>
                                <div className="admin-game-price-vnd">
                                  {(g.price_coins * 1000).toLocaleString('vi-VN')}₫
                                  {g.steam_price_vnd > 0 && (
                                    <span className="admin-game-price-steam">
                                      {g.steam_price_vnd.toLocaleString('vi-VN')}₫
                                    </span>
                                  )}
                                </div>
                              </>
                            )}
                          </div>

                          <div className="admin-game-row-actions">
                            <button
                              type="button"
                              className={`status-pill-btn ${g.is_active ? 'active' : 'hidden'}`}
                              onClick={() => handleToggleGameActive(g)}
                            >
                              {g.is_active ? 'Hiển thị' : 'Đang ẩn'}
                            </button>
                            <button
                              type="button"
                              className="btn-table-action"
                              title="Chỉnh sửa"
                              onClick={() => handleEditStoreGame(g)}
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn-table-action danger"
                              title="Xóa game"
                              onClick={() => handleDeleteStoreGame(g)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    {gamesTotalPages > 1 && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingTop: 12,
                          marginTop: 10,
                          borderTop: '1px solid rgba(255,255,255,0.08)',
                          fontSize: '0.8rem',
                          color: '#8E8E93',
                        }}
                      >
                        <span>
                          Trang {safeGamesPage} / {gamesTotalPages} ({filteredGames.length} game)
                        </span>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="btn-steam-secondary"
                            disabled={safeGamesPage <= 1}
                            onClick={() => setGamesPage((p) => Math.max(1, p - 1))}
                          >
                            Trước
                          </button>
                          <button
                            type="button"
                            className="btn-steam-secondary"
                            disabled={safeGamesPage >= gamesTotalPages}
                            onClick={() => setGamesPage((p) => Math.min(gamesTotalPages, p + 1))}
                          >
                            Sau
                          </button>
                        </div>
                      </div>
                    )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : adminSection === 'carousel' ? (
          <div className="tab-container">
            <header className="admin-page-header">
              <div className="header-title-row">
                <Images className="header-icon" size={22} />
                <div>
                  <h2>QUẢN LÝ CAROUSEL CỬA HÀNG</h2>
                </div>
              </div>
            </header>

            <div className="admin-split-layout">
              <div className="admin-form-pane">
                <div className="admin-list-view admin-panel-card">
                  <div className="admin-unified-list-title">
                    <h3>Game đang ghim trên Carousel ({featuredGames.length}/12)</h3>
                  </div>

                  {featuredGames.length === 0 ? (
                    <div className="admin-list-empty-box">
                      <Images size={30} />
                      <h4>Chưa ghim game nào</h4>
                      <p>Carousel đang tự động hiển thị 12 game mới nhất.</p>
                    </div>
                  ) : (
                    <div className="admin-game-list admin-scroll-box">
                      {featuredGames.map((g, idx) => (
                        <div key={g.id} className="admin-game-row">
                          <img
                            src={g.header_image || getSteamHeaderUrl(g.app_id)}
                            alt={g.name}
                            className="admin-game-row-thumb"
                          />
                          <div className="admin-game-row-info">
                            <div className="admin-game-row-title">{g.name}</div>
                            <div className="admin-game-row-meta">
                              <span>Vị trí #{idx + 1}</span>
                              <span>• App ID: {g.app_id}</span>
                            </div>
                          </div>
                          <div className="admin-game-row-actions">
                            <button
                              type="button"
                              className="btn-table-action"
                              disabled={updatingCarousel || idx === 0}
                              title="Lên"
                              onClick={() => handleMoveFeaturedGame(idx, -1)}
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn-table-action"
                              disabled={updatingCarousel || idx === featuredGames.length - 1}
                              title="Xuống"
                              onClick={() => handleMoveFeaturedGame(idx, 1)}
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn-table-action danger"
                              disabled={updatingCarousel}
                              title="Bỏ ghim"
                              onClick={() => handleToggleFeaturedGame(g)}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {featuredGames.length < 12 && (
                    <div className="admin-carousel-hint">
                      Còn {12 - featuredGames.length} vị trí tự động lấy game mới nhất từ Cửa Hàng.
                    </div>
                  )}
                </div>
              </div>

              <div className="admin-list-pane">
                <div className="admin-list-view admin-panel-card">
                  <div className="admin-unified-list-title">
                    <h3>Chọn game thêm vào Carousel</h3>
                  </div>

                  <div className="admin-list-filter-bar">
                    <div className="admin-search-field-wrap">
                      <Search size={15} className="search-icon" />
                      <input
                        type="text"
                        placeholder="Tìm theo tên game hoặc App ID..."
                        value={carouselSearch}
                        onChange={(e) => {
                          setCarouselSearch(e.target.value);
                          setCarouselPage(1);
                        }}
                        className="steam-text-input"
                      />
                    </div>
                  </div>

                  <div className="admin-game-list admin-scroll-box">
                    {paginatedCarouselCandidates.map((g) => (
                      <div key={g.id} className="admin-game-row">
                        <img
                          src={g.header_image || getSteamHeaderUrl(g.app_id)}
                          alt={g.name}
                          loading="lazy"
                          className="admin-game-row-thumb"
                        />
                        <div className="admin-game-row-info">
                          <div className="admin-game-row-title">{g.name}</div>
                          <div className="admin-game-row-meta">
                            <span>App ID: {g.app_id}</span>
                          </div>
                        </div>
                        <div className="admin-game-row-actions">
                          <button
                            type="button"
                            className={`status-pill-btn ${g.is_featured ? 'active' : 'inactive'}`}
                            disabled={updatingCarousel || (!g.is_featured && featuredGames.length >= 12)}
                            onClick={() => handleToggleFeaturedGame(g)}
                          >
                            {g.is_featured ? 'Đang ghim' : '+ Thêm'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  {carouselTotalPages > 1 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingTop: 12,
                        marginTop: 10,
                        borderTop: '1px solid rgba(255,255,255,0.08)',
                        fontSize: '0.8rem',
                        color: '#8E8E93',
                      }}
                    >
                      <span>
                        Trang {safeCarouselPage} / {carouselTotalPages} ({carouselCandidateGames.length} game)
                      </span>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="btn-steam-secondary"
                          disabled={safeCarouselPage <= 1}
                          onClick={() => setCarouselPage((p) => Math.max(1, p - 1))}
                        >
                          Trước
                        </button>
                        <button
                          type="button"
                          className="btn-steam-secondary"
                          disabled={safeCarouselPage >= carouselTotalPages}
                          onClick={() => setCarouselPage((p) => Math.min(carouselTotalPages, p + 1))}
                        >
                          Sau
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : adminSection === 'sales' ? (
          <div className="tab-container">
            <header className="admin-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
              <div className="header-title-row">
                <Tag className="header-icon" size={22} />
                <div>
                  <h2>GIẢM GIÁ & ENGINE SỰ KIỆN</h2>
                </div>
              </div>

              <div className="admin-voucher-type-row">
                <button
                  type="button"
                  className={`admin-type-btn ${salesSubTab === 'engine' ? 'active' : ''}`}
                  onClick={() => setSalesSubTab('engine')}
                >
                  Engine Event Sale
                </button>
                <button
                  type="button"
                  className={`admin-type-btn ${salesSubTab === 'manual' ? 'active' : ''}`}
                  onClick={() => setSalesSubTab('manual')}
                >
                  Giảm giá thủ công
                </button>
              </div>
            </header>

            {salesSubTab === 'engine' ? (
              (() => {
                const selectedEvent =
                  EVENT_THEMES.find((e) => e.id === engineEventId) || EVENT_THEMES[0];
                const rule = getEventSaleRule(selectedEvent);
                const classified = classifyCatalog(storeGames, commercialStats);
                const plan = generateEventSalePlan(selectedEvent, classified, engineTargetCount);
                const selectedPlanItems = plan.filter((p) => !engineExcludedIds[p.classified.game.id]);

                const tierCounts = {
                  S: classified.filter((c) => c.policyTier === 'S').length,
                  A: classified.filter((c) => c.policyTier === 'A').length,
                  B: classified.filter((c) => c.policyTier === 'B').length,
                  C: classified.filter((c) => c.policyTier === 'C').length,
                  none: classified.filter((c) => c.policyTier === 'none').length,
                };

                return (
                  <div className="admin-engine-wrap">
                    <div className="admin-autosale-bar">
                      <div className="admin-autosale-info">
                        <label className="admin-engine-checkbox-label">
                          <input
                            type="checkbox"
                            checked={themeSettings.auto_sale_enabled !== false}
                            onChange={async (e) => {
                              const nextEnabled = e.target.checked;
                              const nextSettings = {
                                ...themeSettings,
                                auto_sale_enabled: nextEnabled,
                              };
                              setThemeSettings(nextSettings);
                              try {
                                await updateLauncherThemeSettingsInSupabase(nextSettings);
                                setEngineStatus({
                                  type: 'success',
                                  text: nextEnabled
                                    ? 'Đã bật Auto Sale theo lịch sự kiện!'
                                    : 'Đã tắt Auto Sale tự động.',
                                });
                              } catch (err) {
                                setEngineStatus({
                                  type: 'error',
                                  text: err instanceof Error ? err.message : 'Lỗi cập nhật Auto Sale.',
                                });
                              }
                            }}
                          />
                          <span>
                            <strong>Auto Sale theo sự kiện</strong> (tự động áp dụng khi launcher mở vào ngày có event)
                          </span>
                        </label>
                        {themeSettings.last_auto_sale_applied_at && (
                          <span className="admin-autosale-sub">
                            Đồng bộ gần nhất: {themeSettings.last_auto_sale_event_key} ·{' '}
                            {new Date(themeSettings.last_auto_sale_applied_at).toLocaleString('vi-VN')}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        className="btn-steam-secondary"
                        disabled={syncingAutoSale}
                        onClick={async () => {
                          setEngineStatus(null);
                          setSyncingAutoSale(true);
                          try {
                            const res = await syncAutoEventSaleInSupabase(true);
                            const freshSettings = await fetchLauncherThemeSettingsFromSupabase();
                            setThemeSettings(freshSettings);
                            if (res.applied) {
                              await loadStoreGames();
                              onStoreGamesUpdated?.();
                              setEngineStatus({
                                type: 'success',
                                text: `Auto Sale đã áp dụng "${res.event_id}" cho ${res.updated_count} game!`,
                              });
                            } else {
                              setEngineStatus({
                                type: 'error',
                                text:
                                  res.reason === 'no_event_today'
                                    ? 'Hôm nay chưa có sự kiện tự động nào (bạn có thể chọn thủ công ở bên dưới).'
                                    : res.reason === 'mode_off'
                                    ? 'Theme sự kiện đang ở chế độ Tắt (Off).'
                                    : `Auto Sale chưa chạy (${res.reason || 'không rõ lý do'}).`,
                              });
                            }
                          } catch (err) {
                            setEngineStatus({
                              type: 'error',
                              text: err instanceof Error ? err.message : 'Lỗi chạy Auto Sale.',
                            });
                          } finally {
                            setSyncingAutoSale(false);
                          }
                        }}
                      >
                        {syncingAutoSale ? (
                          <Loader2 size={14} className="spin-icon" />
                        ) : (
                          <Sparkles size={14} />
                        )}
                        <span>{syncingAutoSale ? 'Đang chạy...' : 'Chạy Auto Sale ngay'}</span>
                      </button>
                    </div>

                    <div className="admin-editor-card admin-engine-config-card">
                      <div className="admin-engine-top-grid">
                        <div className="admin-form-field">
                          <label className="field-label">Chọn sự kiện áp dụng</label>
                          <select
                            className="steam-text-input"
                            value={selectedEvent.id}
                            onChange={(e) => {
                              const ev = EVENT_THEMES.find((x) => x.id === e.target.value);
                              if (!ev) return;
                              const r = getEventSaleRule(ev);
                              setEngineEventId(ev.id);
                              setEngineTargetCount(Math.round((r.minGames + r.maxGames) / 2));
                              setEngineHours(r.defaultHours);
                              setEngineExcludedIds({});
                              setEngineStatus(null);
                            }}
                          >
                            {EVENT_THEMES.map((ev) => (
                              <option key={ev.id} value={ev.id}>
                                [{ev.tier.toUpperCase()}] {ev.name} ({ev.dateLabel})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="admin-form-field">
                          <label className="field-label">
                            Số lượng game sale (gợi ý {rule.minGames}–{rule.maxGames})
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={500}
                            className="steam-text-input"
                            value={engineTargetCount}
                            onChange={(e) =>
                              setEngineTargetCount(Math.max(1, Number(e.target.value) || 1))
                            }
                          />
                        </div>

                        <div className="admin-form-field">
                          <label className="field-label">Thời lượng sale (giờ)</label>
                          <input
                            type="number"
                            min={1}
                            className="steam-text-input"
                            value={engineHours}
                            onChange={(e) =>
                              setEngineHours(Math.max(1, Number(e.target.value) || 1))
                            }
                          />
                        </div>
                      </div>

                      <div className="admin-engine-rules-bar">
                        <div className="admin-engine-rule-pill">
                          <span>Tier S (Premium)</span>
                          <strong>-{rule.discounts.S}%</strong>
                        </div>
                        <div className="admin-engine-rule-pill">
                          <span>Tier A (Standard)</span>
                          <strong>-{rule.discounts.A}%</strong>
                        </div>
                        <div className="admin-engine-rule-pill">
                          <span>Tier B (Promotional)</span>
                          <strong>-{rule.discounts.B}%</strong>
                        </div>
                        <div className="admin-engine-rule-pill">
                          <span>Tier C (Clearance)</span>
                          <strong>-{rule.discounts.C}%</strong>
                        </div>
                        <div className="admin-engine-rule-pill">
                          <span>Featured</span>
                          <strong>{rule.featuredCount} game</strong>
                        </div>
                      </div>

                      <div className="admin-engine-overview-row">
                        <span className="admin-fix-chip">Phân loại kho ({classified.length} game):</span>
                        <span className="admin-fix-chip">Tier S: {tierCounts.S}</span>
                        <span className="admin-fix-chip">Tier A: {tierCounts.A}</span>
                        <span className="admin-fix-chip">Tier B: {tierCounts.B}</span>
                        <span className="admin-fix-chip">Tier C: {tierCounts.C}</span>
                        <span className="admin-fix-chip">Không sale (&lt;30 ngày): {tierCounts.none}</span>
                      </div>

                      <div className="admin-engine-actions-row">
                        <label className="admin-engine-checkbox-label">
                          <input
                            type="checkbox"
                            checked={engineClearExisting}
                            onChange={(e) => setEngineClearExisting(e.target.checked)}
                          />
                          <span>Xóa toàn bộ sale cũ trước khi áp dụng đợt sale mới</span>
                        </label>

                        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn-steam-secondary"
                            onClick={loadCommercialStats}
                            disabled={loadingStats}
                          >
                            {loadingStats ? (
                              <Loader2 size={14} className="spin-icon" />
                            ) : (
                              <RefreshCw size={14} />
                            )}
                            <span>Làm mới thống kê</span>
                          </button>

                          <button
                            type="button"
                            className="btn-steam-primary"
                            disabled={applyingEngineSale || selectedPlanItems.length === 0}
                            onClick={async () => {
                              setEngineStatus(null);
                              setApplyingEngineSale(true);
                              try {
                                const endsAt = new Date(
                                  Date.now() + engineHours * 60 * 60 * 1000
                                ).toISOString();
                                const payload = selectedPlanItems.map((item) => ({
                                  id: item.classified.game.id,
                                  sale_type: 'percent' as const,
                                  sale_value: item.discountPct,
                                  sale_ends_at: endsAt,
                                }));
                                const updated = await applyEventSaleBatchInSupabase(
                                  payload,
                                  engineClearExisting
                                );
                                await loadStoreGames();
                                onStoreGamesUpdated?.();
                                setEngineStatus({
                                  type: 'success',
                                  text: `Đã áp dụng "${selectedEvent.name}" cho ${updated} game trong ${engineHours} giờ!`,
                                });
                              } catch (err) {
                                setEngineStatus({
                                  type: 'error',
                                  text:
                                    err instanceof Error
                                      ? err.message
                                      : 'Không thể áp dụng sale sự kiện.',
                                });
                              } finally {
                                setApplyingEngineSale(false);
                              }
                            }}
                          >
                            {applyingEngineSale ? (
                              <>
                                <Loader2 size={15} className="spin-icon" />
                                <span>Đang áp dụng...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles size={15} />
                                <span>Áp dụng Sale sự kiện ({selectedPlanItems.length} game)</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {engineStatus && (
                        <div className={`admin-status-bar ${engineStatus.type}`} style={{ marginTop: 12 }}>
                          {engineStatus.type === 'success' ? (
                            <CheckCircle2 size={16} />
                          ) : (
                            <AlertCircle size={16} />
                          )}
                          <span>{engineStatus.text}</span>
                        </div>
                      )}
                    </div>

                    <div className="admin-list-view admin-panel-card">
                      <div className="admin-unified-list-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3>Danh sách game đề xuất ({selectedPlanItems.length}/{plan.length})</h3>
                        <span className="admin-fix-chip">
                          Tự động phân tầng: Vòng đời → Hiệu suất → Chính sách
                        </span>
                      </div>

                      {plan.length === 0 ? (
                        <div className="admin-list-empty-box">
                          <Tag size={30} />
                          <h4>Không có game trả phí nào đủ điều kiện giảm giá</h4>
                        </div>
                      ) : (
                        <div className="admin-engine-plan-list">
                          {plan.map((item) => {
                            const g = item.classified.game;
                            const isChecked = !engineExcludedIds[g.id];
                            return (
                              <label
                                key={g.id}
                                className={`admin-engine-plan-row ${isChecked ? '' : 'excluded'}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) =>
                                    setEngineExcludedIds((prev) => ({
                                      ...prev,
                                      [g.id]: !e.target.checked,
                                    }))
                                  }
                                />
                                <img
                                  src={g.header_image || getSteamHeaderUrl(g.app_id)}
                                  alt={g.name}
                                  className="admin-fix-row-thumb"
                                />
                                <div className="admin-engine-plan-main">
                                  <div className="admin-engine-plan-title-row">
                                    <span className="admin-fix-row-name">{g.name}</span>
                                    {item.isFeaturedPick && (
                                      <span className="admin-engine-badge featured">Featured</span>
                                    )}
                                    <span className={`admin-engine-badge tier-${item.classified.policyTier}`}>
                                      {POLICY_TIER_LABELS[item.classified.policyTier]}
                                    </span>
                                  </div>
                                  <div className="admin-engine-plan-meta">
                                    <span className="admin-fix-chip">
                                      {LIFECYCLE_LABELS[item.classified.lifecycle]}
                                    </span>
                                    <span className="admin-fix-chip">
                                      {PERFORMANCE_LABELS[item.classified.performance]}
                                    </span>
                                    <span className="admin-fix-chip">
                                      <Eye size={11} style={{ marginRight: 4 }} />
                                      {item.classified.stats.view_count} xem · {item.classified.stats.total_orders} đơn
                                    </span>
                                  </div>
                                </div>
                                <div className="admin-engine-plan-price">
                                  <span className="admin-fix-row-appid">-{item.discountPct}%</span>
                                  <span className="admin-engine-price-sub">
                                    {item.originalPrice.toLocaleString('vi-VN')} →{' '}
                                    <strong>{item.finalPrice.toLocaleString('vi-VN')} Coin</strong>
                                  </span>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="admin-split-layout">
              <div className="admin-form-pane">
                <form
                  className="admin-editor-card"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setSaleStatus(null);
                    const targetGame = storeGames.find((g) => g.id === saleGameId);
                    if (!targetGame) {
                      setSaleStatus({ type: 'error', text: 'Vui lòng chọn game cần giảm giá.' });
                      return;
                    }
                    if (targetGame.is_free || targetGame.price_coins <= 0) {
                      setSaleStatus({ type: 'error', text: 'Game miễn phí không thể giảm giá.' });
                      return;
                    }
                    if (saleType === 'percent' && (saleValue < 1 || saleValue > 99)) {
                      setSaleStatus({ type: 'error', text: 'Phần trăm giảm phải từ 1% đến 99%.' });
                      return;
                    }
                    if (saleType === 'fixed_price' && (saleValue < 0 || saleValue >= targetGame.price_coins)) {
                      setSaleStatus({
                        type: 'error',
                        text: `Giá sau giảm phải nhỏ hơn giá gốc (${targetGame.price_coins} Coin).`,
                      });
                      return;
                    }
                    if (saleHours <= 0) {
                      setSaleStatus({ type: 'error', text: 'Thời gian giảm giá phải lớn hơn 0 giờ.' });
                      return;
                    }

                    setSavingSale(true);
                    try {
                      const endsAt = new Date(Date.now() + saleHours * 60 * 60 * 1000).toISOString();
                      await updateStoreGameInSupabase(targetGame.id, {
                        sale_type: saleType,
                        sale_value: Math.round(saleValue),
                        sale_ends_at: endsAt,
                      });
                      await loadStoreGames();
                      onStoreGamesUpdated?.();
                      setSaleStatus({
                        type: 'success',
                        text: `Đã áp dụng giảm giá cho "${targetGame.name}" trong ${saleHours} giờ!`,
                      });
                    } catch (err) {
                      setSaleStatus({
                        type: 'error',
                        text: err instanceof Error ? err.message : 'Lỗi lưu giảm giá.',
                      });
                    } finally {
                      setSavingSale(false);
                    }
                  }}
                >
                  <div className="admin-form-body">
                    <div className="admin-form-field">
                      <label className="field-label">
                        Chọn Game trên Cửa Hàng <span className="req">*</span>
                      </label>
                      <div className="admin-game-picker" ref={salePickerRef}>
                        <div className="admin-game-picker-input-wrap">
                          <Search size={14} className="admin-game-picker-icon" />
                          <input
                            type="text"
                            className="steam-text-input admin-game-picker-input"
                            placeholder="Tìm theo tên game hoặc App ID..."
                            value={saleGameSearch}
                            onFocus={() => setSalePickerOpen(true)}
                            onChange={(e) => {
                              setSaleGameSearch(e.target.value);
                              setSaleGameId('');
                              setSalePickerOpen(true);
                            }}
                          />
                          {(saleGameSearch || saleGameId) && (
                            <button
                              type="button"
                              className="admin-game-picker-clear"
                              onClick={() => {
                                setSaleGameSearch('');
                                setSaleGameId('');
                                setSalePickerOpen(true);
                              }}
                              aria-label="Xóa chọn game"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>

                        {salePickerOpen && (
                          <div className="admin-game-picker-dropdown">
                            {storeGames
                              .filter((g) => !g.is_free && g.price_coins > 0)
                              .filter((g) => {
                                const q = saleGameSearch.trim().toLowerCase();
                                return !q || g.name.toLowerCase().includes(q) || g.app_id.includes(q);
                              })
                              .slice(0, 25)
                              .map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  className={`admin-game-picker-option ${saleGameId === g.id ? 'active' : ''}`}
                                  onClick={() => {
                                    setSaleGameId(g.id);
                                    setSaleGameSearch(`${g.name} (${g.price_coins} Coin)`);
                                    setSalePickerOpen(false);
                                  }}
                                >
                                  <img
                                    src={g.header_image || getSteamHeaderUrl(g.app_id)}
                                    alt={g.name}
                                    className="admin-game-picker-thumb"
                                  />
                                  <span className="admin-game-picker-name">{g.name}</span>
                                  <span className="admin-game-picker-appid">
                                    {g.price_coins.toLocaleString('vi-VN')} Coin
                                  </span>
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="admin-form-field">
                      <label className="field-label">Hình thức giảm giá</label>
                      <div className="admin-voucher-type-row">
                        <button
                          type="button"
                          className={`admin-type-btn ${saleType === 'percent' ? 'active' : ''}`}
                          onClick={() => {
                            setSaleType('percent');
                            setSaleValue(20);
                          }}
                        >
                          Giảm theo %
                        </button>
                        <button
                          type="button"
                          className={`admin-type-btn ${saleType === 'fixed_price' ? 'active' : ''}`}
                          onClick={() => {
                            setSaleType('fixed_price');
                            const g = storeGames.find((x) => x.id === saleGameId);
                            setSaleValue(g ? Math.max(0, Math.round(g.price_coins * 0.7)) : 100);
                          }}
                        >
                          Giảm còn (Coin)
                        </button>
                      </div>
                    </div>

                    <div className="admin-form-row">
                      <div className="admin-form-field" style={{ flex: 1 }}>
                        <label className="field-label">
                          {saleType === 'percent' ? 'Phần trăm giảm (%)' : 'Giá sau giảm (Coin)'} *
                        </label>
                        <input
                          type="number"
                          min={saleType === 'percent' ? 1 : 0}
                          max={saleType === 'percent' ? 99 : undefined}
                          className="steam-text-input"
                          value={saleValue}
                          onChange={(e) => setSaleValue(Number(e.target.value))}
                          required
                        />
                      </div>

                      <div className="admin-form-field" style={{ flex: 1 }}>
                        <label className="field-label">Thời gian giảm (giờ) *</label>
                        <input
                          type="number"
                          min={1}
                          className="steam-text-input"
                          value={saleHours}
                          onChange={(e) => setSaleHours(Math.max(1, Number(e.target.value)))}
                          required
                        />
                      </div>
                    </div>

                    <div className="admin-carousel-hint" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {[6, 12, 24, 48, 72].map((h) => (
                        <button
                          key={h}
                          type="button"
                          className={`btn-steam-secondary`}
                          style={{ height: 28, padding: '0 10px', fontSize: '0.76rem' }}
                          onClick={() => setSaleHours(h)}
                        >
                          {h} giờ
                        </button>
                      ))}
                    </div>

                    {saleStatus && (
                      <div className={`admin-status-bar ${saleStatus.type}`}>
                        {saleStatus.type === 'success' ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <AlertCircle size={16} />
                        )}
                        <span>{saleStatus.text}</span>
                      </div>
                    )}

                    <div className="admin-form-footer" style={{ justifyContent: 'flex-end' }}>
                      <button type="submit" className="btn-steam-primary" disabled={savingSale}>
                        {savingSale ? (
                          <>
                            <Loader2 size={15} className="spin-icon" />
                            <span>Đang lưu...</span>
                          </>
                        ) : (
                          <>
                            <Check size={16} />
                            <span>Áp dụng giảm giá</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              <div className="admin-list-pane">
                <div className="admin-list-view admin-panel-card">
                  <div className="admin-unified-list-title">
                    <h3>
                      Game đang giảm giá (
                      {storeGames.filter((g) => getEffectiveGamePrice(g).isOnSale).length})
                    </h3>
                  </div>

                  {storeGames.filter((g) => getEffectiveGamePrice(g).isOnSale).length === 0 ? (
                    <div className="admin-list-empty-box">
                      <Tag size={30} />
                      <h4>Chưa có game nào đang giảm giá</h4>
                    </div>
                  ) : (
                    <div className="admin-fixes-cards admin-scroll-box">
                      {storeGames
                        .filter((g) => getEffectiveGamePrice(g).isOnSale)
                        .map((g) => {
                          const p = getEffectiveGamePrice(g);
                          const hoursLeft = p.endsAt
                            ? Math.max(
                                1,
                                Math.ceil(
                                  (new Date(p.endsAt).getTime() - Date.now()) / (1000 * 60 * 60)
                                )
                              )
                            : 0;
                          return (
                            <div key={g.id} className="admin-fix-row-card">
                              <img
                                src={g.header_image || getSteamHeaderUrl(g.app_id)}
                                alt={g.name}
                                className="admin-fix-row-thumb"
                              />
                              <div className="admin-fix-row-main">
                                <div className="admin-fix-row-top">
                                  <span className="admin-fix-row-name">{g.name}</span>
                                  <span className="admin-fix-row-appid">-{p.discountPct}%</span>
                                </div>
                                <div className="admin-fix-row-meta">
                                  <span className="admin-fix-chip">
                                    {p.originalPrice} → {p.finalPrice} Coin
                                  </span>
                                  <span className="admin-fix-chip">Còn ~{hoursLeft} giờ</span>
                                </div>
                              </div>
                              <button
                                type="button"
                                className="btn-table-action danger"
                                title="Kết thúc giảm giá"
                                onClick={async () => {
                                  await updateStoreGameInSupabase(g.id, {
                                    sale_type: null,
                                    sale_value: null,
                                    sale_ends_at: null,
                                  });
                                  await loadStoreGames();
                                  onStoreGamesUpdated?.();
                                }}
                              >
                                <X size={14} />
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            </div>
            )}
          </div>
        ) : adminSection === 'themes' ? (
          <div className="tab-container">
            <header className="admin-page-header">
              <div className="header-title-row">
                <Palette className="header-icon" size={22} />
                <div>
                  <h2>THEME SỰ KIỆN LAUNCHER</h2>
                </div>
              </div>

              <div className="admin-header-actions">
                <button
                  type="button"
                  className="btn-steam-primary"
                  disabled={savingTheme}
                  onClick={async () => {
                    setThemeStatus(null);
                    setSavingTheme(true);
                    try {
                      await updateLauncherThemeSettingsInSupabase(themeSettings);
                      if (themeSettings.auto_sale_enabled !== false || themeSettings.mode === 'off') {
                        const syncRes = await syncAutoEventSaleInSupabase(false);
                        if (syncRes.applied) {
                          await loadStoreGames();
                          onStoreGamesUpdated?.();
                        }
                      }
                      onThemeSettingsUpdated?.();
                      setThemeStatus({ type: 'success', text: 'Đã lưu & áp dụng Theme sự kiện!' });
                    } catch (err) {
                      setThemeStatus({
                        type: 'error',
                        text: err instanceof Error ? err.message : 'Lỗi lưu Theme.',
                      });
                    } finally {
                      setSavingTheme(false);
                    }
                  }}
                >
                  {savingTheme ? <Loader2 size={14} className="spin-icon" /> : <Check size={14} />}
                  <span>{savingTheme ? 'Đang lưu...' : 'Lưu cấu hình Theme'}</span>
                </button>
              </div>
            </header>

            {(() => {
              const resolvedPreview = resolveActiveLauncherTheme(themeSettings);
              const filteredEvents = EVENT_THEMES.filter((ev) => {
                if (ev.tier !== themeTierTab) return false;
                const q = themeSearch.trim().toLowerCase();
                return (
                  !q ||
                  ev.name.toLowerCase().includes(q) ||
                  ev.topic.toLowerCase().includes(q) ||
                  ev.dateLabel.toLowerCase().includes(q)
                );
              });

              return (
                <div className="admin-themes-wrap">
                  {/* Mode & Live Status */}
                  <div className="admin-theme-top-card">
                    <div className="admin-theme-mode-row">
                      <div>
                        <span className="field-label">Chế độ kích hoạt Theme</span>
                        <div className="admin-voucher-type-row">
                          <button
                            type="button"
                            className={`admin-type-btn ${themeSettings.mode === 'auto' ? 'active' : ''}`}
                            onClick={() =>
                              setThemeSettings((p) => ({ ...p, mode: 'auto' }))
                            }
                          >
                            Tự động theo lịch
                          </button>
                          <button
                            type="button"
                            className={`admin-type-btn ${themeSettings.mode === 'manual' ? 'active' : ''}`}
                            onClick={() =>
                              setThemeSettings((p) => ({ ...p, mode: 'manual' }))
                            }
                          >
                            Chọn thủ công
                          </button>
                          <button
                            type="button"
                            className={`admin-type-btn ${themeSettings.mode === 'off' ? 'active' : ''}`}
                            onClick={() =>
                              setThemeSettings((p) => ({ ...p, mode: 'off' }))
                            }
                          >
                            Tắt (Mặc định)
                          </button>
                        </div>
                      </div>

                      <div className="admin-theme-live-box">
                        <div className="admin-theme-live-item">
                          <span>Theme chính đang chạy:</span>
                          <strong>
                            {resolvedPreview.primaryTheme
                              ? `${resolvedPreview.primaryTheme.name} (${resolvedPreview.primaryTheme.dateLabel})`
                              : 'Không có (Mặc định)'}
                          </strong>
                        </div>
                        <div className="admin-theme-live-item">
                          <span>Flash Sale (Khu ưu đãi):</span>
                          <strong>
                            {resolvedPreview.activeFlashSale
                              ? resolvedPreview.activeFlashSale.name
                              : 'Không có'}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {themeStatus && (
                      <div className={`admin-status-bar ${themeStatus.type}`} style={{ marginTop: 12 }}>
                        {themeStatus.type === 'success' ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <AlertCircle size={16} />
                        )}
                        <span>{themeStatus.text}</span>
                      </div>
                    )}
                  </div>

                  {/* Tier Tabs & Search */}
                  <div className="admin-theme-toolbar">
                    <div className="admin-voucher-type-row">
                      {(
                        [
                          { id: 'mega_sale', label: 'I. Mega Sale (12)' },
                          { id: 'festival', label: 'II. Festival (18)' },
                          { id: 'special_deal', label: 'III. Special Deal (21)' },
                          { id: 'flash_sale', label: 'IV. Flash Sale (21)' },
                        ] as Array<{ id: EventTier; label: string }>
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className={`admin-type-btn ${themeTierTab === t.id ? 'active' : ''}`}
                          onClick={() => setThemeTierTab(t.id)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <div className="admin-search-field-wrap" style={{ maxWidth: 280 }}>
                      <Search size={14} className="search-icon" />
                      <input
                        type="text"
                        className="steam-text-input"
                        placeholder="Tìm sự kiện, ngày, chủ đề..."
                        value={themeSearch}
                        onChange={(e) => setThemeSearch(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Event Cards Grid */}
                  <div className="admin-theme-grid">
                    {filteredEvents.map((ev) => {
                      const isDisabled = themeSettings.disabled_event_ids.includes(ev.id);
                      const isManualSelected =
                        ev.tier === 'flash_sale'
                          ? themeSettings.manual_flash_sale_id === ev.id
                          : themeSettings.manual_theme_id === ev.id;
                      const isLivePrimary = resolvedPreview.primaryTheme?.id === ev.id;
                      const isLiveFlash = resolvedPreview.activeFlashSale?.id === ev.id;

                      return (
                        <div
                          key={ev.id}
                          className={`admin-theme-event-card ${
                            isLivePrimary || isLiveFlash ? 'live' : ''
                          } ${isDisabled && themeSettings.mode === 'auto' ? 'disabled' : ''}`}
                        >
                          <div className="admin-theme-event-head">
                            <span
                              className="admin-theme-swatch"
                              style={{ background: ev.style.accent }}
                            />
                            <div className="admin-theme-event-titles">
                              <strong>{ev.name}</strong>
                              <span>
                                {ev.dateLabel} • {ev.topic}
                                {ev.durationNote ? ` • ${ev.durationNote}` : ''}
                              </span>
                            </div>
                          </div>

                          {ev.tier !== 'flash_sale' && (
                            <div className="admin-theme-banner-field">
                              <input
                                type="url"
                                className="admin-theme-banner-input"
                                placeholder="Link ảnh banner sự kiện (https://...)"
                                value={themeSettings.event_banners?.[ev.id] || ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setThemeSettings((p) => {
                                    const nextBanners = { ...(p.event_banners || {}) };
                                    if (val.trim()) {
                                      nextBanners[ev.id] = val;
                                    } else {
                                      delete nextBanners[ev.id];
                                    }
                                    return { ...p, event_banners: nextBanners };
                                  });
                                }}
                              />
                              {themeSettings.event_banners?.[ev.id]?.trim() && (
                                <img
                                  src={themeSettings.event_banners[ev.id]}
                                  alt={ev.name}
                                  className="admin-theme-banner-preview"
                                />
                              )}
                            </div>
                          )}

                          <div className="admin-theme-event-actions">
                            {ev.tier === 'flash_sale' ? (
                              <button
                                type="button"
                                className={`admin-theme-action-btn ${
                                  themeSettings.manual_flash_sale_id === ev.id ? 'active' : ''
                                }`}
                                onClick={() =>
                                  setThemeSettings((p) => ({
                                    ...p,
                                    manual_flash_sale_id:
                                      p.manual_flash_sale_id === ev.id ? null : ev.id,
                                  }))
                                }
                              >
                                {themeSettings.manual_flash_sale_id === ev.id
                                  ? 'Đang ghim Flash Sale'
                                  : 'Ghim Flash Sale'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={`admin-theme-action-btn ${
                                  isManualSelected ? 'active' : ''
                                }`}
                                onClick={() =>
                                  setThemeSettings((p) => ({
                                    ...p,
                                    mode: 'manual',
                                    manual_theme_id:
                                      p.manual_theme_id === ev.id ? null : ev.id,
                                  }))
                                }
                              >
                                {isManualSelected ? 'Đang chọn thủ công' : 'Bật thủ công'}
                              </button>
                            )}

                            {!ev.manualOnly && (
                              <button
                                type="button"
                                className={`status-pill-btn ${!isDisabled ? 'active' : 'hidden'}`}
                                onClick={() =>
                                  setThemeSettings((p) => {
                                    const exists = p.disabled_event_ids.includes(ev.id);
                                    return {
                                      ...p,
                                      disabled_event_ids: exists
                                        ? p.disabled_event_ids.filter((id) => id !== ev.id)
                                        : [...p.disabled_event_ids, ev.id],
                                    };
                                  })
                                }
                              >
                                {isDisabled ? 'Đã tắt' : 'Tự động'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        ) : adminSection === 'vouchers' ? (
          <div className="tab-container">
            <header className="admin-page-header">
              <div className="header-title-row">
                <Ticket className="header-icon" size={22} />
                <div>
                  <h2>QUẢN LÝ MÃ GIẢM GIÁ</h2>
                </div>
              </div>
            </header>

            <div className="admin-split-layout">
              <div className="admin-form-pane">
                <form onSubmit={handleCreateVoucher} className="admin-editor-card admin-voucher-form">
                  <div className="admin-form-field">
                    <div className="field-label-split">
                      <label className="field-label">
                        Mã giảm giá <span className="req">*</span>
                      </label>
                      <button
                        type="button"
                        className="btn-paste-shortcut"
                        onClick={handleGenerateRandomVoucher}
                      >
                        <Shuffle size={13} />
                        <span>Tạo ngẫu nhiên</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      className="steam-text-input"
                      placeholder="VD: SINES50, SALE2026..."
                      value={vCode}
                      onChange={(e) => setVCode(e.target.value.toUpperCase())}
                      required
                    />
                  </div>

                  <div className="admin-form-field">
                    <label className="field-label">Loại giảm giá</label>
                    <div className="admin-segmented-toggle">
                      <button
                        type="button"
                        className={`admin-seg-btn ${vType === 'percent' ? 'active' : ''}`}
                        onClick={() => {
                          setVType('percent');
                          if (vValue > 100) setVValue(100);
                        }}
                      >
                        Giảm theo %
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${vType === 'fixed' ? 'active' : ''}`}
                        onClick={() => setVType('fixed')}
                      >
                        Giảm Coin cố định
                      </button>
                    </div>
                  </div>

                  <div className="admin-price-grid">
                    <div className="admin-form-field">
                      <label className="field-label">
                        {vType === 'percent' ? 'Phần trăm giảm (%)' : 'Số Coin giảm'} <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={vType === 'percent' ? 100 : undefined}
                        className="steam-text-input"
                        value={vValue}
                        onChange={(e) => {
                          const num = Math.max(1, Math.round(Number(e.target.value) || 1));
                          setVValue(vType === 'percent' ? Math.min(100, num) : num);
                        }}
                        required
                      />
                    </div>

                    <div className="admin-form-field">
                      <label className="field-label">
                        Số lượt sử dụng tối đa <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        min={1}
                        className="steam-text-input"
                        value={vMaxUses}
                        onChange={(e) => setVMaxUses(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                        required
                      />
                    </div>
                  </div>

                  <div className="admin-form-field">
                    <label className="field-label">
                      Số lượt / tài khoản (0 = không giới hạn)
                    </label>
                    <input
                      type="number"
                      min={0}
                      className="steam-text-input"
                      value={vMaxUsesPerUser}
                      onChange={(e) => setVMaxUsesPerUser(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                      required
                    />
                  </div>

                  {voucherStatus && (
                    <div className={`admin-status-bar ${voucherStatus.type}`}>
                      {voucherStatus.type === 'success' ? (
                        <CheckCircle2 size={16} />
                      ) : (
                        <AlertCircle size={16} />
                      )}
                      <span>{voucherStatus.text}</span>
                    </div>
                  )}

                  <div className="admin-form-footer">
                    <label className="admin-check-toggle">
                      <input
                        type="checkbox"
                        checked={vActive}
                        onChange={(e) => setVActive(e.target.checked)}
                      />
                      <span>Kích hoạt ngay</span>
                    </label>

                    <button
                      type="submit"
                      className="btn-steam-primary"
                      disabled={submittingVoucher}
                    >
                      {submittingVoucher ? (
                        <>
                          <Loader2 size={15} className="spin-icon" />
                          <span>Đang tạo...</span>
                        </>
                      ) : (
                        <>
                          <Check size={16} />
                          <span>Tạo mã giảm giá</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>

              <div className="admin-list-pane">
                <div className="admin-list-view admin-panel-card">
                  <div className="admin-unified-list-title">
                    <h3>Danh sách Mã Giảm Giá ({vouchers.length})</h3>
                  </div>

                  <div className="admin-list-filter-bar">
                    <div className="admin-search-field-wrap">
                      <Search size={15} className="search-icon" />
                      <input
                        type="text"
                        placeholder="Tìm theo mã voucher..."
                        value={voucherSearch}
                        onChange={(e) => setVoucherSearch(e.target.value)}
                        className="steam-text-input"
                      />
                    </div>
                    <div className="admin-list-right-meta">
                      <button
                        type="button"
                        className="btn-steam-secondary"
                        onClick={loadVouchers}
                        disabled={loadingVouchers}
                      >
                        <RefreshCw size={14} className={loadingVouchers ? 'spin-icon' : ''} />
                        <span>Làm mới</span>
                      </button>
                    </div>
                  </div>

                  {loadingVouchers ? (
                    <div className="admin-list-loading-state">
                      <Loader2 size={28} className="spin-icon" />
                      <p>Đang tải danh sách mã giảm giá...</p>
                    </div>
                  ) : filteredVouchers.length === 0 ? (
                    <div className="admin-list-empty-box">
                      <Ticket size={32} />
                      <h4>Chưa có mã giảm giá nào</h4>
                      <p>Tạo mã giảm giá mới ở biểu mẫu bên trái.</p>
                    </div>
                  ) : (
                    <div className="admin-game-list">
                      {filteredVouchers.map((v) => (
                        <div
                          key={v.id}
                          className={`admin-voucher-row ${!v.is_active ? 'is-hidden' : ''}`}
                        >
                          <div className="admin-voucher-main">
                            <span className="admin-voucher-code">{v.code}</span>
                            <div className="admin-voucher-meta">
                              <span className="admin-voucher-discount">
                                {v.discount_type === 'percent'
                                  ? `Giảm ${v.discount_value}%`
                                  : `Giảm ${v.discount_value.toLocaleString('vi-VN')} Coin`}
                              </span>
                              <span className="admin-voucher-uses">
                                Đã dùng: {v.used_count}/{v.max_uses} •{' '}
                                {(v.max_uses_per_user ?? 1) === 0
                                  ? 'Không giới hạn/TK'
                                  : `${v.max_uses_per_user ?? 1} lần/TK`}
                              </span>
                            </div>
                          </div>

                          <div className="admin-game-row-actions">
                            <button
                              type="button"
                              className={`btn-table-action ${copiedVoucherId === v.id ? 'copied' : ''}`}
                              title={copiedVoucherId === v.id ? 'Đã sao chép' : 'Sao chép mã giảm giá'}
                              onClick={() => handleCopyVoucherCode(v)}
                            >
                              {copiedVoucherId === v.id ? <Check size={14} /> : <Copy size={14} />}
                            </button>
                            <button
                              type="button"
                              className={`status-pill-btn ${v.is_active ? 'active' : 'inactive'}`}
                              onClick={() => handleToggleVoucherActive(v)}
                            >
                              {v.is_active ? 'Hoạt động' : 'Tạm khóa'}
                            </button>
                            <button
                              type="button"
                              className="btn-table-action danger"
                              title="Xóa mã giảm giá"
                              onClick={() => handleDeleteVoucher(v)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : adminSection === 'giftcodes' ? (
          <div className="tab-container">
            <header className="admin-page-header">
              <div className="header-title-row">
                <Gift className="header-icon" size={22} />
                <div>
                  <h2>QUẢN LÝ GIFTCODE</h2>
                </div>
              </div>
            </header>

            <div className="admin-split-layout">
              <div className="admin-form-pane">
                <form onSubmit={handleCreateGiftcode} className="admin-editor-card admin-voucher-form">
                  <div className="admin-form-field">
                    <div className="field-label-split">
                      <label className="field-label">
                        Mã Giftcode (XXX-XXX-XXX-XXX) <span className="req">*</span>
                      </label>
                      <button
                        type="button"
                        className="btn-paste-shortcut"
                        onClick={handleGenerateRandomGiftcode}
                      >
                        <Shuffle size={13} />
                        <span>Tạo ngẫu nhiên</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      className="steam-text-input"
                      placeholder="XXX-XXX-XXX-XXX hoặc WELCOMETOSINES"
                      value={gcCode}
                      onChange={(e) => setGcCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                      required
                    />
                  </div>

                  <div className="admin-price-grid">
                    <div className="admin-form-field">
                      <label className="field-label">
                        Tổng lượt nhập tối đa <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        min={1}
                        className="steam-text-input"
                        value={gcMaxUses}
                        onChange={(e) => setGcMaxUses(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                        required
                      />
                    </div>

                    <div className="admin-form-field">
                      <label className="field-label">
                        Lượt / tài khoản (0 = không giới hạn)
                      </label>
                      <input
                        type="number"
                        min={0}
                        className="steam-text-input"
                        value={gcMaxUsesPerUser}
                        onChange={(e) => setGcMaxUsesPerUser(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                        required
                      />
                    </div>
                  </div>

                  <div className="admin-form-field">
                    <label className="field-label">Loại phần quà</label>
                    <div className="admin-segmented-toggle">
                      <button
                        type="button"
                        className={`admin-seg-btn ${gcType === 'coin' ? 'active' : ''}`}
                        onClick={() => setGcType('coin')}
                      >
                        Giftcode Coin
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${gcType === 'game' ? 'active' : ''}`}
                        onClick={() => {
                          setGcType('game');
                          if (!gcGameId && storeGames.length > 0) {
                            setGcGameId(storeGames[0].id);
                          }
                        }}
                      >
                        Giftcode Game
                      </button>
                    </div>
                  </div>

                  {gcType === 'coin' ? (
                    <div className="admin-form-field">
                      <label className="field-label">
                        Số Coin tặng <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        min={1}
                        className="steam-text-input no-spinner-input"
                        value={gcCoinAmount}
                        onChange={(e) => setGcCoinAmount(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                        required
                      />
                    </div>
                  ) : (
                    <div className="admin-form-field">
                      <label className="field-label">
                        Chọn Game trên Cửa Hàng <span className="req">*</span>
                      </label>
                      <div className="admin-game-picker" ref={gcPickerRef}>
                        <div className="admin-game-picker-input-wrap">
                          <Search size={14} className="admin-game-picker-icon" />
                          <input
                            type="text"
                            className="steam-text-input admin-game-picker-input"
                            placeholder="Tìm theo tên game hoặc App ID..."
                            value={gcGameSearch}
                            onFocus={() => setGcGamePickerOpen(true)}
                            onChange={(e) => {
                              setGcGameSearch(e.target.value);
                              setGcGameId('');
                              setGcGamePickerOpen(true);
                            }}
                          />
                          {(gcGameSearch || gcGameId) && (
                            <button
                              type="button"
                              className="admin-game-picker-clear"
                              onClick={() => {
                                setGcGameSearch('');
                                setGcGameId('');
                                setGcGamePickerOpen(true);
                              }}
                              aria-label="Xóa chọn game"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>

                        {gcGamePickerOpen && (
                          <div className="admin-game-picker-dropdown">
                            {storeGames
                              .filter((g) => {
                                const q = gcGameSearch.trim().toLowerCase();
                                return !q || g.name.toLowerCase().includes(q) || g.app_id.includes(q);
                              })
                              .slice(0, 20)
                              .map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  className={`admin-game-picker-option ${gcGameId === g.id ? 'active' : ''}`}
                                  onClick={() => {
                                    setGcGameId(g.id);
                                    setGcGameSearch(g.name);
                                    setGcGamePickerOpen(false);
                                  }}
                                >
                                  <img
                                    src={g.header_image || getSteamHeaderUrl(g.app_id)}
                                    alt={g.name}
                                    className="admin-game-picker-thumb"
                                  />
                                  <span className="admin-game-picker-name">{g.name}</span>
                                  <span className="admin-game-picker-appid">{g.app_id}</span>
                                </button>
                              ))}
                            {storeGames.filter((g) => {
                              const q = gcGameSearch.trim().toLowerCase();
                              return !q || g.name.toLowerCase().includes(q) || g.app_id.includes(q);
                            }).length === 0 && (
                              <div className="admin-game-picker-empty">Không tìm thấy game phù hợp</div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {gcStatus && (
                    <div className={`admin-status-bar ${gcStatus.type}`}>
                      {gcStatus.type === 'success' ? (
                        <CheckCircle2 size={16} />
                      ) : (
                        <AlertCircle size={16} />
                      )}
                      <span>{gcStatus.text}</span>
                    </div>
                  )}

                  <div className="admin-form-footer" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="submit"
                      className="btn-steam-primary"
                      disabled={submittingGc}
                    >
                      {submittingGc ? (
                        <>
                          <Loader2 size={15} className="spin-icon" />
                          <span>Đang tạo...</span>
                        </>
                      ) : (
                        <>
                          <Check size={16} />
                          <span>Tạo Giftcode</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>

              <div className="admin-list-pane">
                <div className="admin-list-view admin-panel-card">
                  <div className="admin-unified-list-title">
                    <h3>Danh sách Giftcode ({giftcodes.length})</h3>
                  </div>

                  <div className="admin-list-filter-bar">
                    <div className="admin-search-field-wrap">
                      <Search size={15} className="search-icon" />
                      <input
                        type="text"
                        placeholder="Tìm theo mã hoặc tên game..."
                        value={giftcodeSearch}
                        onChange={(e) => setGiftcodeSearch(e.target.value)}
                        className="steam-text-input"
                      />
                    </div>
                    <div className="admin-list-right-meta">
                      <button
                        type="button"
                        className="btn-steam-secondary"
                        onClick={loadGiftcodes}
                        disabled={loadingGiftcodes}
                      >
                        <RefreshCw size={14} className={loadingGiftcodes ? 'spin-icon' : ''} />
                        <span>Làm mới</span>
                      </button>
                    </div>
                  </div>

                  {loadingGiftcodes ? (
                    <div className="admin-list-loading-state">
                      <Loader2 size={28} className="spin-icon" />
                      <p>Đang tải danh sách Giftcode...</p>
                    </div>
                  ) : filteredGiftcodes.length === 0 ? (
                    <div className="admin-list-empty-box">
                      <Gift size={32} />
                      <h4>Chưa có Giftcode nào</h4>
                      <p>Tạo Giftcode mới ở biểu mẫu bên trái.</p>
                    </div>
                  ) : (
                    <div className="admin-game-list">
                      {filteredGiftcodes.map((gc) => (
                        <div
                          key={gc.id}
                          className={`admin-voucher-row ${gc.is_redeemed ? 'is-hidden' : ''}`}
                        >
                          <div className="admin-voucher-main">
                            <span className="admin-voucher-code">{gc.code}</span>
                            <div className="admin-voucher-meta">
                              <span className="admin-voucher-discount">
                                {gc.reward_type === 'coin'
                                  ? `+${(gc.coin_amount || 0).toLocaleString('vi-VN')} Coin`
                                  : `Game: ${gc.game_name || gc.app_id}`}
                              </span>
                              <span className="admin-voucher-uses">
                                Đã dùng: {gc.used_count ?? (gc.is_redeemed ? 1 : 0)}/{gc.max_uses ?? 1} •{' '}
                                {(gc.max_uses_per_user ?? 1) === 0
                                  ? 'Không giới hạn/TK'
                                  : `${gc.max_uses_per_user ?? 1} lần/TK`}
                              </span>
                            </div>
                          </div>

                          <div className="admin-game-row-actions">
                            <button
                              type="button"
                              className={`btn-table-action ${copiedGcId === gc.id ? 'copied' : ''}`}
                              title={copiedGcId === gc.id ? 'Đã sao chép' : 'Sao chép Giftcode'}
                              onClick={() => handleCopyGiftcode(gc)}
                            >
                              {copiedGcId === gc.id ? <Check size={14} /> : <Copy size={14} />}
                            </button>
                            {(() => {
                              const depleted =
                                gc.is_redeemed ||
                                (gc.used_count ?? 0) >= (gc.max_uses ?? 1);
                              return (
                                <span
                                  className={`status-pill-btn ${depleted ? 'inactive' : 'active'}`}
                                  style={{ cursor: 'default' }}
                                >
                                  {depleted ? 'Hết lượt' : 'Còn lượt'}
                                </span>
                              );
                            })()}
                            <button
                              type="button"
                              className="btn-table-action danger"
                              title="Xóa Giftcode"
                              onClick={() => handleDeleteGiftcode(gc)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : adminSection === 'badges' ? (
          <div className="tab-container">
            <header className="admin-page-header">
              <div className="header-title-row">
                <Award className="header-icon" size={22} />
                <div>
                  <h2>QUẢN LÝ BADGE</h2>
                </div>
              </div>
            </header>

            <div className="admin-split-layout">
              <div className="admin-form-pane">
                <form onSubmit={handleSubmitBadge} className="admin-editor-card admin-voucher-form">
                  <div className="admin-form-field">
                    <label className="field-label">
                      Tên Badge <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="steam-text-input"
                      placeholder="VD: Nhà sưu tầm I, Đại gia II..."
                      value={bName}
                      onChange={(e) => setBName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="admin-form-field">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                      <label className="field-label" style={{ marginBottom: 0 }}>
                        SVG Icon hoặc Link ảnh <span className="req">*</span>
                      </label>
                      <input
                        ref={badgeFileInputRef}
                        type="file"
                        accept="image/png,image/webp,image/jpeg,image/gif"
                        style={{ display: 'none' }}
                        onChange={handleBadgeFileUpload}
                      />
                      <button
                        type="button"
                        className="btn-steam-secondary btn-sm"
                        disabled={uploadingBadgeImage}
                        onClick={() => badgeFileInputRef.current?.click()}
                      >
                        {uploadingBadgeImage ? (
                          <Loader2 size={13} className="spin-icon" />
                        ) : (
                          <Upload size={13} />
                        )}
                        <span>Upload ảnh (tự cắt nền thừa)</span>
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      className="steam-textarea"
                      style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                      placeholder='<svg viewBox="0 0 24 24" ...>...</svg> hoặc https://.../badge.png'
                      value={bSvgIcon}
                      onChange={(e) => setBSvgIcon(e.target.value)}
                      required
                    />
                  </div>

                  {(() => {
                    const iconVal = bSvgIcon.trim();
                    const isUrl =
                      iconVal.toLowerCase().startsWith('http://') ||
                      iconVal.toLowerCase().startsWith('https://') ||
                      iconVal.toLowerCase().startsWith('data:image/');
                    const isSvg = iconVal.toLowerCase().includes('<svg');
                    if (!isUrl && !isSvg) return null;
                    return (
                      <div className="admin-badge-preview-row">
                        <div className="admin-badge-preview-box">
                          <span className="admin-badge-preview-lbl">Mở khóa</span>
                          {isUrl ? (
                            <div className="profile-badge-svg">
                              <img src={iconVal} alt="preview" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                            </div>
                          ) : (
                            <div
                              className="profile-badge-svg"
                              dangerouslySetInnerHTML={{ __html: sanitizeSvg(iconVal) }}
                            />
                          )}
                        </div>
                        <div className="admin-badge-preview-box locked">
                          <span className="admin-badge-preview-lbl">Chưa mở</span>
                          {isUrl ? (
                            <div className="profile-badge-svg">
                              <img src={iconVal} alt="preview locked" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                            </div>
                          ) : (
                            <div
                              className="profile-badge-svg"
                              dangerouslySetInnerHTML={{ __html: sanitizeSvg(iconVal) }}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="admin-form-field">
                    <label className="field-label">
                      Nhóm nâng cấp (tùy chọn — giống Nitro / Đại gia I → II)
                    </label>
                    {(() => {
                      const existingGroups = Array.from(
                        new Set(badges.map((x) => (x.badge_group || '').trim()).filter(Boolean))
                      );
                      const isCustom =
                        bGroupCreating ||
                        (bGroup.trim() !== '' && !existingGroups.includes(bGroup.trim()));
                      const selectVal = isCustom ? '__new__' : bGroup.trim();
                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <select
                            className="steam-text-input"
                            value={selectVal}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__new__') {
                                setBGroupCreating(true);
                                setBGroup('');
                              } else {
                                setBGroupCreating(false);
                                setBGroup(val);
                              }
                            }}
                          >
                            <option value="">-- Không thuộc nhóm (badge độc lập) --</option>
                            {existingGroups.map((grp) => (
                              <option key={grp} value={grp}>
                                {grp}
                              </option>
                            ))}
                            <option value="__new__">+ Tạo nhóm mới...</option>
                          </select>
                          {isCustom && (
                            <input
                              type="text"
                              className="steam-text-input"
                              placeholder="Nhập tên nhóm mới (VD: dai-gia, sines-pass)..."
                              value={bGroup}
                              onChange={(e) => setBGroup(e.target.value)}
                            />
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="admin-form-field">
                    <label className="field-label">Cách nhận</label>
                    <div className="admin-segmented-toggle three-col" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                      <button
                        type="button"
                        className={`admin-seg-btn ${bReqType === 'owned_games' ? 'active' : ''}`}
                        onClick={() => setBReqType('owned_games')}
                      >
                        Số game sở hữu
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${bReqType === 'total_deposited' ? 'active' : ''}`}
                        onClick={() => setBReqType('total_deposited')}
                      >
                        Số tiền đã nạp
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${bReqType === 'total_gems_spent' ? 'active' : ''}`}
                        onClick={() => setBReqType('total_gems_spent')}
                      >
                        Gems đã tiêu
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${bReqType === 'played_games_count' ? 'active' : ''}`}
                        onClick={() => setBReqType('played_games_count')}
                      >
                        Số game đã chơi
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${bReqType === 'played_hours' ? 'active' : ''}`}
                        onClick={() => setBReqType('played_hours')}
                      >
                        Giờ đã chơi
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${bReqType === 'sines_pass_days' ? 'active' : ''}`}
                        onClick={() => setBReqType('sines_pass_days')}
                      >
                        Thời hạn Sines Pass
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${bReqType === 'admin_granted' ? 'active' : ''}`}
                        onClick={() => setBReqType('admin_granted')}
                      >
                        Admin cấp
                      </button>
                    </div>
                  </div>

                  {bReqType !== 'admin_granted' && (
                    <div className="admin-form-field">
                      <label className="field-label">
                        {bReqType === 'owned_games'
                          ? 'Số game sở hữu tối thiểu'
                          : bReqType === 'total_deposited'
                            ? 'Số Coin đã nạp tối thiểu'
                            : bReqType === 'total_gems_spent'
                              ? 'Số Gem đã tiêu tối thiểu'
                              : bReqType === 'played_games_count'
                                ? 'Số game đã chơi tối thiểu'
                                : bReqType === 'sines_pass_days'
                                  ? 'Số ngày Sines Pass tối thiểu (1 = mở ngay khi mua)'
                                  : 'Tổng số giờ đã chơi tối thiểu'}{' '}
                        <span className="req">*</span>
                      </label>
                      <input
                        type="number"
                        min={0}
                        className="steam-text-input no-spinner-input"
                        value={bReqValue}
                        onChange={(e) => setBReqValue(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                        required
                      />
                    </div>
                  )}

                  {badgeStatus && (
                    <div className={`admin-status-bar ${badgeStatus.type}`}>
                      {badgeStatus.type === 'success' ? (
                        <CheckCircle2 size={16} />
                      ) : (
                        <AlertCircle size={16} />
                      )}
                      <span>{badgeStatus.text}</span>
                    </div>
                  )}

                  <div className="admin-form-footer" style={{ justifyContent: 'flex-end' }}>
                    {editingBadgeId && (
                      <button
                        type="button"
                        className="btn-steam-secondary"
                        onClick={resetBadgeForm}
                      >
                        Hủy chỉnh sửa
                      </button>
                    )}
                    <button
                      type="submit"
                      className="btn-steam-primary"
                      disabled={submittingBadge}
                    >
                      {submittingBadge ? (
                        <>
                          <Loader2 size={15} className="spin-icon" />
                          <span>Đang lưu...</span>
                        </>
                      ) : (
                        <>
                          <Check size={16} />
                          <span>{editingBadgeId ? 'Cập nhật Badge' : 'Tạo Badge'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {adminGrantedBadges.length > 0 && (
                  <div className="admin-editor-card admin-voucher-form" style={{ marginTop: '16px' }}>
                    <div className="admin-unified-list-title">
                      <h3>Cấp / Thu hồi Badge cho User</h3>
                    </div>

                    <div className="admin-form-field">
                      <label className="field-label">Chọn Badge (Admin cấp)</label>
                      <select
                        className="admin-select-input"
                        value={grantBadgeId || adminGrantedBadges[0]?.id || ''}
                        onChange={(e) => setGrantBadgeId(e.target.value)}
                      >
                        {adminGrantedBadges.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="admin-form-field">
                      <label className="field-label">Username hoặc Email</label>
                      <input
                        type="text"
                        className="steam-text-input"
                        placeholder="Nhập username hoặc email..."
                        value={grantIdentifier}
                        onChange={(e) => setGrantIdentifier(e.target.value)}
                      />
                    </div>

                    {grantStatus && (
                      <div className={`admin-status-bar ${grantStatus.type}`}>
                        {grantStatus.type === 'success' ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <AlertCircle size={16} />
                        )}
                        <span>{grantStatus.text}</span>
                      </div>
                    )}

                    <div className="admin-form-footer" style={{ justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn-steam-secondary"
                        disabled={grantingBadge || !grantIdentifier.trim()}
                        onClick={() => handleGrantOrRevokeBadge('revoke')}
                      >
                        Thu hồi
                      </button>
                      <button
                        type="button"
                        className="btn-steam-primary"
                        disabled={grantingBadge || !grantIdentifier.trim()}
                        onClick={() => handleGrantOrRevokeBadge('grant')}
                      >
                        {grantingBadge ? 'Đang xử lý...' : 'Cấp Badge'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="admin-list-pane">
                <div className="admin-list-view admin-panel-card">
                  <div className="admin-unified-list-title">
                    <h3>Danh sách Badge ({badges.length})</h3>
                  </div>

                  {loadingBadges ? (
                    <div className="admin-list-loading-state">
                      <Loader2 size={28} className="spin-icon" />
                      <p>Đang tải danh sách Badge...</p>
                    </div>
                  ) : badges.length === 0 ? (
                    <div className="admin-list-empty-box">
                      <Award size={32} />
                      <h4>Chưa có Badge nào</h4>
                      <p>Tạo Badge mới ở biểu mẫu bên trái.</p>
                    </div>
                  ) : (
                    <div className="admin-game-list admin-scroll-box">
                      {(() => {
                        const groupBuckets: { key: string; label: string; items: { badge: Badge; index: number }[] }[] = [];
                        const bucketMap = new Map<string, { key: string; label: string; items: { badge: Badge; index: number }[] }>();

                        badges.forEach((b, idx) => {
                          const rawGrp = (b.badge_group || '').trim();
                          const gKey = rawGrp ? `grp:${rawGrp.toLowerCase()}` : '__standalone__';
                          let bucket = bucketMap.get(gKey);
                          if (!bucket) {
                            bucket = {
                              key: gKey,
                              label: rawGrp ? `Nhóm: ${rawGrp}` : 'Badge độc lập',
                              items: [],
                            };
                            bucketMap.set(gKey, bucket);
                            groupBuckets.push(bucket);
                          }
                          bucket.items.push({ badge: b, index: idx });
                        });

                        return groupBuckets.map((bucket) => {
                          const isOpen = Boolean(expandedBadgeGroups[bucket.key]);
                          return (
                            <div
                              key={bucket.key}
                              style={{
                                border: '1px solid rgba(255,255,255,0.09)',
                                borderRadius: 10,
                                background: '#0D0D10',
                                overflow: 'hidden',
                                flexShrink: 0,
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedBadgeGroups((prev) => ({
                                    ...prev,
                                    [bucket.key]: !prev[bucket.key],
                                  }))
                                }
                                style={{
                                  width: '100%',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 10,
                                  padding: '11px 14px',
                                  background: isOpen ? 'rgba(255,255,255,0.04)' : 'transparent',
                                  border: 'none',
                                  color: '#FAFAFA',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <strong style={{ fontSize: '0.9rem' }}>{bucket.label}</strong>
                                  <span
                                    style={{
                                      fontSize: '0.72rem',
                                      padding: '2px 7px',
                                      borderRadius: 999,
                                      background: 'rgba(255,255,255,0.08)',
                                      color: '#A1A1AA',
                                    }}
                                  >
                                    {bucket.items.length}
                                  </span>
                                </div>
                                {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                              </button>

                              {isOpen && (
                                <div
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 8,
                                    padding: '10px 12px 12px',
                                    borderTop: '1px solid rgba(255,255,255,0.06)',
                                  }}
                                >
                                  {bucket.items.map(({ badge: b, index: idx }) => (
                                    <div key={b.id} className="admin-voucher-row">
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                                        {(() => {
                                          const iv = (b.svg_icon || '').trim().toLowerCase();
                                          const isUrl = iv.startsWith('http://') || iv.startsWith('https://') || iv.startsWith('data:image/');
                                          return isUrl ? (
                                            <div className="admin-badge-list-icon">
                                              <img src={b.svg_icon.trim()} alt={b.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                                            </div>
                                          ) : (
                                            <div
                                              className="admin-badge-list-icon"
                                              dangerouslySetInnerHTML={{ __html: sanitizeSvg(b.svg_icon) }}
                                            />
                                          );
                                        })()}
                                        <div className="admin-voucher-main">
                                          <span className="admin-game-row-title">{b.name}</span>
                                          <div className="admin-voucher-meta">
                                            <span>
                                              {b.requirement_type === 'owned_games'
                                                ? `Sở hữu >= ${b.requirement_value} game`
                                                : b.requirement_type === 'total_deposited'
                                                  ? `Đã nạp >= ${b.requirement_value.toLocaleString('vi-VN')} Coin`
                                                  : b.requirement_type === 'total_gems_spent'
                                                    ? `Đã tiêu >= ${b.requirement_value.toLocaleString('vi-VN')} Gem`
                                                    : b.requirement_type === 'played_games_count'
                                                      ? `Đã chơi >= ${b.requirement_value} game`
                                                      : b.requirement_type === 'played_hours'
                                                        ? `Đã chơi >= ${b.requirement_value} giờ`
                                                        : b.requirement_type === 'sines_pass_days'
                                                          ? `Sines Pass >= ${b.requirement_value} ngày`
                                                          : 'Do Admin cấp'}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      <div className="admin-game-row-actions">
                                        <button
                                          type="button"
                                          className="btn-table-action"
                                          disabled={idx === 0}
                                          title="Lên"
                                          onClick={() => handleMoveBadge(idx, -1)}
                                        >
                                          <ChevronUp size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          className="btn-table-action"
                                          disabled={idx === badges.length - 1}
                                          title="Xuống"
                                          onClick={() => handleMoveBadge(idx, 1)}
                                        >
                                          <ChevronDown size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          className="btn-table-action"
                                          title="Chỉnh sửa"
                                          onClick={() => handleEditBadge(b)}
                                        >
                                          <Edit2 size={14} />
                                        </button>
                                        <button
                                          type="button"
                                          className="btn-table-action danger"
                                          title="Xóa Badge"
                                          onClick={() => handleDeleteBadge(b)}
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : adminSection === 'cosmetics' ? (
          <div className="tab-container">
            <header className="admin-page-header">
              <div className="header-title-row">
                <ShoppingBag className="header-icon" size={22} />
                <div>
                  <h2>QUẢN LÝ VẬT PHẨM CHỢ</h2>
                </div>
              </div>
            </header>

            <div className="admin-split-layout">
              <div className="admin-form-pane">
                <form onSubmit={handleSubmitMarketItem} className="admin-editor-card admin-voucher-form">
                  <div className="admin-form-field">
                    <label className="field-label">Loại vật phẩm</label>
                    <div className="admin-segmented-toggle three-col">
                      <button
                        type="button"
                        className={`admin-seg-btn ${mType === 'avatar' ? 'active' : ''}`}
                        onClick={() => {
                          setMType('avatar');
                          if (!editingMarketId) setMPriceGems(75);
                        }}
                      >
                        Avatar
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${mType === 'frame' ? 'active' : ''}`}
                        onClick={() => {
                          setMType('frame');
                          if (!editingMarketId) setMPriceGems(50);
                        }}
                      >
                        Khung
                      </button>
                      <button
                        type="button"
                        className={`admin-seg-btn ${mType === 'background' ? 'active' : ''}`}
                        onClick={() => {
                          setMType('background');
                          if (!editingMarketId) setMPriceGems(50);
                        }}
                      >
                        Nền
                      </button>
                    </div>
                  </div>

                  <div className="admin-form-field">
                    <label className="field-label">
                      Tên vật phẩm <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="steam-text-input"
                      placeholder="VD: Khung Neon, Nền Cyber..."
                      value={mName}
                      onChange={(e) => setMName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="admin-form-field">
                    <label className="field-label">
                      {mType === 'background' ? 'Link ảnh / GIF / Video' : 'Link ảnh / GIF'}{' '}
                      <span className="req">*</span>
                    </label>
                    <input
                      type="url"
                      className="steam-text-input"
                      placeholder="https://..."
                      value={mImageUrl}
                      onChange={(e) => setMImageUrl(e.target.value)}
                      required
                    />
                  </div>

                  {mImageUrl.trim() && (
                    <div
                      className="admin-cosmetic-preview-wrap"
                      style={{
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: mType === 'frame' ? 20 : 12,
                        padding: mType === 'frame' ? '24px 14px 14px' : undefined,
                      }}
                    >
                      {mType === 'frame' ? (
                        <>
                          <div
                            style={{
                              width: 300,
                              height: 300,
                              margin: '0 auto',
                              background: '#09090B',
                              borderRadius: 10,
                              border: '1px solid rgba(255,255,255,0.08)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <div
                              style={{
                                position: 'relative',
                                width: 248,
                                height: 248,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <div
                                style={{
                                  width: 212,
                                  height: 212,
                                  borderRadius: 0,
                                  overflow: 'hidden',
                                  background: '#18181D',
                                  border: '1px solid rgba(255,255,255,0.14)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <svg
                                  viewBox="0 0 106 106"
                                  width="212"
                                  height="212"
                                  aria-hidden="true"
                                  style={{ display: 'block', width: '100%', height: '100%' }}
                                >
                                  <defs>
                                    <linearGradient id="adminMobileSampleAvatarBg" x1="0" y1="0" x2="1" y2="1">
                                      <stop offset="0%" stopColor="#27272A" />
                                      <stop offset="100%" stopColor="#141418" />
                                    </linearGradient>
                                  </defs>
                                  <rect width="106" height="106" fill="url(#adminMobileSampleAvatarBg)" />
                                  <circle cx="53" cy="39" r="18" fill="#52525B" />
                                  <path d="M21 96c2-18 15-29 32-29s30 11 32 29H21z" fill="#3F3F46" />
                                </svg>
                              </div>
                              <img
                                src={stripFrameScale(mImageUrl)}
                                alt="Preview khung"
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'contain',
                                  pointerEvents: 'none',
                                  transform: `scale(${mFrameScale})`,
                                }}
                              />
                            </div>
                          </div>

                          <div
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '8px 10px',
                              borderRadius: 8,
                              background: '#121215',
                              border: '1px solid rgba(255,255,255,0.08)',
                            }}
                          >
                            <button
                              type="button"
                              className="btn-table-action"
                              title="Thu nhỏ khung"
                              onClick={() =>
                                setMFrameScale((s) => Math.max(0.7, Number((s - 0.02).toFixed(2))))
                              }
                            >
                              -
                            </button>
                            <input
                              type="range"
                              min={0.7}
                              max={1.8}
                              step={0.01}
                              value={mFrameScale}
                              onChange={(e) => setMFrameScale(Number(e.target.value))}
                              style={{ flex: 1, accentColor: '#FFFFFF' }}
                            />
                            <button
                              type="button"
                              className="btn-table-action"
                              title="Phóng to khung"
                              onClick={() =>
                                setMFrameScale((s) => Math.min(1.8, Number((s + 0.02).toFixed(2))))
                              }
                            >
                              +
                            </button>
                            <span style={{ fontSize: '0.78rem', color: '#FAFAFA', minWidth: 42, textAlign: 'right' }}>
                              {Math.round(mFrameScale * 100)}%
                            </span>
                            <button
                              type="button"
                              className="btn-steam-secondary btn-sm"
                              onClick={() => setMFrameScale(1)}
                            >
                              100%
                            </button>
                          </div>
                        </>
                      ) : isVideoMediaUrl(mImageUrl) ? (
                        <video
                          src={mImageUrl.trim()}
                          className={`admin-cosmetic-preview ${mType}`}
                          style={mType === 'avatar' ? { borderRadius: 0 } : undefined}
                          autoPlay
                          loop
                          muted
                          playsInline
                        />
                      ) : (
                        <img
                          src={mImageUrl.trim()}
                          alt="Preview"
                          className={`admin-cosmetic-preview ${mType}`}
                          style={mType === 'avatar' ? { borderRadius: 0 } : undefined}
                        />
                      )}
                    </div>
                  )}

                  <div className="admin-form-field">
                    <label className="field-label">
                      Giá bán (Gem) <span className="req">*</span>
                    </label>
                    <div className="admin-coin-input-wrap">
                      <Gem size={15} className="admin-coin-icon" />
                      <input
                        type="number"
                        min={0}
                        className="steam-text-input admin-coin-input no-spinner-input"
                        value={mPriceGems}
                        onChange={(e) => setMPriceGems(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                        required
                      />
                    </div>
                  </div>

                  {marketStatus && (
                    <div className={`admin-status-bar ${marketStatus.type}`}>
                      {marketStatus.type === 'success' ? (
                        <CheckCircle2 size={16} />
                      ) : (
                        <AlertCircle size={16} />
                      )}
                      <span>{marketStatus.text}</span>
                    </div>
                  )}

                  <div className="admin-form-footer">
                    <label className="admin-check-toggle">
                      <input
                        type="checkbox"
                        checked={mIsActive}
                        onChange={(e) => setMIsActive(e.target.checked)}
                      />
                      <span>Hiển thị trên Chợ</span>
                    </label>

                    <div className="admin-footer-buttons">
                      {editingMarketId && (
                        <button
                          type="button"
                          className="btn-steam-secondary"
                          onClick={() => resetMarketForm()}
                        >
                          Hủy chỉnh sửa
                        </button>
                      )}
                      <button
                        type="submit"
                        className="btn-steam-primary"
                        disabled={submittingMarket}
                      >
                        {submittingMarket ? (
                          <>
                            <Loader2 size={15} className="spin-icon" />
                            <span>Đang lưu...</span>
                          </>
                        ) : (
                          <>
                            <Check size={16} />
                            <span>{editingMarketId ? 'Cập nhật' : 'Đăng lên Chợ'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>
              </div>

              <div className="admin-list-pane">
                <div className="admin-list-view admin-panel-card">
                  <div className="admin-unified-list-title">
                    <h3>Danh sách Vật phẩm ({filteredMarketItems.length})</h3>
                  </div>

                  <div className="admin-segmented-toggle" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                    {(
                      [
                        { id: 'all', label: 'Tất cả' },
                        { id: 'avatar', label: 'Avatar' },
                        { id: 'frame', label: 'Khung' },
                        { id: 'background', label: 'Nền' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        className={`admin-seg-btn ${marketFilterType === tab.id ? 'active' : ''}`}
                        onClick={() => setMarketFilterType(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="admin-list-filter-bar">
                    <div className="admin-search-field-wrap">
                      <Search size={15} className="search-icon" />
                      <input
                        type="text"
                        placeholder="Tìm theo tên vật phẩm..."
                        value={marketSearch}
                        onChange={(e) => setMarketSearch(e.target.value)}
                        className="steam-text-input"
                      />
                    </div>
                    <div className="admin-list-right-meta">
                      <button
                        type="button"
                        className="btn-steam-secondary"
                        onClick={loadMarketItems}
                        disabled={loadingMarketItems}
                      >
                        <RefreshCw size={14} className={loadingMarketItems ? 'spin-icon' : ''} />
                        <span>Làm mới</span>
                      </button>
                    </div>
                  </div>

                  {loadingMarketItems ? (
                    <div className="admin-list-loading-state">
                      <Loader2 size={28} className="spin-icon" />
                      <p>Đang tải danh sách vật phẩm...</p>
                    </div>
                  ) : filteredMarketItems.length === 0 ? (
                    <div className="admin-list-empty-box">
                      <ShoppingBag size={32} />
                      <h4>Chưa có vật phẩm nào</h4>
                      <p>Thêm vật phẩm mới ở biểu mẫu bên trái.</p>
                    </div>
                  ) : (
                    <div className="admin-game-list admin-scroll-box">
                      {filteredMarketItems.map((item) => (
                        <div
                          key={item.id}
                          className={`admin-voucher-row ${!item.is_active ? 'is-hidden' : ''}`}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                            {item.item_type === 'frame' ? (
                              <div
                                style={{
                                  position: 'relative',
                                  width: 56,
                                  height: 56,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                <div
                                  style={{
                                    width: 48,
                                    height: 48,
                                    background: '#18181D',
                                    border: '1px solid rgba(255,255,255,0.12)',
                                  }}
                                />
                                <img
                                  src={stripFrameScale(item.image_url)}
                                  alt={item.name}
                                  style={{
                                    position: 'absolute',
                                    inset: 0,
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'contain',
                                    pointerEvents: 'none',
                                    transform: `scale(${getFrameScale(item.image_url)})`,
                                  }}
                                />
                              </div>
                            ) : isVideoMediaUrl(item.image_url) ? (
                              <video
                                src={item.image_url}
                                className="admin-cosmetic-row-thumb"
                                autoPlay
                                loop
                                muted
                                playsInline
                              />
                            ) : (
                              <img
                                src={item.image_url}
                                alt={item.name}
                                className="admin-cosmetic-row-thumb"
                              />
                            )}
                            <div className="admin-voucher-main">
                              <span className="admin-game-row-title">{item.name}</span>
                              <div className="admin-voucher-meta">
                                <span>
                                  {item.item_type === 'avatar'
                                    ? 'Avatar'
                                    : item.item_type === 'frame'
                                      ? 'Khung'
                                      : 'Nền'}
                                </span>
                                <span className="admin-voucher-discount">
                                  • {item.price_gems.toLocaleString('vi-VN')} Gem
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="admin-game-row-actions">
                            <button
                              type="button"
                              className={`status-pill-btn ${item.is_active ? 'active' : 'inactive'}`}
                              onClick={() => handleToggleMarketItemActive(item)}
                            >
                              {item.is_active ? 'Hiển thị' : 'Đang ẩn'}
                            </button>
                            <button
                              type="button"
                              className="btn-table-action"
                              title="Chỉnh sửa"
                              onClick={() => handleEditMarketItem(item)}
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              className="btn-table-action danger"
                              title="Xóa vật phẩm"
                              onClick={() => handleDeleteMarketItem(item)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : adminSection === 'fixes' ? (
          <div className="tab-container">
            {/* FIXES SECTION */}
            <header className="admin-page-header">
              <div className="header-title-row">
                <Wrench className="header-icon" size={22} />
                <div>
                  <h2>QUẢN TRỊ FIXES</h2>
                </div>
              </div>

              <div className="admin-header-actions">
                <button
                  type="button"
                  className="btn-header-secondary"
                  onClick={() => onNavigate('fixes')}
                >
                  <ArrowLeft size={15} />
                  <span>Xem Tab Fixes</span>
                </button>
              </div>
            </header>

            <div className="admin-split-layout">
              <div className="admin-form-pane">
                <form onSubmit={handleSubmitForm} className="admin-editor-card">
                  <div className="admin-form-body">
                    <div className="admin-form-field">
                      <label className="field-label">
                        Chọn Game đã upload <span className="req">*</span>
                      </label>
                      <div className="admin-game-picker" ref={fixPickerRef}>
                        <div className="admin-game-picker-input-wrap">
                          <Search size={14} className="admin-game-picker-icon" />
                          <input
                            type="text"
                            className="steam-text-input admin-game-picker-input"
                            placeholder="Tìm theo tên game hoặc App ID..."
                            value={fixGameSearch}
                            onFocus={() => setFixGamePickerOpen(true)}
                            onChange={(e) => {
                              setFixGameSearch(e.target.value);
                              setAppId('');
                              setFixGamePickerOpen(true);
                            }}
                          />
                          {(fixGameSearch || appId) && (
                            <button
                              type="button"
                              className="admin-game-picker-clear"
                              onClick={() => {
                                setFixGameSearch('');
                                setAppId('');
                                setFixGamePickerOpen(true);
                              }}
                              aria-label="Xóa chọn game"
                            >
                              <X size={14} />
                            </button>
                          )}
                        </div>

                        {fixGamePickerOpen && (
                          <div className="admin-game-picker-dropdown">
                            {storeGames
                              .filter((g) => {
                                const q = fixGameSearch.trim().toLowerCase();
                                return !q || g.name.toLowerCase().includes(q) || g.app_id.includes(q);
                              })
                              .slice(0, 25)
                              .map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  className={`admin-game-picker-option ${appId === g.app_id ? 'active' : ''}`}
                                  onClick={() => {
                                    setAppId(g.app_id);
                                    setFixGameSearch(`${g.name} (${g.app_id})`);
                                    setFixGamePickerOpen(false);
                                  }}
                                >
                                  <img
                                    src={g.header_image || getSteamHeaderUrl(g.app_id)}
                                    alt={g.name}
                                    className="admin-game-picker-thumb"
                                  />
                                  <span className="admin-game-picker-name">{g.name}</span>
                                  <span className="admin-game-picker-appid">{g.app_id}</span>
                                </button>
                              ))}
                            {storeGames.filter((g) => {
                              const q = fixGameSearch.trim().toLowerCase();
                              return !q || g.name.toLowerCase().includes(q) || g.app_id.includes(q);
                            }).length === 0 && (
                              <div className="admin-game-picker-empty">Không tìm thấy game đã upload</div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="admin-form-field">
                      <label className="field-label">
                        Link tải file Fix (GitHub raw, định dạng .zip) <span className="req">*</span>
                      </label>
                      <input
                        type="url"
                        className="steam-text-input"
                        placeholder="https://github.com/.../raw/main/fix.zip"
                        value={downloadUrl}
                        onChange={(e) => setDownloadUrl(e.target.value)}
                        required
                      />
                    </div>

                    <div className="admin-form-row">
                      <div className="admin-form-field" style={{ flex: 1 }}>
                        <label className="field-label">
                          Tên file exe của game <span className="req">*</span>
                        </label>
                        <input
                          type="text"
                          className="steam-text-input"
                          placeholder="eldenring.exe"
                          value={exeName}
                          onChange={(e) => setExeName(e.target.value)}
                          required
                        />
                      </div>
                      <div className="admin-form-field" style={{ flex: 1 }}>
                        <label className="field-label">
                          Tên folder game (steamapps\common\...) <span className="req">*</span>
                        </label>
                        <input
                          type="text"
                          className="steam-text-input"
                          placeholder="ELDEN RING"
                          value={folderName}
                          onChange={(e) => setFolderName(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="admin-form-row">
                      <div className="admin-form-field" style={{ flex: 1 }}>
                        <label className="field-label">Build ID yêu cầu (tùy chọn)</label>
                        <input
                          type="text"
                          className="steam-text-input"
                          placeholder="VD: 26123051 (để trống = mọi bản)"
                          value={expectedBuildId}
                          onChange={(e) => setExpectedBuildId(e.target.value)}
                        />
                      </div>
                      <div className="admin-form-field" style={{ flex: 1 }}>
                        <label className="field-label">Ghim Manifest (depot:manifest, tùy chọn)</label>
                        <textarea
                          rows={2}
                          className="steam-text-input"
                          placeholder="VD: 3489701:7363516667356162020"
                          value={pinnedManifestsText}
                          onChange={(e) => setPinnedManifestsText(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="admin-form-field">
                      <label className="field-label">Launch Options Steam (tùy chọn)</label>
                      <input
                        type="text"
                        className="steam-text-input"
                        placeholder="VD: -fileopenlog -dx11 (để trống nếu không cần)"
                        value={fixLaunchOptions}
                        onChange={(e) => setFixLaunchOptions(e.target.value)}
                      />
                    </div>

                    {statusMessage && (
                      <div className={`admin-status-bar ${statusMessage.type}`}>
                        {statusMessage.type === 'success' ? (
                          <CheckCircle2 size={16} />
                        ) : (
                          <AlertCircle size={16} />
                        )}
                        <span>{statusMessage.text}</span>
                      </div>
                    )}

                    <div className="admin-form-footer">
                      <label className="admin-check-toggle">
                        <input
                          type="checkbox"
                          checked={isActive}
                          onChange={(e) => setIsActive(e.target.checked)}
                        />
                        <span>Hiển thị công khai trong mục Fixes</span>
                      </label>

                      <div className="admin-footer-buttons">
                        {editingFixId && (
                          <button
                            type="button"
                            className="btn-steam-secondary"
                            onClick={resetForm}
                          >
                            Hủy chỉnh sửa
                          </button>
                        )}
                        <button
                          type="submit"
                          className="btn-steam-primary"
                          disabled={submitting}
                        >
                          {submitting ? (
                            <>
                              <Loader2 size={15} className="spin-icon" />
                              <span>Đang lưu...</span>
                            </>
                          ) : (
                            <>
                              <Check size={16} />
                              <span>{editingFixId ? 'Cập nhật bản Fix' : 'Xuất bản Fix'}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              </div>

              <div className="admin-list-pane">
                <div className="admin-list-view admin-panel-card">
                  <div className="admin-unified-list-title">
                    <h3>Danh sách bản Fix ({fixes.length})</h3>
                  </div>
                  <div className="admin-list-filter-bar">
                    <div className="admin-search-field-wrap">
                      <Search size={15} className="search-icon" />
                      <input
                        type="text"
                        placeholder="Tìm theo tên game, App ID hoặc tiêu đề..."
                        value={listSearch}
                        onChange={(e) => setListSearch(e.target.value)}
                        className="steam-text-input"
                      />
                    </div>
                    <div className="admin-list-right-meta">
                      <button
                        type="button"
                        className="btn-steam-secondary"
                        onClick={loadFixes}
                        disabled={loadingFixes}
                      >
                        <RefreshCw size={14} className={loadingFixes ? 'spin-icon' : ''} />
                        <span>Làm mới</span>
                      </button>
                      <span className="admin-list-total-count">
                        Tổng số: <strong>{filteredFixes.length}</strong> bản fix
                      </span>
                    </div>
                  </div>

                  {loadingFixes ? (
                    <div className="admin-list-loading-state">
                      <Loader2 size={28} className="spin-icon" />
                      <p>Đang tải danh sách từ Supabase...</p>
                    </div>
                  ) : filteredFixes.length === 0 ? (
                    <div className="admin-list-empty-box">
                      <Wrench size={32} />
                      <h4>Chưa có bản fix nào</h4>
                      <p>Chưa có bản fix nào khớp với bộ lọc hoặc được tạo trong cơ sở dữ liệu.</p>
                    </div>
                  ) : (
                    <div className="admin-fixes-cards admin-scroll-box">
                      {filteredFixes.map((f) => {
                        const matchedGame = storeGames.find((g) => g.app_id === f.app_id);
                        const thumbUrl = matchedGame?.header_image || f.banner_url || getSteamHeaderUrl(f.app_id);
                        const displayName = matchedGame?.name || f.game_name || `App ${f.app_id}`;
                        return (
                          <div key={f.id} className={`admin-fix-row-card ${!f.is_active ? 'inactive' : ''}`}>
                            <img
                              src={thumbUrl}
                              alt={displayName}
                              className="admin-fix-row-thumb"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                              }}
                            />
                            <div className="admin-fix-row-main">
                              <div className="admin-fix-row-top">
                                <span className="admin-fix-row-name">{displayName}</span>
                                <span className="admin-fix-row-appid">App ID: {f.app_id}</span>
                              </div>
                              <div className="admin-fix-row-meta">
                                <span className="admin-fix-chip">Folder: {f.folder_name || '—'}</span>
                                <span className="admin-fix-chip">Exe: {f.exe_name || '—'}</span>
                                {f.expected_build_id && (
                                  <span className="admin-fix-chip">Build: {f.expected_build_id}</span>
                                )}
                                {f.pinned_manifests && Object.keys(f.pinned_manifests).length > 0 && (
                                  <span className="admin-fix-chip">
                                    Pin: {Object.keys(f.pinned_manifests).length} depot
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="admin-fix-row-right">
                              <button
                                type="button"
                                className={`status-pill-btn ${f.is_active ? 'active' : 'hidden'}`}
                                onClick={() => handleToggleActive(f)}
                              >
                                {f.is_active ? 'Hiển thị' : 'Đang ẩn'}
                              </button>
                              <div className="col-actions">
                                <button
                                  type="button"
                                  className="btn-table-action"
                                  title="Mở link tải"
                                  onClick={() => openExternalUrl(f.download_url)}
                                >
                                  <ExternalLink size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-table-action"
                                  title="Chỉnh sửa"
                                  onClick={() => handleEditFix(f)}
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="btn-table-action danger"
                                  title="Xóa bản fix"
                                  onClick={() => handleDeleteFix(f)}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : adminSection === 'gamepass' ? (
          <AdminGamePassSection storeGames={storeGames} />
        ) : adminSection === 'users' ? (
          <AdminUsersSection />
        ) : adminSection === 'hash' ? (
          <AdminHashSection />
        ) : adminSection === 'stats' ? (
          <AdminStatsSection />
        ) : adminSection === 'classification' ? (
          <AdminGameClassificationSection
            storeGames={storeGames}
            onStoreGamesUpdated={() => {
              void loadStoreGames();
              onStoreGamesUpdated?.();
            }}
          />
        ) : adminSection === 'vietnamese' ? (
          <AdminVietnamesePatchesSection
            storeGames={storeGames}
            onUpdated={async () => {
              await loadStoreGames();
              onStoreGamesUpdated?.();
            }}
          />
        ) : adminSection === 'notifications' ? (
          <AdminMaintenanceSection section="notifications" />
        ) : adminSection === 'maintenance' ? (
          <AdminMaintenanceSection section="maintenance" />
        ) : null}
      </div>

      {/* Bulk Upload Modal (2+ App IDs) */}
      {bulkModalOpen && (
        <div
          className="modal-overlay"
          onClick={() => !bulkSubmitting && setBulkModalOpen(false)}
        >
          <div className="bulk-games-modal" onClick={(e) => e.stopPropagation()}>
            <div className="purchase-modal-header">
              <h3>
                Thêm nhiều game ({bulkItems.length})
                {bulkSkippedCount > 0 && (
                  <span style={{ fontSize: '0.78rem', fontWeight: 500, color: '#8E8E93', marginLeft: 8 }}>
                    · Đã bỏ qua {bulkSkippedCount} game đã có
                  </span>
                )}
              </h3>
              <button
                type="button"
                className="purchase-modal-close"
                disabled={bulkSubmitting}
                onClick={() => setBulkModalOpen(false)}
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bulk-games-list">
              {bulkItems.map((item) => (
                <div key={item.app_id} className="bulk-game-row">
                  <img
                    src={item.header_image || getSteamHeaderUrl(item.app_id)}
                    alt={item.name}
                    className="bulk-game-thumb"
                  />

                  <div className="bulk-game-info">
                    <div className="bulk-game-title">{item.name}</div>
                    <div className="bulk-game-appid">
                      App ID: {item.app_id}
                      {item.loading && (
                        <Loader2 size={12} className="spin-icon" style={{ marginLeft: '6px' }} />
                      )}
                    </div>
                  </div>

                  <div className="bulk-game-price-col">
                    {!item.loading && item.price_coins === 0 && (
                      <span
                        className="bulk-free-alert"
                        title="Không tìm được giá hoặc game miễn phí (0 Coin)"
                      >
                        <AlertCircle size={17} />
                      </span>
                    )}

                    <div className="bulk-coin-wrap">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        disabled={item.loading || bulkSubmitting}
                        className="bulk-coin-input"
                        value={item.price_coins}
                        onChange={(e) => {
                          const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                          setBulkItems((prev) =>
                            prev.map((row) =>
                              row.app_id === item.app_id
                                ? { ...row, price_coins: val, is_free: val === 0 }
                                : row
                            )
                          );
                        }}
                      />
                      <span className="bulk-coin-unit">Coin</span>
                    </div>

                    <button
                      type="button"
                      className="bulk-remove-btn"
                      disabled={bulkSubmitting}
                      title="Bỏ khỏi danh sách"
                      onClick={() =>
                        setBulkItems((prev) => prev.filter((row) => row.app_id !== item.app_id))
                      }
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {bulkError && (
              <div className="gate-error-banner" style={{ margin: 0 }}>
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{bulkError}</span>
              </div>
            )}

            <div className="purchase-modal-actions">
              <button
                type="button"
                className="btn-activation-cancel"
                disabled={bulkSubmitting}
                onClick={() => setBulkModalOpen(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn-activation-confirm"
                disabled={
                  bulkSubmitting ||
                  bulkItems.length === 0 ||
                  bulkItems.some((item) => item.loading)
                }
                onClick={handleBulkSaveGames}
              >
                {bulkSubmitting
                  ? 'Đang lưu...'
                  : `Đưa ${bulkItems.length} game lên Cửa Hàng`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
