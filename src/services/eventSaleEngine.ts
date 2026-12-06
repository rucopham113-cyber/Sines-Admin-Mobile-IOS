import { StoreGame } from '../types';
import { EventThemeDef } from './eventThemes';

export type LifecycleTier =
  | 'new_release'
  | 'recent_release'
  | 'established'
  | 'back_catalog'
  | 'evergreen';

export type PerformanceTier =
  | 'best_seller'
  | 'popular'
  | 'normal'
  | 'low_demand'
  | 'dormant';

export type SalePolicyTier = 'none' | 'S' | 'A' | 'B' | 'C';

export interface GameCommercialStats {
  app_id: string;
  view_count: number;
  total_orders: number;
  recent_orders_30d: number;
  last_order_at: string | null;
}

export interface ClassifiedGame {
  game: StoreGame;
  ageDays: number;
  stats: GameCommercialStats;
  lifecycle: LifecycleTier;
  performance: PerformanceTier;
  policyTier: SalePolicyTier;
  score: number;
}

export interface EventSaleRule {
  label: string;
  discounts: { S: number; A: number; B: number; C: number };
  minGames: number;
  maxGames: number;
  featuredCount: number;
  defaultHours: number;
}

export interface EventSalePlanItem {
  classified: ClassifiedGame;
  discountPct: number;
  originalPrice: number;
  finalPrice: number;
  isFeaturedPick: boolean;
}

export const LIFECYCLE_LABELS: Record<LifecycleTier, string> = {
  new_release: 'New Release (<30 ngày)',
  recent_release: 'Recent Release (30–90 ngày)',
  established: 'Established (90–365 ngày)',
  back_catalog: 'Back Catalog (>365 ngày)',
  evergreen: 'Evergreen (Lâu năm · Nhu cầu cao)',
};

export const PERFORMANCE_LABELS: Record<PerformanceTier, string> = {
  best_seller: 'Best Seller',
  popular: 'Popular',
  normal: 'Normal',
  low_demand: 'Low Demand',
  dormant: 'Dormant',
};

export const POLICY_TIER_LABELS: Record<SalePolicyTier, string> = {
  none: 'Không sale',
  S: 'Tier S · Premium',
  A: 'Tier A · Standard',
  B: 'Tier B · Promotional',
  C: 'Tier C · Clearance',
};

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

export function parseReleaseAgeDays(
  releaseDate?: string | null,
  _createdAt?: string | null,
  now: Date = new Date()
): number {
  const tryParse = (raw?: string | null): number | null => {
    if (!raw) return null;
    const s = raw.trim();
    if (!s || /coming soon|tba|to be announced|sắp ra mắt/i.test(s)) return null;

    // Vietnamese Steam format: "15 Thg 3, 2023" or "15 Tháng 3, 2023"
    const viMatch = s.match(/(\d{1,2})\s+Th(?:g|áng)\s*(\d{1,2}),?\s*(\d{4})/i);
    if (viMatch) {
      const d = new Date(Number(viMatch[3]), Number(viMatch[2]) - 1, Number(viMatch[1]));
      if (!Number.isNaN(d.getTime())) return d.getTime();
    }

    // "24 Oct, 2024" or "Oct 24, 2024"
    const dmy = s.match(/(\d{1,2})\s+([A-Za-z]+),?\s*(\d{4})/);
    if (dmy && MONTH_MAP[dmy[2].toLowerCase()] !== undefined) {
      const d = new Date(Number(dmy[3]), MONTH_MAP[dmy[2].toLowerCase()], Number(dmy[1]));
      if (!Number.isNaN(d.getTime())) return d.getTime();
    }

    const mdy = s.match(/([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})/);
    if (mdy && MONTH_MAP[mdy[1].toLowerCase()] !== undefined) {
      const d = new Date(Number(mdy[3]), MONTH_MAP[mdy[1].toLowerCase()], Number(mdy[2]));
      if (!Number.isNaN(d.getTime())) return d.getTime();
    }

    // Year-only fallback: "2023"
    if (/^\d{4}$/.test(s)) {
      const d = new Date(Number(s), 6, 1);
      if (!Number.isNaN(d.getTime())) return d.getTime();
    }

    const parsed = Date.parse(s);
    if (!Number.isNaN(parsed)) return parsed;
    return null;
  };

  const ts = tryParse(releaseDate);
  if (ts === null) return 180; // Missing/unparseable release_date -> Established instead of treating import date as release date
  const diffDays = Math.floor((now.getTime() - ts) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

export function classifyCatalog(
  games: StoreGame[],
  statsMap: Record<string, GameCommercialStats>,
  now: Date = new Date()
): ClassifiedGame[] {
  const activePaid = games.filter((g) => g.is_active && !g.is_free && g.price_coins > 0);
  const viewList = activePaid
    .map((g) => statsMap[g.app_id]?.view_count ?? g.view_count ?? 0)
    .sort((a, b) => a - b);
  const orderList = activePaid
    .map((g) => statsMap[g.app_id]?.total_orders ?? 0)
    .sort((a, b) => a - b);

  const percentile = (sorted: number[], p: number): number => {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
    return sorted[idx];
  };

  const p85Orders = Math.max(3, percentile(orderList, 0.85));
  const p60Orders = Math.max(1, percentile(orderList, 0.6));
  const p75Views = Math.max(15, percentile(viewList, 0.75));
  const p35Views = Math.max(4, percentile(viewList, 0.35));

  return games.map((game) => {
    const rawStats = statsMap[game.app_id];
    const stats: GameCommercialStats = {
      app_id: game.app_id,
      view_count: rawStats?.view_count ?? game.view_count ?? 0,
      total_orders: rawStats?.total_orders ?? 0,
      recent_orders_30d: rawStats?.recent_orders_30d ?? 0,
      last_order_at: rawStats?.last_order_at ?? null,
    };

    const ageDays = parseReleaseAgeDays(game.release_date, game.created_at, now);

    // Tầng 2: Hiệu suất thương mại
    let performance: PerformanceTier = 'normal';
    const daysSinceLastOrder = stats.last_order_at
      ? Math.floor((now.getTime() - new Date(stats.last_order_at).getTime()) / (1000 * 60 * 60 * 24))
      : null;

    if (stats.total_orders >= p85Orders || stats.recent_orders_30d >= 4) {
      performance = 'best_seller';
    } else if (
      stats.view_count >= p75Views ||
      stats.total_orders >= p60Orders ||
      stats.recent_orders_30d >= 2
    ) {
      performance = 'popular';
    } else if (
      stats.total_orders === 0 &&
      stats.view_count < p35Views &&
      ageDays >= 60
    ) {
      performance = 'dormant';
    } else if (
      (daysSinceLastOrder !== null && daysSinceLastOrder > 90 && stats.view_count < p35Views) ||
      (stats.total_orders <= 1 && stats.view_count < p35Views)
    ) {
      performance = 'low_demand';
    } else {
      performance = 'normal';
    }

    // Tầng 1: Vòng đời sản phẩm (Evergreen có thể ghi đè Back Catalog)
    let lifecycle: LifecycleTier;
    if (ageDays < 30) {
      lifecycle = 'new_release';
    } else if (ageDays <= 90) {
      lifecycle = 'recent_release';
    } else if (ageDays <= 365) {
      lifecycle = 'established';
    } else if (
      performance === 'best_seller' ||
      (performance === 'popular' && (stats.recent_orders_30d >= 2 || stats.total_orders >= 5))
    ) {
      lifecycle = 'evergreen';
    } else {
      lifecycle = 'back_catalog';
    }

    // Tầng 3: Chính sách sale (kết hợp Tầng 1 + Tầng 2)
    let policyTier: SalePolicyTier = 'A';
    switch (lifecycle) {
      case 'new_release':
        policyTier = 'none';
        break;
      case 'recent_release':
        policyTier =
          performance === 'best_seller' || performance === 'popular' || performance === 'normal'
            ? 'S'
            : 'A';
        break;
      case 'evergreen':
        policyTier = performance === 'best_seller' || performance === 'popular' ? 'S' : 'A';
        break;
      case 'established':
        if (performance === 'best_seller') policyTier = 'S';
        else if (performance === 'popular' || performance === 'normal') policyTier = 'A';
        else if (performance === 'low_demand') policyTier = 'B';
        else policyTier = 'C';
        break;
      case 'back_catalog':
      default:
        if (performance === 'best_seller' || performance === 'popular') policyTier = 'A';
        else if (performance === 'normal') policyTier = 'B';
        else policyTier = 'C';
        break;
    }

    const score =
      stats.recent_orders_30d * 25 +
      stats.total_orders * 10 +
      stats.view_count * 1.5 +
      (game.is_featured ? 30 : 0);

    return {
      game,
      ageDays,
      stats,
      lifecycle,
      performance,
      policyTier,
      score,
    };
  });
}

const MEGA_EVENT_RULES: Record<string, EventSaleRule> = {
  mega_new_year: {
    label: 'New Year Mega Sale',
    discounts: { S: 10, A: 20, B: 30, C: 40 },
    minGames: 100,
    maxGames: 200,
    featuredCount: 10,
    defaultHours: 72,
  },
  mega_lunar_new_year: {
    label: 'Lunar New Year Mega Sale',
    discounts: { S: 10, A: 20, B: 30, C: 40 },
    minGames: 100,
    maxGames: 200,
    featuredCount: 10,
    defaultHours: 72,
  },
  mega_valentine: {
    label: "Valentine's Mega Sale",
    discounts: { S: 10, A: 20, B: 30, C: 40 },
    minGames: 30,
    maxGames: 60,
    featuredCount: 5,
    defaultHours: 48,
  },
  mega_spring: {
    label: 'Spring Gaming Mega Sale',
    discounts: { S: 10, A: 25, B: 35, C: 45 },
    minGames: 100,
    maxGames: 150,
    featuredCount: 10,
    defaultHours: 168,
  },
  mega_liberation: {
    label: 'Liberation & Freedom Sale',
    discounts: { S: 10, A: 25, B: 35, C: 45 },
    minGames: 80,
    maxGames: 120,
    featuredCount: 10,
    defaultHours: 96,
  },
  mega_summer: {
    label: 'Summer Mega Sale',
    discounts: { S: 10, A: 25, B: 35, C: 45 },
    minGames: 150,
    maxGames: 250,
    featuredCount: 15,
    defaultHours: 336,
  },
  mega_national_day: {
    label: 'Vietnam National Day Sale',
    discounts: { S: 10, A: 20, B: 30, C: 40 },
    minGames: 80,
    maxGames: 120,
    featuredCount: 10,
    defaultHours: 48,
  },
  mega_halloween: {
    label: 'Halloween Mega Sale',
    discounts: { S: 10, A: 25, B: 40, C: 50 },
    minGames: 60,
    maxGames: 100,
    featuredCount: 10,
    defaultHours: 72,
  },
  mega_singles_day: {
    label: "Singles' Day Mega Sale",
    discounts: { S: 15, A: 25, B: 35, C: 45 },
    minGames: 100,
    maxGames: 150,
    featuredCount: 10,
    defaultHours: 48,
  },
  mega_black_friday: {
    label: 'Black Friday & Cyber Monday',
    discounts: { S: 15, A: 30, B: 40, C: 50 },
    minGames: 200,
    maxGames: 300,
    featuredCount: 20,
    defaultHours: 96,
  },
  mega_christmas: {
    label: 'Christmas Mega Sale',
    discounts: { S: 15, A: 30, B: 40, C: 50 },
    minGames: 150,
    maxGames: 250,
    featuredCount: 15,
    defaultHours: 240,
  },
  mega_year_end: {
    label: 'Year-End Mega Sale',
    discounts: { S: 10, A: 25, B: 35, C: 45 },
    minGames: 100,
    maxGames: 200,
    featuredCount: 15,
    defaultHours: 48,
  },
};

export function getEventSaleRule(event: EventThemeDef): EventSaleRule {
  if (MEGA_EVENT_RULES[event.id]) {
    return MEGA_EVENT_RULES[event.id];
  }
  if (event.tier === 'festival') {
    return {
      label: 'Festival',
      discounts: { S: 5, A: 15, B: 20, C: 30 },
      minGames: 20,
      maxGames: 50,
      featuredCount: 5,
      defaultHours: 48,
    };
  }
  if (event.tier === 'special_deal') {
    return {
      label: 'Special Deal',
      discounts: { S: 5, A: 10, B: 20, C: 25 },
      minGames: 5,
      maxGames: 20,
      featuredCount: 3,
      defaultHours: 24,
    };
  }
  // Flash Sale variants
  if (
    event.id === 'flash_weekend' ||
    event.id === 'flash_friday_night' ||
    event.id === 'flash_mystery'
  ) {
    return {
      label: 'Weekend Sale',
      discounts: { S: 5, A: 10, B: 15, C: 20 },
      minGames: 10,
      maxGames: 30,
      featuredCount: 5,
      defaultHours: 24,
    };
  }
  if (event.id === 'flash_daily_featured' || event.id === 'flash_first_day') {
    return {
      label: 'Daily Deal',
      discounts: { S: 10, A: 20, B: 30, C: 40 },
      minGames: 1,
      maxGames: 5,
      featuredCount: 1,
      defaultHours: 24,
    };
  }
  if (event.id === 'flash_publisher_spotlight') {
    return {
      label: 'Publisher Spotlight',
      discounts: { S: 5, A: 15, B: 25, C: 35 },
      minGames: 10,
      maxGames: 30,
      featuredCount: 5,
      defaultHours: 48,
    };
  }
  return {
    label: 'Flash Sale',
    discounts: { S: 15, A: 25, B: 40, C: 50 },
    minGames: 5,
    maxGames: 15,
    featuredCount: 3,
    defaultHours: 12,
  };
}

export function generateEventSalePlan(
  event: EventThemeDef,
  classified: ClassifiedGame[],
  targetCount?: number
): EventSalePlanItem[] {
  const rule = getEventSaleRule(event);
  const eligible = classified.filter(
    (c) => c.game.is_active && !c.game.is_free && c.game.price_coins > 0 && c.policyTier !== 'none'
  );

  const desired = targetCount
    ? Math.max(1, targetCount)
    : Math.round((rule.minGames + rule.maxGames) / 2);
  const limit = Math.min(desired, eligible.length);
  if (limit <= 0) return [];

  const buckets: Record<'S' | 'A' | 'B' | 'C', ClassifiedGame[]> = {
    S: eligible.filter((c) => c.policyTier === 'S').sort((a, b) => b.score - a.score),
    A: eligible.filter((c) => c.policyTier === 'A').sort((a, b) => b.score - a.score),
    B: eligible.filter((c) => c.policyTier === 'B').sort((a, b) => b.score - a.score),
    C: eligible.filter((c) => c.policyTier === 'C').sort((a, b) => b.score - a.score),
  };

  // Balanced round-robin selection weighted A -> B -> S -> C
  const order: Array<'A' | 'B' | 'S' | 'C'> = ['A', 'B', 'S', 'C', 'A', 'B'];
  const picked: ClassifiedGame[] = [];
  const usedIds = new Set<string>();
  let cursor = 0;

  while (picked.length < limit) {
    let addedInPass = false;
    for (const tier of order) {
      if (picked.length >= limit) break;
      const list = buckets[tier];
      while (list.length > 0 && usedIds.has(list[0].game.id)) {
        list.shift();
      }
      if (list.length > 0) {
        const next = list.shift()!;
        usedIds.add(next.game.id);
        picked.push(next);
        addedInPass = true;
      }
    }
    cursor++;
    if (!addedInPass || cursor > eligible.length) break;
  }

  // Mark top high-score S/A games as Featured picks
  const featuredIds = new Set(
    [...picked]
      .sort((a, b) => {
        const aTierBoost = a.policyTier === 'S' || a.policyTier === 'A' ? 1000 : 0;
        const bTierBoost = b.policyTier === 'S' || b.policyTier === 'A' ? 1000 : 0;
        return b.score + bTierBoost - (a.score + aTierBoost);
      })
      .slice(0, Math.min(rule.featuredCount, picked.length))
      .map((x) => x.game.id)
  );

  const tierOrder: Record<SalePolicyTier, number> = { S: 0, A: 1, B: 2, C: 3, none: 4 };

  return picked
    .sort((a, b) => {
      const fa = featuredIds.has(a.game.id) ? 0 : 1;
      const fb = featuredIds.has(b.game.id) ? 0 : 1;
      if (fa !== fb) return fa - fb;
      if (tierOrder[a.policyTier] !== tierOrder[b.policyTier]) {
        return tierOrder[a.policyTier] - tierOrder[b.policyTier];
      }
      return b.score - a.score;
    })
    .map((item) => {
      const t = item.policyTier === 'none' ? 'A' : item.policyTier;
      const discountPct = rule.discounts[t];
      const originalPrice = Math.max(0, item.game.price_coins);
      const finalPrice = Math.max(1, Math.round((originalPrice * (100 - discountPct)) / 100));
      return {
        classified: item,
        discountPct,
        originalPrice,
        finalPrice,
        isFeaturedPick: featuredIds.has(item.game.id),
      };
    });
}
