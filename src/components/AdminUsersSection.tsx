import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Search,
  RefreshCw,
  Loader2,
  Ban,
  CheckCircle2,
  Coins,
  Gem,
  Trash2,
  AlertCircle,
  Gamepad2,
} from 'lucide-react';
import {
  AdminUserGameRow,
  AdminUserRow,
  adminGetUserGamesFromSupabase,
  adminListUsersFromSupabase,
  adminRevokeUserGameInSupabase,
  adminSetUserBanInSupabase,
  adminUpdateUserBalanceInSupabase,
} from '../services/supabase';

export const AdminUsersSection: React.FC = () => {
  const [search, setSearch] = useState<string>('');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);
  const [userGames, setUserGames] = useState<AdminUserGameRow[]>([]);
  const [loadingGames, setLoadingGames] = useState<boolean>(false);

  const [coinInput, setCoinInput] = useState<string>('0');
  const [gemInput, setGemInput] = useState<string>('0');
  const [banReason, setBanReason] = useState<string>('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const loadUsers = useCallback(async (q = search) => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminListUsersFromSupabase(q, 100);
      setUsers(list);
      setSelectedUser((prev) => (prev ? list.find((u) => u.id === prev.id) || null : null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách người dùng.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadUsers('');
  }, []);

  const loadGamesForUser = useCallback(async (userId: string) => {
    setLoadingGames(true);
    try {
      const games = await adminGetUserGamesFromSupabase(userId);
      setUserGames(games);
    } catch (err) {
      setUserGames([]);
      setActionErr(err instanceof Error ? err.message : 'Không thể tải thư viện game của người dùng.');
    } finally {
      setLoadingGames(false);
    }
  }, []);

  const handleSelectUser = (user: AdminUserRow) => {
    setSelectedUser(user);
    setCoinInput(String(user.coin_balance ?? 0));
    setGemInput(String(user.gem_balance ?? 0));
    setBanReason(user.ban_reason || '');
    setActionMsg(null);
    setActionErr(null);
    loadGamesForUser(user.id);
  };

  const handleToggleBan = async () => {
    if (!selectedUser || busy) return;
    setBusy(true);
    setActionMsg(null);
    setActionErr(null);
    const nextBanned = !selectedUser.is_banned;
    try {
      await adminSetUserBanInSupabase(selectedUser.id, nextBanned, nextBanned ? banReason : undefined);
      setActionMsg(
        nextBanned
          ? `Đã khóa tài khoản ${selectedUser.username} (người dùng sẽ bị đăng xuất ngay lập tức).`
          : `Đã mở khóa tài khoản ${selectedUser.username}.`
      );
      await loadUsers(search);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái khóa.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBalance = async () => {
    if (!selectedUser || busy) return;
    setBusy(true);
    setActionMsg(null);
    setActionErr(null);
    const nextCoins = Math.max(0, Math.round(Number(coinInput) || 0));
    const nextGems = Math.max(0, Math.round(Number(gemInput) || 0));
    try {
      await adminUpdateUserBalanceInSupabase(selectedUser.id, nextCoins, nextGems);
      setActionMsg('Đã cập nhật số dư (đồng bộ thời gian thực cho người dùng).');
      await loadUsers(search);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Không thể cập nhật số dư.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeGame = async (appId: string, gameName: string) => {
    if (!selectedUser || busy) return;
    setBusy(true);
    setActionMsg(null);
    setActionErr(null);
    try {
      await adminRevokeUserGameInSupabase(selectedUser.id, appId);
      setActionMsg(`Đã thu hồi game "${gameName}" khỏi thư viện của ${selectedUser.username}.`);
      await Promise.all([loadGamesForUser(selectedUser.id), loadUsers(search)]);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Không thể thu hồi game.');
    } finally {
      setBusy(false);
    }
  };

  const totalCount = users.length;
  const bannedCount = users.filter((u) => u.is_banned).length;
  const activeCount = totalCount - bannedCount;

  return (
    <div className="tab-container">
      <header className="admin-page-header">
        <div className="header-title-row">
          <Users className="header-icon" size={22} />
          <div>
            <h2>QUẢN LÝ NGƯỜI DÙNG</h2>
            <p className="header-subtitle">
              Khóa tài khoản thời gian thực, chỉnh sửa số dư Coin/Gem và thu hồi game khỏi thư viện
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span
            style={{
              fontSize: '0.76rem',
              padding: '4px 10px',
              borderRadius: 999,
              background: '#121215',
              border: '1px solid rgba(255,255,255,0.08)',
              color: '#FAFAFA',
            }}
          >
            Tổng: <strong>{totalCount}</strong>
          </span>
          <span
            style={{
              fontSize: '0.76rem',
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(34,197,94,0.12)',
              border: '1px solid rgba(34,197,94,0.25)',
              color: '#4ade80',
            }}
          >
            Hoạt động: <strong>{activeCount}</strong>
          </span>
          <span
            style={{
              fontSize: '0.76rem',
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(239,68,68,0.14)',
              border: '1px solid rgba(239,68,68,0.28)',
              color: '#f87171',
            }}
          >
            Đã khóa: <strong>{bannedCount}</strong>
          </span>
        </div>
      </header>

      <div className="m-split-2">
        {/* Left: User list */}
        <div className="admin-panel-card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#8E8E93',
                }}
              />
              <input
                type="text"
                className="steam-text-input"
                style={{ paddingLeft: 32, width: '100%' }}
                placeholder="Tìm username hoặc email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') loadUsers(search);
                }}
              />
            </div>
            <button
              type="button"
              className="btn-steam-secondary"
              onClick={() => loadUsers(search)}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
              <span>Tìm</span>
            </button>
          </div>

          {error && (
            <div className="gate-error-banner" style={{ marginBottom: 12 }}>
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="admin-list-loading-state">
              <Loader2 size={24} className="spin-icon" />
              <p>Đang tải danh sách người dùng...</p>
            </div>
          ) : users.length === 0 ? (
            <div className="admin-list-empty-box">
              <Users size={28} />
              <h4>Không tìm thấy người dùng</h4>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 540, overflowY: 'auto' }}>
              {users.map((u) => {
                const isSelected = selectedUser?.id === u.id;
                const initial = (u.username || u.email || '?').charAt(0).toUpperCase();
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleSelectUser(u)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: isSelected
                        ? '1px solid rgba(255,255,255,0.45)'
                        : '1px solid rgba(255,255,255,0.08)',
                      background: isSelected ? 'rgba(255,255,255,0.08)' : '#09090B',
                      color: '#FAFAFA',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: '50%',
                          background: u.is_banned
                            ? 'rgba(239,68,68,0.18)'
                            : 'rgba(255,255,255,0.09)',
                          border: '1px solid rgba(255,255,255,0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '0.85rem',
                          color: u.is_banned ? '#f87171' : '#FAFAFA',
                          flexShrink: 0,
                        }}
                      >
                        {initial}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong style={{ fontSize: '0.9rem' }}>{u.username}</strong>
                          {u.role === 'admin' && (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: 'rgba(255,255,255,0.14)',
                              }}
                            >
                              ADMIN
                            </span>
                          )}
                          {u.is_banned && (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: 'rgba(239,68,68,0.2)',
                                color: '#f87171',
                              }}
                            >
                              ĐÃ KHÓA
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#8E8E93', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {u.email}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', fontSize: '0.78rem', color: '#8E8E93', flexShrink: 0 }}>
                      <div style={{ color: '#FAFAFA', fontWeight: 500 }}>
                        {u.coin_balance.toLocaleString('vi-VN')} Coin · {u.gem_balance.toLocaleString('vi-VN')} Gem
                      </div>
                      <div>{u.owned_games_count} game</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: User detail & actions */}
        <div className="admin-panel-card" style={{ padding: 16 }}>
          {!selectedUser ? (
            <div className="admin-list-empty-box">
              <Users size={28} />
              <h4>Chọn một người dùng</h4>
              <p>Chọn tài khoản ở danh sách bên trái để khóa, chỉnh số dư hoặc thu hồi game.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{selectedUser.username}</h3>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: selectedUser.is_banned
                        ? 'rgba(239,68,68,0.2)'
                        : 'rgba(34,197,94,0.18)',
                      color: selectedUser.is_banned ? '#f87171' : '#4ade80',
                    }}
                  >
                    {selectedUser.is_banned ? 'Đang bị khóa' : 'Đang hoạt động'}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#8E8E93', marginTop: 4 }}>
                  {selectedUser.email}
                </div>
              </div>

              {actionMsg && (
                <div className="settings-inline-success">
                  <CheckCircle2 size={14} />
                  <span>{actionMsg}</span>
                </div>
              )}
              {actionErr && (
                <div className="settings-inline-error">
                  <AlertCircle size={14} />
                  <span>{actionErr}</span>
                </div>
              )}

              {/* Balance editor */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#FAFAFA' }}>
                  Chỉnh sửa số dư (Cập nhật thời gian thực)
                </div>
                <div className="m-user-action-grid">
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8rem' }}>
                    <Coins size={14} />
                    <input
                      type="number"
                      min={0}
                      className="steam-text-input"
                      style={{ width: '100%' }}
                      value={coinInput}
                      onChange={(e) => setCoinInput(e.target.value)}
                    />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8rem' }}>
                    <Gem size={14} />
                    <input
                      type="number"
                      min={0}
                      className="steam-text-input"
                      style={{ width: '100%' }}
                      value={gemInput}
                      onChange={(e) => setGemInput(e.target.value)}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn-steam-primary"
                    disabled={busy}
                    onClick={handleSaveBalance}
                  >
                    Lưu số dư
                  </button>
                </div>
              </div>

              {/* Ban / Unban */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#FAFAFA' }}>
                  Khóa tài khoản (Force Logout tức thì)
                </div>
                <input
                  type="text"
                  className="steam-text-input"
                  placeholder="Lý do khóa (tùy chọn)..."
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  disabled={selectedUser.is_banned}
                />
                <button
                  type="button"
                  className={selectedUser.is_banned ? 'btn-steam-secondary' : 'settings-danger-btn'}
                  disabled={busy}
                  onClick={handleToggleBan}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                >
                  <Ban size={14} />
                  <span>{selectedUser.is_banned ? 'Mở khóa tài khoản' : 'Khóa & Đăng xuất ngay'}</span>
                </button>
              </div>

              {/* Owned games revocation */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#FAFAFA' }}>
                  Thư viện game ({userGames.length})
                </div>
                {loadingGames ? (
                  <div style={{ fontSize: '0.8rem', color: '#8E8E93' }}>Đang tải thư viện...</div>
                ) : userGames.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: '#8E8E93' }}>Người dùng chưa sở hữu game nào.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                    {userGames.map((g) => (
                      <div
                        key={g.app_id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '6px 10px',
                          borderRadius: 6,
                          background: '#09090B',
                          border: '1px solid rgba(255,255,255,0.08)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <Gamepad2 size={14} style={{ color: '#8E8E93', flexShrink: 0 }} />
                          <span style={{ fontSize: '0.82rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {g.name} ({g.app_id})
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn-table-action danger"
                          disabled={busy}
                          title="Thu hồi game khỏi thư viện"
                          onClick={() => handleRevokeGame(g.app_id, g.name)}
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
        </div>
      </div>
    </div>
  );
};
