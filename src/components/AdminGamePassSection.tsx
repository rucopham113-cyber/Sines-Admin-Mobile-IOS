import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Crown,
  Gamepad2,
  Loader2,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { StoreGame } from '../types';
import {
  AdminGamePassGameRequest,
  AdminGamePassSubscriber,
  AdminUserRow,
  adminGrantUserGamePassInSupabase,
  adminListGamePassGameRequestsFromSupabase,
  adminListGamePassSubscribersFromSupabase,
  adminListUsersFromSupabase,
  adminRevokeUserGamePassInSupabase,
  adminToggleGamePassTrialGameInSupabase,
  adminUpdateGamePassGameRequestInSupabase,
  fetchGamePassTrialAppIdsFromSupabase,
} from '../services/supabase';

interface AdminGamePassSectionProps {
  storeGames: StoreGame[];
}

type AdminSubTab = 'subscribers' | 'trial' | 'requests';

export const AdminGamePassSection: React.FC<AdminGamePassSectionProps> = ({ storeGames }) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('subscribers');
  const [trialAppIds, setTrialAppIds] = useState<string[]>([]);
  const [subscribers, setSubscribers] = useState<AdminGamePassSubscriber[]>([]);
  const [requests, setRequests] = useState<AdminGamePassGameRequest[]>([]);
  const [requestFilter, setRequestFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [loading, setLoading] = useState<boolean>(true);
  const [gameSearch, setGameSearch] = useState<string>('');
  const [subSearch, setSubSearch] = useState<string>('');
  const [busyAppId, setBusyAppId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Manual grant state
  const [userSearch, setUserSearch] = useState<string>('');
  const [userResults, setUserResults] = useState<AdminUserRow[]>([]);
  const [grantUserId, setGrantUserId] = useState<string>('');
  const [grantTier, setGrantTier] = useState<'trial' | 'standard' | 'ultimate'>('standard');
  const [grantDays, setGrantDays] = useState<number>(30);
  const [granting, setGranting] = useState<boolean>(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ids, subs, reqs] = await Promise.all([
        fetchGamePassTrialAppIdsFromSupabase(),
        adminListGamePassSubscribersFromSupabase(),
        adminListGamePassGameRequestsFromSupabase('all'),
      ]);
      setTrialAppIds(ids);
      setSubscribers(subs);
      setRequests(reqs);
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không tải được dữ liệu Sines Pass.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const list = await adminListUsersFromSupabase(userSearch, 15);
        if (!cancelled) setUserResults(list);
      } catch {
        if (!cancelled) setUserResults([]);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [userSearch]);

  const activeSubscribersCount = useMemo(
    () => subscribers.filter((s) => s.is_active).length,
    [subscribers]
  );

  const pendingRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const filteredSubscribers = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter(
      (s) => s.username.toLowerCase().includes(q) || s.tier.toLowerCase().includes(q)
    );
  }, [subscribers, subSearch]);

  const filteredRequests = useMemo(() => {
    if (requestFilter === 'all') return requests;
    return requests.filter((r) => r.status === requestFilter);
  }, [requests, requestFilter]);

  const trialSet = useMemo(() => new Set(trialAppIds), [trialAppIds]);

  const filteredGames = useMemo(() => {
    const q = gameSearch.trim().toLowerCase();
    const list = storeGames.filter(
      (g) => !q || g.name.toLowerCase().includes(q) || g.app_id.includes(q)
    );
    return [...list].sort((a, b) => {
      const aIn = trialSet.has(a.app_id) ? 1 : 0;
      const bIn = trialSet.has(b.app_id) ? 1 : 0;
      if (aIn !== bIn) return bIn - aIn;
      return a.name.localeCompare(b.name, 'vi');
    });
  }, [storeGames, gameSearch, trialSet]);

  const handleUpdateRequestStatus = async (
    req: AdminGamePassGameRequest,
    nextStatus: 'approved' | 'rejected'
  ) => {
    if (busyRequestId) return;
    setBusyRequestId(req.id);
    setStatusMsg(null);
    try {
      await adminUpdateGamePassGameRequestInSupabase(req.id, nextStatus);
      setRequests((prev) =>
        prev.map((item) => (item.id === req.id ? { ...item, status: nextStatus } : item))
      );
      setStatusMsg({
        type: 'success',
        text:
          nextStatus === 'approved'
            ? `Đã duyệt yêu cầu "${req.game_name}" của ${req.username}.`
            : `Đã từ chối yêu cầu "${req.game_name}" của ${req.username}.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể cập nhật yêu cầu.',
      });
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleToggleTrialGame = async (game: StoreGame) => {
    if (busyAppId) return;
    const nextIncluded = !trialSet.has(game.app_id);
    setBusyAppId(game.app_id);
    setStatusMsg(null);
    try {
      await adminToggleGamePassTrialGameInSupabase(game.app_id, nextIncluded);
      setTrialAppIds((prev) =>
        nextIncluded ? [...prev, game.app_id] : prev.filter((id) => id !== game.app_id)
      );
      setStatusMsg({
        type: 'success',
        text: nextIncluded
          ? `Đã thêm "${game.name}" vào gói Sines Pass Trial.`
          : `Đã gỡ "${game.name}" khỏi gói Sines Pass Trial.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể cập nhật game Trial.',
      });
    } finally {
      setBusyAppId(null);
    }
  };

  const handleRevokePass = async (sub: AdminGamePassSubscriber) => {
    if (busyUserId) return;
    setBusyUserId(sub.user_id);
    setStatusMsg(null);
    try {
      await adminRevokeUserGamePassInSupabase(sub.user_id);
      await loadAll();
      setStatusMsg({
        type: 'success',
        text: `Đã thu hồi Sines Pass của ${sub.username} (đồng bộ thu hồi Realtime).`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể thu hồi Sines Pass.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleGrantPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantUserId || granting) return;
    setGranting(true);
    setStatusMsg(null);
    try {
      await adminGrantUserGamePassInSupabase(grantUserId, grantTier, grantDays);
      await loadAll();
      setStatusMsg({
        type: 'success',
        text: `Đã cấp gói ${grantTier.toUpperCase()} (${grantDays} ngày) cho người dùng.`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể cấp Sines Pass.',
      });
    } finally {
      setGranting(false);
    }
  };

  return (
    <div className="tab-container">
      <header className="admin-page-header">
        <div className="header-title-row">
          <Crown className="header-icon" size={22} />
          <div>
            <h2>QUẢN LÝ SINES PASS</h2>
            <p className="header-subtitle">
              Quản lý hội viên, danh sách game Trial và yêu cầu thêm game
            </p>
          </div>
        </div>
        <button
          type="button"
          className="btn-steam-secondary"
          onClick={() => void loadAll()}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
          <span>Tải lại</span>
        </button>
      </header>

      <div className="m-grid-3" style={{ marginBottom: 16 }}>
        <div className="admin-panel-card" style={{ padding: '14px 18px', gap: 4 }}>
          <span style={{ fontSize: '0.75rem', color: '#8E8E93', fontWeight: 600 }}>
            HỘI VIÊN HOẠT ĐỘNG
          </span>
          <strong style={{ fontSize: '1.5rem', color: '#FAFAFA', fontVariantNumeric: 'tabular-nums' }}>
            {activeSubscribersCount}
          </strong>
        </div>
        <div className="admin-panel-card" style={{ padding: '14px 18px', gap: 4 }}>
          <span style={{ fontSize: '0.75rem', color: '#8E8E93', fontWeight: 600 }}>
            GAME GÓI TRIAL
          </span>
          <strong style={{ fontSize: '1.5rem', color: '#FAFAFA', fontVariantNumeric: 'tabular-nums' }}>
            {trialAppIds.length}
          </strong>
        </div>
        <div className="admin-panel-card" style={{ padding: '14px 18px', gap: 4 }}>
          <span style={{ fontSize: '0.75rem', color: '#8E8E93', fontWeight: 600 }}>
            YÊU CẦU CHỜ DUYỆT
          </span>
          <strong style={{ fontSize: '1.5rem', color: '#FAFAFA', fontVariantNumeric: 'tabular-nums' }}>
            {pendingRequestsCount}
          </strong>
        </div>
      </div>

      <div
        style={{
          display: 'inline-flex',
          gap: 6,
          padding: 4,
          borderRadius: 10,
          background: '#121215',
          border: '1px solid rgba(255,255,255,0.09)',
          marginBottom: 16,
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          className="btn-steam-secondary"
          style={{
            border: 'none',
            background: subTab === 'subscribers' ? '#FFFFFF' : 'transparent',
            color: subTab === 'subscribers' ? '#09090B' : '#A1A1AA',
          }}
          onClick={() => setSubTab('subscribers')}
        >
          <Users size={14} />
          <span>Hội viên & Cấp gói ({subscribers.length})</span>
        </button>
        <button
          type="button"
          className="btn-steam-secondary"
          style={{
            border: 'none',
            background: subTab === 'trial' ? '#FFFFFF' : 'transparent',
            color: subTab === 'trial' ? '#09090B' : '#A1A1AA',
          }}
          onClick={() => setSubTab('trial')}
        >
          <Gamepad2 size={14} />
          <span>Game gói Trial ({trialAppIds.length})</span>
        </button>
        <button
          type="button"
          className="btn-steam-secondary"
          style={{
            border: 'none',
            background: subTab === 'requests' ? '#FFFFFF' : 'transparent',
            color: subTab === 'requests' ? '#09090B' : '#A1A1AA',
          }}
          onClick={() => setSubTab('requests')}
        >
          <Send size={14} />
          <span>Yêu cầu thêm game ({pendingRequestsCount})</span>
        </button>
      </div>

      {statusMsg && (
        <div className={`admin-status-bar ${statusMsg.type}`} style={{ marginBottom: 16 }}>
          {statusMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {subTab === 'subscribers' && (
        <div className="m-split-2">
          <div className="admin-panel-card">
            <h3 style={{ margin: 0, fontSize: '0.98rem', color: '#FAFAFA', display: 'flex', alignItems: 'center', gap: 8 }}>
              <UserPlus size={16} />
              <span>Cấp / Gia hạn Sines Pass thủ công</span>
            </h3>
            <form onSubmit={handleGrantPass} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="admin-form-field">
                <label className="field-label">Tìm người dùng</label>
                <input
                  type="text"
                  className="steam-text-input"
                  placeholder="Nhập username hoặc email..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>
              <div className="admin-form-field">
                <label className="field-label">Chọn tài khoản</label>
                <select
                  className="steam-text-input"
                  value={grantUserId}
                  onChange={(e) => setGrantUserId(e.target.value)}
                >
                  <option value="">-- Chọn user ({userResults.length}) --</option>
                  {userResults.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.username} ({u.email})
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
                <div className="admin-form-field">
                  <label className="field-label">Hạng gói</label>
                  <select
                    className="steam-text-input"
                    value={grantTier}
                    onChange={(e) => setGrantTier(e.target.value as 'trial' | 'standard' | 'ultimate')}
                  >
                    <option value="trial">Trial</option>
                    <option value="standard">Standard</option>
                    <option value="ultimate">Ultimate</option>
                  </select>
                </div>
                <div className="admin-form-field">
                  <label className="field-label">Số ngày</label>
                  <input
                    type="number"
                    min={1}
                    className="steam-text-input"
                    value={grantDays}
                    onChange={(e) => setGrantDays(Math.max(1, Number(e.target.value) || 1))}
                  />
                </div>
              </div>
              <button
                type="submit"
                className="btn-steam-primary"
                disabled={!grantUserId || granting}
                style={{ marginTop: 4 }}
              >
                {granting ? 'Đang cấp...' : 'Cấp / Cộng ngày Sines Pass'}
              </button>
            </form>
          </div>

          <div className="admin-panel-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', color: '#FAFAFA' }}>
                Danh sách Hội viên ({filteredSubscribers.length})
              </h3>
              <input
                type="text"
                className="steam-text-input"
                style={{ width: 200 }}
                placeholder="Lọc hội viên..."
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
              />
            </div>

            {filteredSubscribers.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: '#8E8E93', padding: '12px 0' }}>
                Chưa có người dùng nào đăng ký Sines Pass.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 420, overflowY: 'auto' }}>
                {filteredSubscribers.map((sub) => (
                  <div
                    key={sub.user_id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: '#09090B',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: '0.88rem', color: '#FAFAFA' }}>
                          {sub.username}
                        </strong>
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 4,
                            background: sub.is_active ? '#FFFFFF' : 'rgba(255,255,255,0.08)',
                            color: sub.is_active ? '#09090B' : '#8E8E93',
                          }}
                        >
                          {sub.tier.toUpperCase()}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#8E8E93', marginTop: 2 }}>
                        {sub.is_active ? 'Hết hạn: ' : 'Đã hết hạn: '}
                        {new Date(sub.expires_at).toLocaleString('vi-VN')}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn-table-action danger"
                      title="Thu hồi Sines Pass ngay"
                      disabled={busyUserId === sub.user_id}
                      onClick={() => void handleRevokePass(sub)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'trial' && (
        <div className="admin-panel-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', color: '#FAFAFA' }}>
              Chọn game cho gói Sines Pass Trial ({trialAppIds.length} đã chọn)
            </h3>
            <div style={{ position: 'relative', width: 300, maxWidth: '100%' }}>
              <Search
                size={14}
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#8E8E93' }}
              />
              <input
                type="text"
                className="steam-text-input"
                style={{ paddingLeft: 32, width: '100%' }}
                placeholder="Tìm tên game hoặc App ID..."
                value={gameSearch}
                onChange={(e) => setGameSearch(e.target.value)}
              />
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 10,
              maxHeight: 540,
              overflowY: 'auto',
            }}
          >
            {filteredGames.map((g) => {
              const checked = trialSet.has(g.app_id);
              const busy = busyAppId === g.app_id;
              return (
                <button
                  key={g.app_id}
                  type="button"
                  disabled={Boolean(busyAppId)}
                  onClick={() => void handleToggleTrialGame(g)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 11px',
                    borderRadius: 8,
                    background: checked ? 'rgba(255,255,255,0.08)' : '#09090B',
                    border: checked ? '1px solid rgba(255,255,255,0.35)' : '1px solid rgba(255,255,255,0.08)',
                    color: '#FAFAFA',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 4,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: checked ? '#FFFFFF' : 'transparent',
                        color: '#09090B',
                        border: '1px solid rgba(255,255,255,0.3)',
                        flexShrink: 0,
                      }}
                    >
                      {busy ? <Loader2 size={11} className="spin-icon" /> : checked ? <Check size={12} strokeWidth={3} /> : null}
                    </span>
                    {g.header_image && (
                      <img
                        src={g.header_image}
                        alt={g.name}
                        style={{
                          width: 60,
                          height: 28,
                          objectFit: 'cover',
                          borderRadius: 4,
                          flexShrink: 0,
                        }}
                      />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {g.name}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#8E8E93' }}>{g.app_id}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'requests' && (
        <div className="admin-panel-card">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '1rem', color: '#FAFAFA' }}>
              Yêu cầu thêm game vào gói ({filteredRequests.length})
            </h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className="btn-steam-secondary"
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    background: requestFilter === st ? '#FFFFFF' : undefined,
                    color: requestFilter === st ? '#09090B' : undefined,
                  }}
                  onClick={() => setRequestFilter(st)}
                >
                  {st === 'all'
                    ? 'Tất cả'
                    : st === 'pending'
                      ? 'Chờ duyệt'
                      : st === 'approved'
                        ? 'Đã duyệt'
                        : 'Từ chối'}
                </button>
              ))}
            </div>
          </div>

          {filteredRequests.length === 0 ? (
            <div style={{ fontSize: '0.84rem', color: '#8E8E93', padding: '12px 0' }}>
              Không có yêu cầu thêm game nào.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 500, overflowY: 'auto' }}>
              {filteredRequests.map((req) => (
                <div
                  key={req.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 8,
                    background: '#09090B',
                    border: req.is_priority
                      ? '1px solid rgba(255,255,255,0.28)'
                      : '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.9rem', color: '#FAFAFA' }}>
                        {req.game_name}
                      </strong>
                      {req.is_priority && (
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 4,
                            background: '#FFFFFF',
                            color: '#09090B',
                          }}
                        >
                          ƯU TIÊN
                        </span>
                      )}
                      <span style={{ fontSize: '0.76rem', color: '#8E8E93' }}>
                        {req.username} · {req.tier.toUpperCase()}
                        {req.steam_app_id ? ` · AppID ${req.steam_app_id}` : ''}
                      </span>
                    </div>
                    {req.note && (
                      <div style={{ fontSize: '0.78rem', color: '#A1A1AA', marginTop: 4 }}>
                        {req.note}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    {req.status === 'pending' ? (
                      <>
                        <button
                          type="button"
                          className="btn-steam-primary"
                          style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                          disabled={busyRequestId === req.id}
                          onClick={() => void handleUpdateRequestStatus(req, 'approved')}
                        >
                          Duyệt
                        </button>
                        <button
                          type="button"
                          className="btn-table-action danger"
                          style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                          disabled={busyRequestId === req.id}
                          onClick={() => void handleUpdateRequestStatus(req, 'rejected')}
                        >
                          Từ chối
                        </button>
                      </>
                    ) : (
                      <span
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          color: req.status === 'approved' ? '#70c863' : '#FCA5A5',
                        }}
                      >
                        {req.status === 'approved' ? 'Đã duyệt' : 'Từ chối'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
