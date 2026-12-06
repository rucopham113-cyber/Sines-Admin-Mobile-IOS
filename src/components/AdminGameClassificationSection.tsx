import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  SlidersHorizontal,
  Search,
  Loader2,
  Flame,
  TrendingDown,
  RotateCcw,
  Save,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { StoreGame } from '../types';
import { getSteamHeaderUrl } from '../services/api';
import {
  ClassifiedGame,
  GameCommercialStats,
  LIFECYCLE_LABELS,
  PERFORMANCE_LABELS,
  PerformanceTier,
  classifyCatalog,
} from '../services/eventSaleEngine';
import {
  AdminGameDeepAnalytics,
  adminUpdateGameMetricsInSupabase,
  fetchAdminGameDeepAnalyticsFromSupabase,
  fetchGameCommercialStatsFromSupabase,
} from '../services/supabase';
import { SvgBarChart, SvgLineChart } from './AdminCharts';

interface AdminGameClassificationSectionProps {
  storeGames: StoreGame[];
  onStoreGamesUpdated?: () => void;
}

const PAGE_SIZE = 30;

function getRankBadge(item: ClassifiedGame): { letter: 'S' | 'A' | 'B' | 'C' | 'D'; color: string } {
  if (item.policyTier === 'S' || item.performance === 'best_seller') {
    return { letter: 'S', color: '#F59E0B' };
  }
  if (item.policyTier === 'A' || item.performance === 'popular') {
    return { letter: 'A', color: '#4ADE80' };
  }
  if (item.policyTier === 'B' || item.performance === 'normal') {
    return { letter: 'B', color: '#38BDF8' };
  }
  if (item.policyTier === 'C' || item.performance === 'low_demand') {
    return { letter: 'C', color: '#FB923C' };
  }
  return { letter: 'D', color: '#8E8E93' };
}

export const AdminGameClassificationSection: React.FC<AdminGameClassificationSectionProps> = ({
  storeGames,
  onStoreGamesUpdated,
}) => {
  const [statsMap, setStatsMap] = useState<Record<string, GameCommercialStats>>({});
  const [loadingStats, setLoadingStats] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [tierFilter, setTierFilter] = useState<'all' | PerformanceTier>('all');
  const [page, setPage] = useState<number>(1);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);

  const [deepStats, setDeepStats] = useState<AdminGameDeepAnalytics | null>(null);
  const [loadingDeep, setLoadingDeep] = useState<boolean>(false);

  const [viewCountInput, setViewCountInput] = useState<string>('0');
  const [purchaseOffsetInput, setPurchaseOffsetInput] = useState<string>('0');
  const [playtimeOffsetInput, setPlaytimeOffsetInput] = useState<string>('0');
  const [hotScoreInput, setHotScoreInput] = useState<string>('0');
  const [isFeaturedInput, setIsFeaturedInput] = useState<boolean>(false);

  const [saving, setSaving] = useState<boolean>(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadCommercialStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const map = await fetchGameCommercialStatsFromSupabase();
      setStatsMap(map);
    } catch {
      /* ignore */
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void loadCommercialStats();
  }, [loadCommercialStats]);

  const classifiedList: ClassifiedGame[] = useMemo(
    () => classifyCatalog(storeGames, statsMap),
    [storeGames, statsMap]
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classifiedList.filter((item) => {
      if (tierFilter !== 'all' && item.performance !== tierFilter) return false;
      if (!q) return true;
      return item.game.name.toLowerCase().includes(q) || item.game.app_id.includes(q);
    });
  }, [classifiedList, search, tierFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedList = useMemo(
    () => filteredList.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredList, safePage]
  );

  const selectedItem = useMemo(() => {
    if (!selectedAppId) return null;
    return classifiedList.find((c) => c.game.app_id === selectedAppId) || null;
  }, [classifiedList, selectedAppId]);

  const loadDeep = useCallback(async (item: ClassifiedGame) => {
    setLoadingDeep(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetchAdminGameDeepAnalyticsFromSupabase(item.game.app_id);
      setDeepStats(res);
      setViewCountInput(String(res.view_count ?? 0));
      setPurchaseOffsetInput(String(res.manual_purchase_offset ?? 0));
      setPlaytimeOffsetInput(String(res.manual_playtime_hours_offset ?? 0));
      setHotScoreInput(String(res.manual_hot_score ?? 0));
      setIsFeaturedInput(Boolean(res.is_featured));
    } catch {
      setDeepStats(null);
      setViewCountInput(String(item.stats.view_count ?? 0));
      setPurchaseOffsetInput('0');
      setPlaytimeOffsetInput('0');
      setHotScoreInput('0');
      setIsFeaturedInput(Boolean(item.game.is_featured));
    } finally {
      setLoadingDeep(false);
    }
  }, []);

  useEffect(() => {
    if (selectedItem) {
      void loadDeep(selectedItem);
    }
  }, [selectedItem?.game.app_id, loadDeep]);

  const actualViews = deepStats?.actual_views ?? selectedItem?.stats.view_count ?? 0;

  const handleSaveMetrics = async () => {
    if (!selectedItem || saving) return;
    setSaving(true);
    setMsg(null);
    setErr(null);
    try {
      const targetViews = Math.max(0, Math.round(Number(viewCountInput) || 0));
      const manualViewOffset = targetViews - actualViews;
      await adminUpdateGameMetricsInSupabase({
        gameId: selectedItem.game.id,
        manualViewOffset,
        manualPurchaseOffset: Number(purchaseOffsetInput) || 0,
        manualPlaytimeHoursOffset: Number(playtimeOffsetInput) || 0,
        manualHotScore: Number(hotScoreInput) || 0,
        isFeatured: isFeaturedInput,
      });
      setMsg(`Đã cập nhật thông số cho ${selectedItem.game.name}.`);
      await Promise.all([loadCommercialStats(), loadDeep(selectedItem)]);
      onStoreGamesUpdated?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không thể cập nhật thông số.');
    } finally {
      setSaving(false);
    }
  };

  const applyPreset = (mode: 'boost' | 'demote' | 'reset') => {
    if (mode === 'boost') {
      setViewCountInput(String((Number(viewCountInput) || 0) + 500));
      setPurchaseOffsetInput(String((Number(purchaseOffsetInput) || 0) + 25));
      setPlaytimeOffsetInput(String((Number(playtimeOffsetInput) || 0) + 40));
      setHotScoreInput(String((Number(hotScoreInput) || 0) + 50));
      setIsFeaturedInput(true);
    } else if (mode === 'demote') {
      setPurchaseOffsetInput(String((Number(purchaseOffsetInput) || 0) - 10));
      setHotScoreInput(String((Number(hotScoreInput) || 0) - 50));
      setIsFeaturedInput(false);
    } else {
      setViewCountInput(String(actualViews));
      setPurchaseOffsetInput('0');
      setPlaytimeOffsetInput('0');
      setHotScoreInput('0');
      setIsFeaturedInput(false);
    }
  };

  return (
    <div className="tab-container">
      <header className="admin-page-header">
        <div className="header-title-row">
          <SlidersHorizontal className="header-icon" size={22} />
          <div>
            <h2>PHÂN LOẠI &amp; ĐIỀU CHỈNH GAME</h2>
            <p className="header-subtitle">
              Kiểm tra chi tiết chỉ số từng game, biểu đồ hiệu suất và điều chỉnh độ nổi bật (đẩy hot / dìm game)
            </p>
          </div>
        </div>
        <div className="admin-header-actions">
          <button
            type="button"
            className="btn-steam-secondary"
            onClick={loadCommercialStats}
            disabled={loadingStats}
          >
            <RefreshCw size={14} className={loadingStats ? 'spin-icon' : ''} />
            <span>Làm mới chỉ số</span>
          </button>
        </div>
      </header>

      <div className="m-split-aside">
        {/* Left: Game selector */}
        <div className="admin-panel-card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
            <div className="admin-search-field-wrap">
              <Search size={15} className="search-icon" />
              <input
                type="text"
                placeholder="Tìm tên game hoặc App ID..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="steam-text-input"
              />
            </div>
            <select
              className="steam-text-input"
              value={tierFilter}
              onChange={(e) => {
                setTierFilter(e.target.value as 'all' | PerformanceTier);
                setPage(1);
              }}
            >
              <option value="all">Tất cả phân hạng ({classifiedList.length})</option>
              <option value="best_seller">Best Seller</option>
              <option value="popular">Popular</option>
              <option value="normal">Normal</option>
              <option value="low_demand">Low Demand</option>
              <option value="dormant">Dormant</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 580, overflowY: 'auto', paddingRight: 2 }}>
            {paginatedList.map((item) => {
              const isSelected = selectedItem?.game.app_id === item.game.app_id;
              return (
                <button
                  key={item.game.id}
                  type="button"
                  onClick={() => setSelectedAppId(item.game.app_id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 8,
                    textAlign: 'left',
                    cursor: 'pointer',
                    background: isSelected ? 'rgba(255,255,255,0.09)' : '#09090B',
                    border: isSelected
                      ? '1px solid rgba(255,255,255,0.45)'
                      : '1px solid rgba(255,255,255,0.07)',
                    color: '#FAFAFA',
                  }}
                >
                  <img
                    src={item.game.header_image || getSteamHeaderUrl(item.game.app_id)}
                    alt={item.game.name}
                    loading="lazy"
                    style={{ width: 62, height: 30, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.game.name}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: '#8E8E93', marginTop: 4 }}>
                      {PERFORMANCE_LABELS[item.performance]} · Điểm {item.score.toFixed(1)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, fontSize: '0.76rem', color: '#8E8E93' }}>
              <span>Trang {safePage}/{totalPages}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn-steam-secondary"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trước
                </button>
                <button
                  type="button"
                  className="btn-steam-secondary"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Deep analytics + Boost/Demote controls */}
        <div className="admin-panel-card" style={{ padding: 16 }}>
          {!selectedItem ? (
            <div className="admin-list-empty-box">
              <SlidersHorizontal size={28} />
              <h4>Chọn một game để phân tích</h4>
            </div>
          ) : loadingDeep ? (
            <div className="admin-list-loading-state">
              <Loader2 size={24} className="spin-icon" />
              <p>Đang tải chi tiết phân tích game...</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 12 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{selectedItem.game.name}</h3>
                  <div style={{ fontSize: '0.78rem', color: '#8E8E93', marginTop: 3 }}>
                    App ID: {selectedItem.game.app_id} · {LIFECYCLE_LABELS[selectedItem.lifecycle]} · {PERFORMANCE_LABELS[selectedItem.performance]}
                  </div>
                </div>
                {(() => {
                  const rank = getRankBadge(selectedItem);
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <div
                        title={`Phân hạng ${rank.letter}`}
                        style={{
                          width: 42,
                          height: 42,
                          borderRadius: '50%',
                          border: `2px solid ${rank.color}`,
                          background: 'transparent',
                          color: rank.color,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: '1.05rem',
                        }}
                      >
                        {rank.letter}
                      </div>
                      <span style={{ fontSize: '0.76rem', padding: '3px 10px', borderRadius: 999, background: 'rgba(255,255,255,0.08)', color: '#FAFAFA' }}>
                        Score: {selectedItem.score.toFixed(1)}
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* Deep KPI Grid */}
              <div className="m-grid-3">
                <div style={{ padding: 12, borderRadius: 8, background: '#09090B', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: '0.74rem', color: '#8E8E93' }}>Lượt xem (Hiển thị / Thực)</div>
                  <strong style={{ fontSize: '1.1rem' }}>
                    {(deepStats?.view_count ?? selectedItem.stats.view_count).toLocaleString('vi-VN')} / {actualViews.toLocaleString('vi-VN')}
                  </strong>
                </div>
                <div style={{ padding: 12, borderRadius: 8, background: '#09090B', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: '0.74rem', color: '#8E8E93' }}>Lượt mua (Hiển thị / Thực)</div>
                  <strong style={{ fontSize: '1.1rem' }}>
                    {deepStats?.effective_orders ?? selectedItem.stats.total_orders} / {deepStats?.actual_orders ?? selectedItem.stats.total_orders}
                  </strong>
                </div>
                <div style={{ padding: 12, borderRadius: 8, background: '#09090B', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: '0.74rem', color: '#8E8E93' }}>Tỷ lệ chuyển đổi</div>
                  <strong style={{ fontSize: '1.1rem' }}>{deepStats?.conversion_rate ?? 0}%</strong>
                </div>
                <div style={{ padding: 12, borderRadius: 8, background: '#09090B', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: '0.74rem', color: '#8E8E93' }}>Doanh thu Game</div>
                  <strong style={{ fontSize: '1.1rem', color: '#4ade80' }}>
                    {(deepStats?.revenue_coins ?? 0).toLocaleString('vi-VN')} Coin
                  </strong>
                </div>
                <div style={{ padding: 12, borderRadius: 8, background: '#09090B', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: '0.74rem', color: '#8E8E93' }}>Tổng giờ chơi (Hiển thị / Thực)</div>
                  <strong style={{ fontSize: '1.1rem' }}>
                    {deepStats?.effective_playtime_hours ?? 0}h / {deepStats?.actual_playtime_hours ?? 0}h
                  </strong>
                </div>
                <div style={{ padding: 12, borderRadius: 8, background: '#09090B', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div style={{ fontSize: '0.74rem', color: '#8E8E93' }}>Đơn 30 ngày / TB giờ chơi</div>
                  <strong style={{ fontSize: '1.1rem' }}>
                    {deepStats?.recent_orders_30d ?? selectedItem.stats.recent_orders_30d} / {deepStats?.avg_playtime_hours ?? 0}h
                  </strong>
                </div>
              </div>

              {/* Charts */}
              {deepStats && (
                <div className="m-grid-2">
                  <div style={{ padding: 12, borderRadius: 8, background: '#09090B', border: '1px solid rgba(255,255,255,0.08)' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: 8 }}>Lượt mua 30 ngày gần nhất</div>
                    <SvgLineChart
                      data={deepStats.daily_orders_30d.map((d) => ({
                        label: d.label,
                        value: d.orders,
                        sublabel: `Doanh thu: ${d.revenue_coins} Coin`,
                      }))}
                      valueFormatter={(v) => `${v} lượt`}
                      height={165}
                    />
                  </div>
                  <div style={{ padding: 12, borderRadius: 8, background: '#09090B', border: '1px solid rgba(255,255,255,0.08)' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: 8 }}>So sánh với Trung bình Cửa hàng</div>
                    <SvgBarChart
                      data={[
                        {
                          id: 'views',
                          label: 'Lượt xem',
                          value: deepStats.view_count,
                          tooltipLines: [`Game: ${deepStats.view_count}`, `TB Cửa hàng: ${deepStats.catalog_avg_views}`],
                        },
                        {
                          id: 'avg-views',
                          label: 'TB Xem (Shop)',
                          value: deepStats.catalog_avg_views,
                          tooltipLines: [`TB Cửa hàng: ${deepStats.catalog_avg_views}`],
                        },
                        {
                          id: 'orders',
                          label: 'Lượt mua',
                          value: deepStats.effective_orders,
                          tooltipLines: [`Game: ${deepStats.effective_orders}`, `TB Cửa hàng: ${deepStats.catalog_avg_orders}`],
                        },
                        {
                          id: 'avg-orders',
                          label: 'TB Mua (Shop)',
                          value: deepStats.catalog_avg_orders,
                          tooltipLines: [`TB Cửa hàng: ${deepStats.catalog_avg_orders}`],
                        },
                      ]}
                    />
                  </div>
                </div>
              )}

              {/* Boost / Demote Controls */}
              <div style={{ padding: 14, borderRadius: 10, background: '#09090B', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong style={{ fontSize: '0.88rem' }}>Điều chỉnh thông số (Đẩy Hot / Dìm Game)</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn-steam-secondary" onClick={() => applyPreset('boost')}>
                      <Flame size={13} />
                      <span>Đẩy Hot</span>
                    </button>
                    <button type="button" className="btn-steam-secondary" onClick={() => applyPreset('demote')}>
                      <TrendingDown size={13} />
                      <span>Dìm xuống</span>
                    </button>
                    <button type="button" className="btn-steam-secondary" onClick={() => applyPreset('reset')}>
                      <RotateCcw size={13} />
                      <span>Về thực tế</span>
                    </button>
                  </div>
                </div>

                {msg && (
                  <div className="settings-inline-success">
                    <CheckCircle2 size={14} />
                    <span>{msg}</span>
                  </div>
                )}
                {err && (
                  <div className="settings-inline-error">
                    <AlertCircle size={14} />
                    <span>{err}</span>
                  </div>
                )}

                <div className="m-grid-4">
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.75rem', color: '#8E8E93' }}>
                    <span>Lượt xem</span>
                    <input type="number" min={0} className="steam-text-input" value={viewCountInput} onChange={(e) => setViewCountInput(e.target.value)} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.75rem', color: '#8E8E93' }}>
                    <span>Bù trừ lượt mua (+/-)</span>
                    <input type="number" className="steam-text-input" value={purchaseOffsetInput} onChange={(e) => setPurchaseOffsetInput(e.target.value)} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.75rem', color: '#8E8E93' }}>
                    <span>Bù trừ giờ chơi (+/-)</span>
                    <input type="number" className="steam-text-input" value={playtimeOffsetInput} onChange={(e) => setPlaytimeOffsetInput(e.target.value)} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.75rem', color: '#8E8E93' }}>
                    <span>Điểm đẩy Hot (+/-)</span>
                    <input type="number" className="steam-text-input" value={hotScoreInput} onChange={(e) => setHotScoreInput(e.target.value)} />
                  </label>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={isFeaturedInput} onChange={(e) => setIsFeaturedInput(e.target.checked)} />
                    <span>Ghim nổi bật (Featured / Carousel)</span>
                  </label>
                  <button type="button" className="btn-steam-primary" disabled={saving} onClick={handleSaveMetrics}>
                    {saving ? <Loader2 size={14} className="spin-icon" /> : <Save size={14} />}
                    <span>{saving ? 'Đang lưu...' : 'Lưu thông số'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
