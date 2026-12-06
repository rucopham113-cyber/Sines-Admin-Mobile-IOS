import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  ShieldCheck,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Trash2,
  UploadCloud,
  Plus,
  FileUp,
} from 'lucide-react';
import {
  VaultBinaryHashRow,
  deleteVaultBinaryHashInSupabase,
  fetchVaultBinaryHashesFromSupabase,
  syncVaultBinaryHashesInSupabase,
  toggleVaultBinaryHashActiveInSupabase,
} from '../services/supabase';

interface LocalBinaryHashes {
  launcher_sha256: string | null;
  launcher_path: string | null;
  dll_sha256: string | null;
  dll_path: string | null;
  sinescloud_sha256: string | null;
  sinescloud_path: string | null;
}

const isTauri = () =>
  typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);

export const AdminHashSection: React.FC = () => {
  const [localHashes, setLocalHashes] = useState<LocalBinaryHashes | null>(null);
  const [remoteRows, setRemoteRows] = useState<VaultBinaryHashRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [deactivateOld, setDeactivateOld] = useState<boolean>(true);
  const [labelInput, setLabelInput] = useState<string>('Sines 1.6.0');
  const [manualType, setManualType] = useState<'launcher' | 'dll'>('launcher');
  const [manualHash, setManualHash] = useState<string>('');
  const [manualLabel, setManualLabel] = useState<string>('Sines 1.9.2');
  const [savingManual, setSavingManual] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [localRes, remoteRes] = await Promise.all([
        isTauri() ? invoke<LocalBinaryHashes>('get_local_binary_hashes') : Promise.resolve(null),
        fetchVaultBinaryHashesFromSupabase(),
      ]);
      setLocalHashes(localRes);
      setRemoteRows(remoteRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải dữ liệu hash.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeLauncherRows = useMemo(
    () => remoteRows.filter((r) => r.binary_type === 'launcher' && r.is_active),
    [remoteRows]
  );
  const activeManagerRows = useMemo(
    () => remoteRows.filter((r) => r.binary_type === 'dll' && r.is_active),
    [remoteRows]
  );

  const launcherMatched = Boolean(
    localHashes?.launcher_sha256 &&
      activeLauncherRows.some(
        (r) => r.sha256.toLowerCase() === localHashes.launcher_sha256?.toLowerCase()
      )
  );
  const managerMatched = Boolean(
    localHashes?.dll_sha256 &&
      activeManagerRows.some(
        (r) => r.sha256.toLowerCase() === localHashes.dll_sha256?.toLowerCase()
      )
  );

  const handleCopy = async (key: string, val?: string | null) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      /* ignore */
    }
  };

  const handleSync = async () => {
    if (!localHashes || syncing) return;
    setSyncing(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await syncVaultBinaryHashesInSupabase({
        launcherSha256: localHashes.launcher_sha256,
        dllSha256: localHashes.dll_sha256,
        labelPrefix: labelInput,
        deactivateOthers: deactivateOld,
      });
      setStatusMsg('Đã đồng bộ hash Launcher và SinesManager lên Supabase.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đồng bộ hash.');
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleRow = async (row: VaultBinaryHashRow) => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await toggleVaultBinaryHashActiveInSupabase(row.id, !row.is_active);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái.');
    }
  };

  const handleDeleteRow = async (row: VaultBinaryHashRow) => {
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await deleteVaultBinaryHashInSupabase(row.id);
      setStatusMsg(`Đã xóa bản ghi hash #${row.id}.`);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa bản ghi.');
    }
  };

  const handleManualFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', buf);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      setManualHash(hex);
      if (file.name.toLowerCase().endsWith('.dll')) {
        setManualType('dll');
      } else if (file.name.toLowerCase().endsWith('.exe')) {
        setManualType('launcher');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tính SHA-256 của tệp.');
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingManual) return;
    const cleanHex = manualHash.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(cleanHex)) {
      setErrorMsg('SHA-256 phải gồm đúng 64 ký tự hex (0-9, a-f).');
      return;
    }
    setSavingManual(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      await syncVaultBinaryHashesInSupabase({
        launcherSha256: manualType === 'launcher' ? cleanHex : null,
        dllSha256: manualType === 'dll' ? cleanHex : null,
        labelPrefix: manualLabel.trim() || labelInput.trim() || 'Sines 1.6.0',
        deactivateOthers: deactivateOld,
      });
      setStatusMsg(
        `Đã lưu hash ${manualType === 'launcher' ? 'Launcher' : 'SinesManager'} lên Supabase.`
      );
      setManualHash('');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu hash thủ công.');
    } finally {
      setSavingManual(false);
    }
  };

  const renderCompareCard = (
    title: string,
    localHash: string | null | undefined,
    activeRows: VaultBinaryHashRow[],
    matched: boolean,
    copyId: string
  ) => (
    <div
      className="admin-panel-card"
      style={{
        padding: 16,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <strong style={{ fontSize: '0.92rem', color: '#FAFAFA' }}>{title}</strong>
        <span
          style={{
            fontSize: '0.74rem',
            padding: '2px 8px',
            borderRadius: 999,
            background: matched ? 'rgba(34,197,94,0.16)' : 'rgba(245,158,11,0.18)',
            color: matched ? '#4ade80' : '#fbbf24',
          }}
        >
          {matched ? 'Đã khớp Supabase' : 'Chưa đồng bộ'}
        </span>
      </div>

      <div>
        <div style={{ fontSize: '0.75rem', color: '#8E8E93', marginBottom: 4 }}>
          Hash hiện tại trên máy (SHA-256)
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: '#09090B',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 6,
            padding: '7px 10px',
          }}
        >
          <code
            style={{
              fontSize: '0.74rem',
              color: '#FAFAFA',
              wordBreak: 'break-all',
              flex: 1,
            }}
          >
            {localHash || 'Không tìm thấy tệp cục bộ'}
          </code>
          {localHash && (
            <button
              type="button"
              className="btn-table-action"
              title="Sao chép SHA-256"
              onClick={() => handleCopy(copyId, localHash)}
            >
              {copiedKey === copyId ? <CheckCircle2 size={13} /> : <Copy size={13} />}
            </button>
          )}
        </div>
      </div>

      <div>
        <div style={{ fontSize: '0.75rem', color: '#8E8E93', marginBottom: 4 }}>
          Đang bật trên Supabase ({activeRows.length})
        </div>
        {activeRows.length === 0 ? (
          <div style={{ fontSize: '0.78rem', color: '#8E8E93' }}>Chưa có bản hash nào đang bật.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {activeRows.map((r) => (
              <div
                key={r.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  background: '#09090B',
                  border: '1px solid rgba(255,255,255,0.06)',
                  borderRadius: 6,
                  padding: '5px 8px',
                  fontSize: '0.73rem',
                }}
              >
                <code style={{ color: '#FAFAFA', wordBreak: 'break-all' }}>{r.sha256}</code>
                <span style={{ color: '#8E8E93', flexShrink: 0 }}>{r.label || `#${r.id}`}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="tab-container">
      <header className="admin-page-header">
        <div className="header-title-row">
          <ShieldCheck className="header-icon" size={22} />
          <div>
            <h2>QUẢN LÝ HASH XÁC THỰC</h2>
            <p className="header-subtitle">
              Đối chiếu mã SHA-256 của Launcher &amp; SinesManager hiện tại với bảng xác thực trên Supabase
            </p>
          </div>
        </div>
        <div className="admin-header-actions">
          <button
            type="button"
            className="btn-steam-secondary"
            onClick={loadAll}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {statusMsg && (
        <div className="settings-inline-success" style={{ marginBottom: 12 }}>
          <CheckCircle2 size={14} />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="settings-inline-error" style={{ marginBottom: 12 }}>
          <AlertCircle size={14} />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="admin-list-loading-state">
          <Loader2 size={26} className="spin-icon" />
          <p>Đang tính toán hash cục bộ và tải dữ liệu từ Supabase...</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="m-grid-2">
            {renderCompareCard(
              'Ứng dụng Launcher (Sines.exe)',
              localHashes?.launcher_sha256,
              activeLauncherRows,
              launcherMatched,
              'launcher'
            )}
            {renderCompareCard(
              'Thành phần kích hoạt (SinesManager)',
              localHashes?.dll_sha256,
              activeManagerRows,
              managerMatched,
              'manager'
            )}
          </div>

          <div
            className="admin-panel-card"
            style={{
              padding: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', flex: 1 }}>
              <input
                type="text"
                className="steam-text-input"
                style={{ maxWidth: 220 }}
                placeholder="Nhãn phiên bản (vd: Sines 1.6.0)"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
              />
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.82rem',
                  color: '#FAFAFA',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={deactivateOld}
                  onChange={(e) => setDeactivateOld(e.target.checked)}
                />
                <span>Tắt các bản hash cũ cùng loại khi đồng bộ</span>
              </label>
            </div>

            <button
              type="button"
              className="btn-steam-primary"
              disabled={syncing || (!localHashes?.launcher_sha256 && !localHashes?.dll_sha256)}
              onClick={handleSync}
            >
              {syncing ? (
                <>
                  <Loader2 size={14} className="spin-icon" />
                  <span>Đang đồng bộ...</span>
                </>
              ) : (
                <>
                  <UploadCloud size={15} />
                  <span>Đồng bộ Hash lên Supabase</span>
                </>
              )}
            </button>
          </div>

          <form
            onSubmit={handleManualSubmit}
            className="admin-panel-card"
            style={{
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.9rem', color: '#FAFAFA' }}>
                Thêm / Chỉnh sửa Hash thủ công
              </strong>
              <label
                className="btn-steam-secondary"
                style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <FileUp size={14} />
                <span>Chọn file .exe / .dll để lấy SHA-256</span>
                <input
                  type="file"
                  accept=".exe,.dll"
                  onChange={handleManualFilePick}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                className="steam-text-input"
                style={{ width: 170 }}
                value={manualType}
                onChange={(e) => setManualType(e.target.value === 'dll' ? 'dll' : 'launcher')}
              >
                <option value="launcher">Launcher (Sines.exe)</option>
                <option value="dll">SinesManager.dll</option>
              </select>

              <input
                type="text"
                className="steam-text-input"
                style={{ flex: '1 1 200px', minWidth: 0, fontFamily: 'monospace' }}
                placeholder="Dán chuỗi SHA-256 (64 ký tự hex)..."
                value={manualHash}
                onChange={(e) => setManualHash(e.target.value)}
              />

              <input
                type="text"
                className="steam-text-input"
                style={{ flex: '0 1 170px', minWidth: 120 }}
                placeholder="Nhãn (vd: Sines 1.6.0)"
                value={manualLabel}
                onChange={(e) => setManualLabel(e.target.value)}
              />

              <button
                type="submit"
                className="btn-steam-primary"
                disabled={savingManual || !manualHash.trim()}
              >
                {savingManual ? (
                  <Loader2 size={14} className="spin-icon" />
                ) : (
                  <Plus size={14} />
                )}
                <span>Lưu Hash</span>
              </button>
            </div>
          </form>

          <div className="admin-panel-card" style={{ padding: 16 }}>
            <div className="admin-unified-list-title" style={{ marginBottom: 10 }}>
              <h3>Danh sách Hash trên Supabase ({remoteRows.length})</h3>
            </div>
            {remoteRows.length === 0 ? (
              <div className="admin-list-empty-box">
                <ShieldCheck size={28} />
                <h4>Chưa có bản ghi hash nào</h4>
              </div>
            ) : (
              <div className="m-scroll-x">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto', minWidth: 580 }}>
                {remoteRows.map((row) => (
                  <div
                    key={row.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '60px 100px 1fr 180px 96px 80px',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: '#09090B',
                      border: '1px solid rgba(255,255,255,0.08)',
                      fontSize: '0.78rem',
                      opacity: row.is_active ? 1 : 0.6,
                    }}
                  >
                    <span style={{ color: '#8E8E93' }}>#{row.id}</span>
                    <span
                      style={{
                        padding: '2px 7px',
                        borderRadius: 4,
                        background: 'rgba(255,255,255,0.08)',
                        color: '#FAFAFA',
                        textAlign: 'center',
                        fontSize: '0.72rem',
                      }}
                    >
                      {row.binary_type === 'launcher' ? 'Launcher' : 'Kích hoạt'}
                    </span>
                    <code style={{ color: '#FAFAFA', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.sha256}>
                      {row.sha256}
                    </code>
                    <span style={{ color: '#8E8E93', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.label || ''}>
                      {row.label || '—'}
                    </span>
                    <button
                      type="button"
                      className={`status-pill-btn ${row.is_active ? 'active' : 'hidden'}`}
                      onClick={() => handleToggleRow(row)}
                    >
                      {row.is_active ? 'Đang bật' : 'Đã tắt'}
                    </button>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 4 }}>
                      <button
                        type="button"
                        className="btn-table-action"
                        title="Sao chép SHA-256"
                        onClick={() => handleCopy(`row-${row.id}`, row.sha256)}
                      >
                        {copiedKey === `row-${row.id}` ? <CheckCircle2 size={13} /> : <Copy size={13} />}
                      </button>
                      <button
                        type="button"
                        className="btn-table-action danger"
                        title="Xóa bản ghi"
                        onClick={() => handleDeleteRow(row)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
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
