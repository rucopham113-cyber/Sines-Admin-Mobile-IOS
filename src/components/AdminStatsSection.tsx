import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Lock,
  Loader2,
  AlertCircle,
  TrendingUp,
  UserPlus,
  Users,
  Receipt,
  Wallet,
  Terminal,
  ShieldAlert,
} from 'lucide-react';
import {
  AdminDashboardAnalytics,
  fetchAdminDashboardAnalyticsFromSupabase,
  getSupabaseClient,
} from '../services/supabase';
import { SvgBarChart, SvgDonutChart, SvgLineChart } from './AdminCharts';

export const AdminStatsSection: React.FC = () => {
  const [data, setData] = useState<AdminDashboardAnalytics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [newUserScope, setNewUserScope] = useState<'today' | 'month'>('today');
  const [revenueRange, setRevenueRange] = useState<'daily' | 'monthly'>('daily');
  const [signupRange, setSignupRange] = useState<'weekly' | 'monthly'>('weekly');
  const [tableTab, setTableTab] = useState<'transactions' | 'topups' | 'logs' | 'users'>('transactions');
  const [topupFilter, setTopupFilter] = useState<'all' | 'paid' | 'cancelled'>('all');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>('');
  const debounceRef = useRef<number | null>(null);

  const loadAnalytics = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminDashboardAnalyticsFromSupabase();
      setData(res);
      setLastUpdatedAt(new Date().toLocaleTimeString('vi-VN'));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải dữ liệu thống kê. Hãy đảm bảo đã chạy migration 20261129000001_admin_analytics_and_game_boost.sql.'
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics(false);

    const client = getSupabaseClient();
    if (!client) return;

    const scheduleRefresh = () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        void loadAnalytics(true);
      }, 1200);
    };

    const channel = client
      .channel('admin-stats-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'topup_orders' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_owned_games' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_users' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_games' }, scheduleRefresh)
      .subscribe();

    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      void client.removeChannel(channel);
    };
  }, [loadAnalytics]);

  const formatTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('vi-VN');
    } catch {
      return iso;
    }
  };

  return (
    <div className="tab-container">
      <header className="admin-page-header">
        <div className="header-title-row">
          <BarChart3 className="header-icon" size={22} />
          <div>
            <h2>THỐNG KÊ HỆ THỐNG</h2>
            <p className="header-subtitle">
              Theo dõi doanh thu, tăng trưởng người dùng và hoạt động hệ thống theo thời gian thực
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '0.76rem',
              padding: '5px 10px',
              borderRadius: 999,
              background: '#121215',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#FAFAFA',
            }}
          >
            <Lock size={12} />
            <span>Chỉ đọc · Realtime{lastUpdatedAt ? ` (${lastUpdatedAt})` : ''}</span>
          </span>
        </div>
      </header>

      {loading ? (
        <div className="admin-list-loading-state">
          <Loader2 size={28} className="spin-icon" />
          <p>Đang tải dữ liệu thống kê thời gian thực...</p>
        </div>
      ) : error || !data ? (
        <div className="admin-panel-card" style={{ padding: 20 }}>
          <div className="gate-error-banner">
            <AlertCircle size={16} />
            <span>{error || 'Chưa có dữ liệu thống kê.'}</span>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* KPI Cards */}
          <div className="m-grid-3">
            <div className="admin-panel-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.78rem', color: '#8E8E93' }}>Doanh thu tháng này</span>
                <TrendingUp size={16} style={{ color: '#4ade80' }} />
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 700, color: '#FAFAFA' }}>
                {Number(data.kpi.revenue_month_vnd || 0).toLocaleString('vi-VN')}₫
              </div>
              <div style={{ fontSize: '0.76rem', color: '#8E8E93', marginTop: 4 }}>
                Coin tiêu thụ trong tháng: {Number(data.kpi.revenue_month_coins || 0).toLocaleString('vi-VN')} Coin
              </div>
            </div>

            <div className="admin-panel-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.78rem', color: '#8E8E93' }}>
                  User mới ({newUserScope === 'today' ? 'Hôm nay' : 'Tháng này'})
                </span>
                <div style={{ display: 'inline-flex', gap: 4, background: '#09090B', padding: 2, borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)' }}>
                  <button
                    type="button"
                    onClick={() => setNewUserScope('today')}
                    style={{
                      padding: '2px 8px',
                      fontSize: '0.7rem',
                      borderRadius: 4,
                      border: 'none',
                      cursor: 'pointer',
                      background: newUserScope === 'today' ? '#FAFAFA' : 'transparent',
                      color: newUserScope === 'today' ? '#09090B' : '#8E8E93',
                      fontWeight: 600,
                    }}
                  >
                    Hôm nay
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewUserScope('month')}
                    style={{
                      padding: '2px 8px',
                      fontSize: '0.7rem',
                      borderRadius: 4,
                      border: 'none',
                      cursor: 'pointer',
                      background: newUserScope === 'month' ? '#FAFAFA' : 'transparent',
                      color: newUserScope === 'month' ? '#09090B' : '#8E8E93',
                      fontWeight: 600,
                    }}
                  >
                    Tháng
                  </button>
                </div>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 700, color: '#FAFAFA' }}>
                {Number(
                  newUserScope === 'today' ? data.kpi.new_users_today : data.kpi.new_users_month
                ).toLocaleString('vi-VN')}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#8E8E93', marginTop: 4 }}>
                Hôm nay: {data.kpi.new_users_today} · Tháng này: {data.kpi.new_users_month}
              </div>
            </div>

            <div className="admin-panel-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: '0.78rem', color: '#8E8E93' }}>Tổng người dùng</span>
                <Users size={16} style={{ color: '#FAFAFA' }} />
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 700, color: '#FAFAFA' }}>
                {Number(data.kpi.total_users || 0).toLocaleString('vi-VN')}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#8E8E93', marginTop: 4 }}>
                Trả phí: {data.kpi.paid_users} · Miễn phí: {data.kpi.free_users}
              </div>
            </div>
          </div>

          {/* Line Charts Row */}
          <div className="m-grid-2">
            <div className="admin-panel-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.92rem' }}>Biểu đồ Doanh thu</h3>
                  <div style={{ fontSize: '0.74rem', color: '#8E8E93' }}>
                    {revenueRange === 'daily' ? '30 ngày gần nhất' : '12 tháng gần nhất'}
                  </div>
                </div>
                <div style={{ display: 'inline-flex', gap: 4, background: '#09090B', padding: 3, borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)' }}>
                  <button
                    type="button"
                    onClick={() => setRevenueRange('daily')}
                    style={{
                      padding: '3px 9px',
                      fontSize: '0.72rem',
                      borderRadius: 4,
                      border: 'none',
                      cursor: 'pointer',
                      background: revenueRange === 'daily' ? '#FAFAFA' : 'transparent',
                      color: revenueRange === 'daily' ? '#09090B' : '#8E8E93',
                      fontWeight: 600,
                    }}
                  >
                    30 ngày
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevenueRange('monthly')}
                    style={{
                      padding: '3px 9px',
                      fontSize: '0.72rem',
                      borderRadius: 4,
                      border: 'none',
                      cursor: 'pointer',
                      background: revenueRange === 'monthly' ? '#FAFAFA' : 'transparent',
                      color: revenueRange === 'monthly' ? '#09090B' : '#8E8E93',
                      fontWeight: 600,
                    }}
                  >
                    Tháng
                  </button>
                </div>
              </div>
              <SvgLineChart
                data={(revenueRange === 'daily' ? data.revenue_daily_30d : data.revenue_monthly_12m).map((d) => ({
                  label: d.label,
                  value: Number(d.amount_vnd || 0),
                  sublabel: `${d.orders} đơn nạp · ${Number(d.coins_spent || 0).toLocaleString('vi-VN')} Coin tiêu`,
                }))}
                valueFormatter={(v) => `${v.toLocaleString('vi-VN')}₫`}
                accentColor="#4ade80"
              />
            </div>

            <div className="admin-panel-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <UserPlus size={15} />
                    <span>User đăng ký mới</span>
                  </h3>
                  <div style={{ fontSize: '0.74rem', color: '#8E8E93' }}>
                    {signupRange === 'weekly' ? '12 tuần gần nhất' : '12 tháng gần nhất'}
                  </div>
                </div>
                <div style={{ display: 'inline-flex', gap: 4, background: '#09090B', padding: 3, borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)' }}>
                  <button
                    type="button"
                    onClick={() => setSignupRange('weekly')}
                    style={{
                      padding: '3px 9px',
                      fontSize: '0.72rem',
                      borderRadius: 4,
                      border: 'none',
                      cursor: 'pointer',
                      background: signupRange === 'weekly' ? '#FAFAFA' : 'transparent',
                      color: signupRange === 'weekly' ? '#09090B' : '#8E8E93',
                      fontWeight: 600,
                    }}
                  >
                    Tuần
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignupRange('monthly')}
                    style={{
                      padding: '3px 9px',
                      fontSize: '0.72rem',
                      borderRadius: 4,
                      border: 'none',
                      cursor: 'pointer',
                      background: signupRange === 'monthly' ? '#FAFAFA' : 'transparent',
                      color: signupRange === 'monthly' ? '#09090B' : '#8E8E93',
                      fontWeight: 600,
                    }}
                  >
                    Tháng
                  </button>
                </div>
              </div>
              <SvgLineChart
                data={(signupRange === 'weekly' ? data.user_signups_weekly_12w : data.user_signups_monthly_12m).map((d) => ({
                  label: d.label,
                  value: Number(d.count || 0),
                }))}
                valueFormatter={(v) => `${v} user`}
                accentColor="#FAFAFA"
              />
            </div>
          </div>

          {/* Bar Charts + Donut Chart Row */}
          <div className="m-grid-stats-3">
            <div className="admin-panel-card" style={{ padding: 16 }}>
              <h3 style={{ margin: '0 0 10px 0', fontSize: '0.92rem' }}>Top Game tải / chơi nhiều nhất</h3>
              <SvgBarChart
                data={(data.top_games_played || []).map((g) => ({
                  id: g.app_id,
                  label: g.name,
                  value: Number(g.owners || 0),
                  tooltipLines: [
                    `Sở hữu/Tải: ${g.owners}`,
                    `Giờ chơi: ${g.playtime_hours}h`,
                    `Lượt xem: ${g.views}`,
                    `Doanh thu: ${g.revenue_coins} Coin`,
                  ],
                }))}
                valueFormatter={(v) => `${v} lượt`}
                accentColor="#FAFAFA"
              />
            </div>

            <div className="admin-panel-card" style={{ padding: 16 }}>
              <h3 style={{ margin: '0 0 10px 0', fontSize: '0.92rem' }}>Doanh thu theo từng Game</h3>
              <SvgBarChart
                data={(data.top_games_revenue || []).map((g) => ({
                  id: g.app_id,
                  label: g.name,
                  value: Number(g.revenue_coins || 0),
                  tooltipLines: [
                    `Doanh thu: ${g.revenue_coins} Coin`,
                    `Lượt mua: ${g.owners}`,
                    `Giờ chơi: ${g.playtime_hours}h`,
                    `Lượt xem: ${g.views}`,
                  ],
                }))}
                valueFormatter={(v) => `${v} Coin`}
                accentColor="#4ade80"
              />
            </div>

            <div className="admin-panel-card" style={{ padding: 16 }}>
              <h3 style={{ margin: '0 0 14px 0', fontSize: '0.92rem' }}>Tỷ lệ User Free vs Trả phí</h3>
              <SvgDonutChart
                segments={[
                  { label: 'Trả phí', value: Number(data.kpi.paid_users || 0), color: '#FAFAFA' },
                  { label: 'Miễn phí', value: Number(data.kpi.free_users || 0), color: '#52525B' },
                ]}
                centerLabel="Tổng User"
                centerValue={String(data.kpi.total_users || 0)}
              />
            </div>
          </div>

          {/* Read-only Data Tables */}
          <div className="admin-panel-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={tableTab === 'transactions' ? 'btn-steam-primary' : 'btn-steam-secondary'}
                  onClick={() => setTableTab('transactions')}
                >
                  <Receipt size={14} />
                  <span>Giao dịch gần nhất ({data.recent_transactions.length})</span>
                </button>
                <button
                  type="button"
                  className={tableTab === 'topups' ? 'btn-steam-primary' : 'btn-steam-secondary'}
                  onClick={() => setTableTab('topups')}
                >
                  <Wallet size={14} />
                  <span>Nạp ({(data.topup_orders || []).length})</span>
                </button>
                <button
                  type="button"
                  className={tableTab === 'logs' ? 'btn-steam-primary' : 'btn-steam-secondary'}
                  onClick={() => setTableTab('logs')}
                >
                  <Terminal size={14} />
                  <span>Log hệ thống ({data.system_logs.length})</span>
                </button>
                <button
                  type="button"
                  className={tableTab === 'users' ? 'btn-steam-primary' : 'btn-steam-secondary'}
                  onClick={() => setTableTab('users')}
                >
                  <ShieldAlert size={14} />
                  <span>User mới cần kiểm tra ({data.recent_users_review.length})</span>
                </button>
              </div>
              <span style={{ fontSize: '0.74rem', color: '#8E8E93' }}>
                Bảng dữ liệu chỉ đọc — không cho phép chỉnh sửa trực tiếp
              </span>
            </div>

            {tableTab === 'transactions' && (
              <div className="m-scroll-x">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto', minWidth: 620 }}>
                {data.recent_transactions.map((tx) => (
                  <div
                    key={`${tx.kind}-${tx.id}`}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '90px 140px 1fr 120px 100px 150px',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 6,
                      background: '#09090B',
                      border: '1px solid rgba(255,255,255,0.06)',
                      fontSize: '0.78rem',
                    }}
                  >
                    <span style={{ color: '#8E8E93' }}>{tx.kind === 'topup' ? 'Nạp Coin' : 'Mua Game'}</span>
                    <strong style={{ color: '#FAFAFA', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tx.username}</strong>
                    <span style={{ color: '#FAFAFA', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tx.title}</span>
                    <span style={{ color: '#4ade80', fontWeight: 600 }}>{tx.amount_text}</span>
                    <span style={{ color: '#8E8E93' }}>{tx.status}</span>
                    <span style={{ color: '#8E8E93', textAlign: 'right' }}>{formatTime(tx.created_at)}</span>
                  </div>
                ))}
              </div>
              </div>
            )}

            {tableTab === 'topups' && (() => {
              const allTopups = data.topup_orders || [];
              const paidTopups = allTopups.filter((o) => o.status === 'paid');
              const cancelledTopups = allTopups.filter(
                (o) => o.status === 'cancelled' || o.status === 'expired'
              );
              const visibleTopups =
                topupFilter === 'paid'
                  ? paidTopups
                  : topupFilter === 'cancelled'
                    ? cancelledTopups
                    : allTopups;
              const filteredVnd = visibleTopups.reduce(
                (sum, o) => sum + Number(o.amount_vnd || 0),
                0
              );

              const statusBadge = (status: string) => {
                if (status === 'paid') {
                  return { text: 'Thành công', color: '#4ade80', bg: 'rgba(34,197,94,0.16)' };
                }
                if (status === 'cancelled') {
                  return { text: 'Đã hủy', color: '#f87171', bg: 'rgba(239,68,68,0.18)' };
                }
                if (status === 'expired') {
                  return { text: 'Hết hạn', color: '#fbbf24', bg: 'rgba(245,158,11,0.18)' };
                }
                return { text: 'Đang chờ', color: '#8E8E93', bg: 'rgba(255,255,255,0.08)' };
              };

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ display: 'inline-flex', gap: 4, background: '#09090B', padding: 3, borderRadius: 8, border: '1px solid rgba(255,255,255,0.08)' }}>
                      <button
                        type="button"
                        onClick={() => setTopupFilter('all')}
                        style={{
                          padding: '4px 10px',
                          fontSize: '0.75rem',
                          borderRadius: 6,
                          border: 'none',
                          cursor: 'pointer',
                          background: topupFilter === 'all' ? '#FAFAFA' : 'transparent',
                          color: topupFilter === 'all' ? '#09090B' : '#8E8E93',
                          fontWeight: 600,
                        }}
                      >
                        Toàn bộ giao dịch ({allTopups.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTopupFilter('paid')}
                        style={{
                          padding: '4px 10px',
                          fontSize: '0.75rem',
                          borderRadius: 6,
                          border: 'none',
                          cursor: 'pointer',
                          background: topupFilter === 'paid' ? '#FAFAFA' : 'transparent',
                          color: topupFilter === 'paid' ? '#09090B' : '#8E8E93',
                          fontWeight: 600,
                        }}
                      >
                        Giao dịch thành công ({paidTopups.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setTopupFilter('cancelled')}
                        style={{
                          padding: '4px 10px',
                          fontSize: '0.75rem',
                          borderRadius: 6,
                          border: 'none',
                          cursor: 'pointer',
                          background: topupFilter === 'cancelled' ? '#FAFAFA' : 'transparent',
                          color: topupFilter === 'cancelled' ? '#09090B' : '#8E8E93',
                          fontWeight: 600,
                        }}
                      >
                        Giao dịch bị hủy ({cancelledTopups.length})
                      </button>
                    </div>
                    <span style={{ fontSize: '0.78rem', color: '#8E8E93' }}>
                      Tổng giá trị: <strong style={{ color: '#FAFAFA' }}>{filteredVnd.toLocaleString('vi-VN')}₫</strong>
                    </span>
                  </div>

                  {visibleTopups.length === 0 ? (
                    <div style={{ padding: 20, textAlign: 'center', color: '#8E8E93', fontSize: '0.82rem' }}>
                      Chưa có đơn nạp nào trong mục này
                    </div>
                  ) : (
                    <div className="m-scroll-x">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto', minWidth: 620 }}>
                      {visibleTopups.map((o) => {
                        const badge = statusBadge(o.status);
                        return (
                          <div
                            key={o.id}
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '140px 130px 115px 95px 105px 1fr',
                              alignItems: 'center',
                              gap: 10,
                              padding: '8px 10px',
                              borderRadius: 6,
                              background: '#09090B',
                              border: '1px solid rgba(255,255,255,0.06)',
                              fontSize: '0.78rem',
                            }}
                          >
                            <code style={{ color: '#FAFAFA', fontSize: '0.74rem' }}>{o.order_code}</code>
                            <strong style={{ color: '#FAFAFA', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {o.username}
                            </strong>
                            <span style={{ color: '#4ade80', fontWeight: 600 }}>
                              {Number(o.amount_vnd || 0).toLocaleString('vi-VN')}₫
                            </span>
                            <span style={{ color: '#FAFAFA' }}>{o.coins_amount} Coin</span>
                            <span
                              style={{
                                fontSize: '0.72rem',
                                padding: '2px 8px',
                                borderRadius: 999,
                                background: badge.bg,
                                color: badge.color,
                                textAlign: 'center',
                              }}
                            >
                              {badge.text}
                            </span>
                            <span style={{ color: '#8E8E93', textAlign: 'right' }}>
                              {formatTime(o.paid_at || o.created_at)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {tableTab === 'logs' && (
              <div className="m-scroll-x">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto', minWidth: 460 }}>
                {data.system_logs.map((log) => (
                  <div
                    key={log.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '100px 1fr 160px',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 6,
                      background: '#09090B',
                      border: '1px solid rgba(255,255,255,0.06)',
                      fontSize: '0.78rem',
                    }}
                  >
                    <span style={{ color: log.level === 'warn' ? '#fbbf24' : '#8E8E93', textTransform: 'uppercase', fontSize: '0.72rem' }}>
                      {log.category}
                    </span>
                    <span style={{ color: '#FAFAFA' }}>{log.message}</span>
                    <span style={{ color: '#8E8E93', textAlign: 'right' }}>{formatTime(log.created_at)}</span>
                  </div>
                ))}
              </div>
              </div>
            )}

            {tableTab === 'users' && (
              <div className="m-scroll-x">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto', minWidth: 620 }}>
                {data.recent_users_review.map((u) => (
                  <div
                    key={u.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '140px 1fr 110px 90px 100px 150px',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 6,
                      background: '#09090B',
                      border: '1px solid rgba(255,255,255,0.06)',
                      fontSize: '0.78rem',
                    }}
                  >
                    <strong style={{ color: '#FAFAFA', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.username}</strong>
                    <span style={{ color: '#8E8E93', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.email}</span>
                    <span style={{ color: '#FAFAFA' }}>{u.coin_balance} Coin</span>
                    <span style={{ color: '#8E8E93' }}>{u.owned_games_count} game</span>
                    <span style={{ color: u.is_banned ? '#f87171' : '#4ade80' }}>
                      {u.is_banned ? 'Đã khóa' : 'Bình thường'}
                    </span>
                    <span style={{ color: '#8E8E93', textAlign: 'right' }}>{formatTime(u.created_at)}</span>
                  </div>
                ))}
              </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
