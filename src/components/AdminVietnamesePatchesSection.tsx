import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Edit2,
  ExternalLink,
  Languages,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { StoreGame } from '../types';
import { getSteamHeaderUrl } from '../services/api';
import {
  openExternalUrl,
  updateStoreGameInSupabase,
  uploadVietnamesePatchFile,
} from '../services/supabase';

interface AdminVietnamesePatchesSectionProps {
  storeGames: StoreGame[];
  onUpdated: () => Promise<void> | void;
}

export const AdminVietnamesePatchesSection: React.FC<AdminVietnamesePatchesSectionProps> = ({
  storeGames,
  onUpdated,
}) => {
  const [gameSearch, setGameSearch] = useState<string>('');
  const [selectedAppId, setSelectedAppId] = useState<string>('');
  const [patchUrl, setPatchUrl] = useState<string>('');
  const [installDir, setInstallDir] = useState<string>('');
  const [executable, setExecutable] = useState<string>('');
  const [launchOptions, setLaunchOptions] = useState<string>('');
  const [uploading, setUploading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedGame = useMemo(
    () => storeGames.find((g) => g.app_id === selectedAppId) || null,
    [storeGames, selectedAppId]
  );

  const filteredCandidates = useMemo(() => {
    const q = gameSearch.trim().toLowerCase();
    const list = q
      ? storeGames.filter(
          (g) => g.name.toLowerCase().includes(q) || g.app_id.toLowerCase().includes(q)
        )
      : storeGames;
    return list.slice(0, 12);
  }, [storeGames, gameSearch]);

  const configuredGames = useMemo(
    () => storeGames.filter((g) => Boolean(g.vietnamese_patch_url?.trim())),
    [storeGames]
  );

  const handleSelectGame = (game: StoreGame) => {
    setSelectedAppId(game.app_id);
    setPatchUrl(game.vietnamese_patch_url || '');
    setInstallDir(game.vietnamese_patch_install_dir || '');
    setExecutable(game.vietnamese_patch_executable || '');
    setLaunchOptions(game.vietnamese_patch_launch_options || '');
    setStatusMsg(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!selectedGame) {
      setStatusMsg({ type: 'error', text: 'Vui lòng chọn game trước khi tải file lên.' });
      return;
    }

    setUploading(true);
    setStatusMsg(null);
    try {
      const publicUrl = await uploadVietnamesePatchFile(selectedGame.app_id, file);
      setPatchUrl(publicUrl);
      setStatusMsg({
        type: 'success',
        text: `Đã tải "${file.name}" lên Supabase Storage. Bấm "Lưu gói Việt hóa" để áp dụng.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMsg({ type: 'error', text: msg });
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGame) {
      setStatusMsg({ type: 'error', text: 'Vui lòng chọn game cần gắn gói Việt hóa.' });
      return;
    }

    const cleanUrl = patchUrl.trim();
    const cleanInstallDir = installDir.trim();
    const cleanExecutable = executable.trim();
    if (cleanUrl && !cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      setStatusMsg({ type: 'error', text: 'Link gói Việt hóa phải bắt đầu bằng http:// hoặc https://.' });
      return;
    }
    if (cleanUrl && (!cleanInstallDir || !cleanExecutable)) {
      setStatusMsg({
        type: 'error',
        text: 'Vui lòng nhập đầy đủ cả installdir và Executable để xác minh thư mục game.',
      });
      return;
    }

    setSaving(true);
    setStatusMsg(null);
    try {
      await updateStoreGameInSupabase(selectedGame.id, {
        vietnamese_patch_url: cleanUrl || null,
        vietnamese_patch_install_dir: cleanUrl ? cleanInstallDir : null,
        vietnamese_patch_executable: cleanUrl ? cleanExecutable : null,
        vietnamese_patch_launch_options: cleanUrl ? (launchOptions.trim() || null) : null,
      });
      await onUpdated();
      setStatusMsg({
        type: 'success',
        text: cleanUrl
          ? `Đã lưu gói Việt hóa cho "${selectedGame.name}".`
          : `Đã gỡ link gói Việt hóa khỏi "${selectedGame.name}".`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMsg({ type: 'error', text: `Lỗi lưu gói Việt hóa: ${msg}` });
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePatch = async (game: StoreGame) => {
    if (!window.confirm(`Xóa link Việt hóa của "${game.name}"?`)) return;
    setStatusMsg(null);
    try {
      await updateStoreGameInSupabase(game.id, {
        vietnamese_patch_url: null,
        vietnamese_patch_install_dir: null,
        vietnamese_patch_executable: null,
        vietnamese_patch_launch_options: null,
      });
      if (selectedAppId === game.app_id) {
        setPatchUrl('');
        setInstallDir('');
        setExecutable('');
        setLaunchOptions('');
      }
      await onUpdated();
      setStatusMsg({ type: 'success', text: `Đã xóa gói Việt hóa của "${game.name}".` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatusMsg({ type: 'error', text: `Lỗi xóa gói Việt hóa: ${msg}` });
    }
  };

  return (
    <div className="tab-container">
      <header className="admin-page-header">
        <div className="header-title-row">
          <Languages className="header-icon" size={22} />
          <div>
            <h2>QUẢN TRỊ VIỆT HÓA</h2>
          </div>
        </div>
      </header>

      <div className="admin-card" style={{ marginBottom: 16 }}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="admin-form-field">
            <label className="field-label">
              1. Chọn game trên Cửa Hàng <span className="req">*</span>
            </label>
            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  opacity: 0.6,
                }}
              />
              <input
                type="text"
                className="steam-text-input"
                style={{ paddingLeft: 34 }}
                placeholder="Tìm theo tên game hoặc Steam App ID..."
                value={gameSearch}
                onChange={(e) => setGameSearch(e.target.value)}
              />
            </div>

            {selectedGame ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  marginTop: 8,
                  padding: '8px 12px',
                  borderRadius: 6,
                  background: 'rgba(102, 192, 244, 0.1)',
                  border: '1px solid rgba(102, 192, 244, 0.3)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <img
                    src={selectedGame.header_image || getSteamHeaderUrl(selectedGame.app_id)}
                    alt={selectedGame.name}
                    style={{ width: 64, height: 30, objectFit: 'cover', borderRadius: 4 }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{selectedGame.name}</div>
                    <div style={{ fontSize: 11, opacity: 0.7 }}>App ID: {selectedGame.app_id}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-steam-secondary"
                  onClick={() => {
                    setSelectedAppId('');
                    setPatchUrl('');
                    setInstallDir('');
                    setExecutable('');
                  }}
                >
                  Đổi game
                </button>
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                  gap: 8,
                  marginTop: 8,
                  maxHeight: 220,
                  overflowY: 'auto',
                }}
              >
                {filteredCandidates.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className="btn-steam-secondary"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      justifyContent: 'flex-start',
                      textAlign: 'left',
                      padding: '6px 10px',
                    }}
                    onClick={() => handleSelectGame(g)}
                  >
                    <img
                      src={g.header_image || getSteamHeaderUrl(g.app_id)}
                      alt={g.name}
                      style={{ width: 44, height: 21, objectFit: 'cover', borderRadius: 3, flexShrink: 0 }}
                    />
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontSize: 12,
                      }}
                    >
                      {g.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="admin-form-field">
            <label className="field-label">2. Upload file (.rar / .zip / .7z) hoặc dán link trực tiếp</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="url"
                className="steam-text-input"
                style={{ flex: 1 }}
                placeholder="https://.../viet-hoa.rar"
                value={patchUrl}
                onChange={(e) => setPatchUrl(e.target.value)}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept=".rar,.zip,.7z"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              <button
                type="button"
                className="btn-steam-secondary"
                disabled={!selectedGame || uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? (
                  <>
                    <Loader2 size={14} className="spin-icon" />
                    <span>Đang tải lên...</span>
                  </>
                ) : (
                  <>
                    <Upload size={14} />
                    <span>Tải file lên (.rar/.zip)</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="m-grid-2">
            <div className="admin-form-field">
              <label className="field-label">
                3. Thư mục game (installdir) <span className="req">*</span>
              </label>
              <input
                type="text"
                className="steam-text-input"
                placeholder="VD: Cuphead hoặc BlackMythWukong"
                value={installDir}
                onChange={(e) => setInstallDir(e.target.value)}
              />
            </div>

            <div className="admin-form-field">
              <label className="field-label">
                4. File thực thi (Executable) <span className="req">*</span>
              </label>
              <input
                type="text"
                className="steam-text-input"
                placeholder="VD: Cuphead.exe hoặc b1\\Binaries\\Win64\\b1-Win64-Shipping.exe"
                value={executable}
                onChange={(e) => setExecutable(e.target.value)}
              />
            </div>
          </div>

          <div className="admin-form-field">
            <label className="field-label">5. Launch Options Steam (tùy chọn)</label>
            <input
              type="text"
              className="steam-text-input"
              placeholder="VD: -fileopenlog (để trống nếu không cần)"
              value={launchOptions}
              onChange={(e) => setLaunchOptions(e.target.value)}
            />
          </div>

          {statusMsg && (
            <div className={`admin-status-bar ${statusMsg.type}`}>
              {statusMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              <span>{statusMsg.text}</span>
            </div>
          )}

          <div className="admin-form-footer" style={{ justifyContent: 'flex-end' }}>
            <button
              type="submit"
              className="btn-steam-primary"
              disabled={!selectedGame || saving || uploading}
            >
              {saving ? (
                <>
                  <Loader2 size={15} className="spin-icon" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Check size={15} />
                  <span>Lưu gói Việt hóa</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <div className="admin-card">
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 12 }}>
          Danh sách game đã gắn gói Việt hóa ({configuredGames.length})
        </div>
        {configuredGames.length === 0 ? (
          <div style={{ fontSize: 13, opacity: 0.7 }}>Chưa có game nào được gắn gói Việt hóa.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {configuredGames.map((g) => (
              <div
                key={g.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '8px 12px',
                  borderRadius: 6,
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                  <img
                    src={g.header_image || getSteamHeaderUrl(g.app_id)}
                    alt={g.name}
                    style={{ width: 64, height: 30, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>
                      {g.name} <span style={{ opacity: 0.55, fontWeight: 400 }}>({g.app_id})</span>
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        opacity: 0.7,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={g.vietnamese_patch_url || ''}
                    >
                      {g.vietnamese_patch_install_dir || '—'} · {g.vietnamese_patch_executable || '—'}
                      {g.vietnamese_patch_launch_options?.trim()
                        ? ` · Launch: ${g.vietnamese_patch_launch_options.trim()}`
                        : ''}{' '}
                      · {g.vietnamese_patch_url}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {g.vietnamese_patch_url && (
                    <button
                      type="button"
                      className="btn-steam-secondary"
                      title="Mở link"
                      onClick={() => openExternalUrl(g.vietnamese_patch_url!)}
                    >
                      <ExternalLink size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-steam-secondary"
                    title="Sửa"
                    onClick={() => handleSelectGame(g)}
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn-steam-secondary"
                    title="Xóa gói Việt hóa"
                    onClick={() => handleRemovePatch(g)}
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
  );
};
