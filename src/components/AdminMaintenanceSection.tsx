import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Send,
  Trash2,
  Unlock,
} from 'lucide-react';
import { AppMaintenanceSettings, UserNotification } from '../types';
import {
  createNotificationInSupabase,
  deleteNotificationFromSupabase,
  fetchAllNotificationsFromSupabase,
  fetchMaintenanceSettingsFromSupabase,
  updateMaintenanceSettingsInSupabase,
} from '../services/supabase';

interface MaintenanceTemplate {
  key: string;
  label: string;
  title: string;
  message: string;
  eta_text: string;
}

const TEMPLATES: MaintenanceTemplate[] = [
  {
    key: 'maintenance',
    label: 'Bảo trì định kỳ',
    title: 'Hệ thống đang bảo trì định kỳ',
    message:
      'Sines Launcher đang được bảo trì để tối ưu hiệu năng và độ ổn định. Vui lòng quay lại sau ít phút.',
    eta_text: 'Dự kiến hoàn tất trong 30 phút',
  },
  {
    key: 'server_upgrade',
    label: 'Nâng cấp máy chủ',
    title: 'Đang nâng cấp máy chủ',
    message:
      'Chúng tôi đang nâng cấp hạ tầng máy chủ và cơ sở dữ liệu. Một số tính năng sẽ tạm thời gián đoạn.',
    eta_text: 'Dự kiến xong trong 1 giờ',
  },
  {
    key: 'new_version',
    label: 'Cập nhật phiên bản mới',
    title: 'Chuẩn bị phát hành bản cập nhật mới',
    message:
      'Hệ thống đang đồng bộ dữ liệu cho phiên bản mới. Vui lòng giữ nguyên hoặc khởi động lại Launcher khi có thông báo.',
    eta_text: 'Dự kiến xong trong 15 phút',
  },
  {
    key: 'emergency',
    label: 'Khắc phục sự cố khẩn cấp',
    title: 'Đang khắc phục sự cố hệ thống',
    message:
      'Hệ thống tạm khóa để xử lý sự cố kỹ thuật nhằm đảm bảo an toàn tài khoản và dữ liệu của bạn.',
    eta_text: 'Đang xử lý khẩn cấp',
  },
  {
    key: 'custom',
    label: 'Tự soạn thông báo',
    title: 'Thông báo từ Sines',
    message: '',
    eta_text: '',
  },
];

interface AdminMaintenanceSectionProps {
  section: 'maintenance' | 'notifications';
}

export const AdminMaintenanceSection: React.FC<AdminMaintenanceSectionProps> = ({ section }) => {

  // Maintenance state
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [announcementEnabled, setAnnouncementEnabled] = useState(false);
  const [templateKey, setTemplateKey] = useState('maintenance');
  const [title, setTitle] = useState('Hệ thống đang bảo trì định kỳ');
  const [message, setMessage] = useState('');
  const [etaText, setEtaText] = useState('');
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // User notifications state
  const [notifs, setNotifs] = useState<UserNotification[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const [sendingNotif, setSendingNotif] = useState(false);
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifCategory, setNotifCategory] = useState<'info' | 'promo' | 'update' | 'warning'>('info');
  const [notifTargetUserId, setNotifTargetUserId] = useState('');
  const [notifStatus, setNotifStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const applyFromRow = (row: AppMaintenanceSettings) => {
    setIsLocked(Boolean(row.is_locked));
    setAnnouncementEnabled(Boolean(row.announcement_enabled));
    setTemplateKey(row.template_key || 'maintenance');
    setTitle(row.title || '');
    setMessage(row.message || '');
    setEtaText(row.eta_text || '');
  };

  const loadSettings = async () => {
    setLoading(true);
    setStatus(null);
    try {
      const data = await fetchMaintenanceSettingsFromSupabase();
      if (data) applyFromRow(data);
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không tải được cấu hình bảo trì.',
      });
    } finally {
      setLoading(false);
    }
  };

  const loadNotifs = async () => {
    setLoadingNotifs(true);
    try {
      const list = await fetchAllNotificationsFromSupabase();
      setNotifs(list);
    } catch (err) {
      setNotifStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không tải được danh sách thông báo.',
      });
    } finally {
      setLoadingNotifs(false);
    }
  };

  useEffect(() => {
    void loadSettings();
    void loadNotifs();
  }, []);

  const handleSelectTemplate = (tpl: MaintenanceTemplate) => {
    setTemplateKey(tpl.key);
    setTitle(tpl.title);
    if (tpl.key !== 'custom') {
      setMessage(tpl.message);
      setEtaText(tpl.eta_text);
    }
    setStatus(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      setStatus({ type: 'error', text: 'Vui lòng nhập đầy đủ tiêu đề và nội dung thông báo.' });
      return;
    }
    setSaving(true);
    setStatus(null);
    try {
      const updated = await updateMaintenanceSettingsInSupabase({
        is_locked: isLocked,
        announcement_enabled: announcementEnabled,
        template_key: templateKey,
        title: title.trim(),
        message: message.trim(),
        eta_text: etaText.trim() || null,
      });
      applyFromRow(updated);
      setStatus({
        type: 'success',
        text: isLocked
          ? 'Đã bật KHÓA BẢO TRÌ toàn bộ Launcher (Realtime).'
          : announcementEnabled
            ? 'Đã lưu cấu hình và bật banner thông báo.'
            : 'Đã lưu cấu hình (Launcher hoạt động bình thường).',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không lưu được cấu hình bảo trì.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifMessage.trim()) {
      setNotifStatus({ type: 'error', text: 'Vui lòng nhập tiêu đề và nội dung thông báo.' });
      return;
    }
    setSendingNotif(true);
    setNotifStatus(null);
    try {
      const created = await createNotificationInSupabase({
        title: notifTitle,
        message: notifMessage,
        category: notifCategory,
        target_user_id: notifTargetUserId.trim() || null,
      });
      setNotifs((prev) => [created, ...prev]);
      setNotifTitle('');
      setNotifMessage('');
      setNotifTargetUserId('');
      setNotifStatus({ type: 'success', text: 'Đã gửi thông báo Realtime tới người dùng!' });
    } catch (err) {
      setNotifStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể gửi thông báo.',
      });
    } finally {
      setSendingNotif(false);
    }
  };

  const handleDeleteNotif = async (id: string) => {
    try {
      await deleteNotificationFromSupabase(id);
      setNotifs((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      setNotifStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không xóa được thông báo.',
      });
    }
  };

  return (
    <div className="tab-container">
      <header className="admin-page-header">
        <div className="header-title-row">
          {section === 'maintenance' ? <Lock className="header-icon" size={22} /> : <Bell className="header-icon" size={22} />}
          <div>
            <h2>{section === 'maintenance' ? 'KHÓA APP & BẢO TRÌ' : 'GỬI THÔNG BÁO USER'}</h2>
          </div>
        </div>
        <div className="admin-header-actions">
          <button
            type="button"
            className="btn-steam-secondary"
            onClick={() => (section === 'maintenance' ? loadSettings() : loadNotifs())}
            disabled={loading || loadingNotifs}
          >
            <RefreshCw size={14} className={loading || loadingNotifs ? 'spin-icon' : ''} />
            <span>Tải lại</span>
          </button>
        </div>
      </header>

      {section === 'notifications' ? (
        <div className="admin-split-layout">
          <div className="admin-form-pane">
            <form onSubmit={handleSendNotif} className="admin-editor-card admin-voucher-form">
              <div className="admin-form-field">
                <label className="field-label">
                  Tiêu đề thông báo <span className="req">*</span>
                </label>
                <input
                  type="text"
                  className="steam-text-input"
                  value={notifTitle}
                  onChange={(e) => setNotifTitle(e.target.value)}
                  placeholder="VD: Ra mắt phiên bản 1.9.2 / Tặng Giftcode..."
                  required
                />
              </div>

              <div className="m-grid-2">
                <div className="admin-form-field">
                  <label className="field-label">Phân loại</label>
                  <select
                    className="steam-text-input"
                    value={notifCategory}
                    onChange={(e) => setNotifCategory(e.target.value as 'info' | 'promo' | 'update' | 'warning')}
                  >
                    <option value="info">Thông tin</option>
                    <option value="promo">Khuyến mãi / Giftcode</option>
                    <option value="update">Cập nhật</option>
                    <option value="warning">Cảnh báo</option>
                  </select>
                </div>

                <div className="admin-form-field">
                  <label className="field-label">User ID nhận (để trống = tất cả)</label>
                  <input
                    type="text"
                    className="steam-text-input"
                    value={notifTargetUserId}
                    onChange={(e) => setNotifTargetUserId(e.target.value)}
                    placeholder="UUID user hoặc bỏ trống"
                  />
                </div>
              </div>

              <div className="admin-form-field">
                <label className="field-label">
                  Nội dung thông báo <span className="req">*</span>
                </label>
                <textarea
                  rows={4}
                  className="steam-text-input lookup-textarea"
                  value={notifMessage}
                  onChange={(e) => setNotifMessage(e.target.value)}
                  placeholder="Nhập nội dung gửi tới hộp thư chuông thông báo của User..."
                  required
                />
              </div>

              {notifStatus && (
                <div className={`admin-status-bar ${notifStatus.type}`}>
                  {notifStatus.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                  <span>{notifStatus.text}</span>
                </div>
              )}

              <div className="admin-form-footer" style={{ justifyContent: 'flex-end' }}>
                <button type="submit" className="btn-steam-primary" disabled={sendingNotif}>
                  {sendingNotif ? (
                    <>
                      <Loader2 size={15} className="spin-icon" />
                      <span>Đang gửi...</span>
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      <span>Gửi thông báo ngay</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          <div className="admin-list-pane">
            <div className="admin-list-view admin-panel-card">
              <div className="admin-unified-list-title">
                <h3>Thông báo đã gửi ({notifs.length})</h3>
              </div>
              {loadingNotifs ? (
                <div className="admin-list-loading-state">
                  <Loader2 size={28} className="spin-icon" />
                  <p>Đang tải...</p>
                </div>
              ) : notifs.length === 0 ? (
                <div className="admin-list-empty-box">
                  <Bell size={32} />
                  <h4>Chưa có thông báo nào</h4>
                </div>
              ) : (
                <div className="admin-game-list">
                  {notifs.map((n) => (
                    <div key={n.id} className="admin-voucher-row">
                      <div className="admin-voucher-main" style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ color: '#FAFAFA', fontSize: '0.88rem' }}>{n.title}</strong>
                          <span className="admin-fix-row-appid">{n.category}</span>
                          {n.target_user_id ? (
                            <span className="admin-fix-row-appid">User riêng</span>
                          ) : (
                            <span className="admin-fix-row-appid">Toàn hệ thống</span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: '#A1A1AA', whiteSpace: 'pre-wrap' }}>
                          {n.message}
                        </div>
                      </div>
                      <div className="admin-game-row-actions">
                        <button
                          type="button"
                          className="btn-table-action danger"
                          title="Xóa thông báo"
                          onClick={() => handleDeleteNotif(n.id)}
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
      ) : loading ? (
        <div className="admin-list-loading-state">
          <Loader2 size={28} className="spin-icon" />
          <p>Đang tải trạng thái bảo trì...</p>
        </div>
      ) : (
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="m-grid-2">
            <div className="admin-panel-card" style={{ padding: 16, gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <strong style={{ fontSize: '0.94rem', color: '#FAFAFA' }}>Khóa toàn bộ Launcher</strong>
                  <div style={{ fontSize: '0.78rem', color: '#8E8E93', marginTop: 2 }}>
                    Chặn mọi thao tác trên Launcher theo thời gian thực.
                  </div>
                </div>
                <button
                  type="button"
                  className={`status-pill-btn ${isLocked ? 'inactive' : 'active'}`}
                  style={
                    isLocked
                      ? { background: 'rgba(239,68,68,0.18)', color: '#f87171', borderColor: 'rgba(239,68,68,0.4)' }
                      : undefined
                  }
                  onClick={() => setIsLocked((v) => !v)}
                >
                  {isLocked ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Lock size={13} /> Đang khóa
                    </span>
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Unlock size={13} /> Đang mở
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div className="admin-panel-card" style={{ padding: 16, gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <strong style={{ fontSize: '0.94rem', color: '#FAFAFA' }}>Banner thông báo (không khóa)</strong>
                  <div style={{ fontSize: '0.78rem', color: '#8E8E93', marginTop: 2 }}>
                    Hiện thanh thông báo trên đầu Launcher khi app vẫn mở.
                  </div>
                </div>
                <button
                  type="button"
                  className={`status-pill-btn ${announcementEnabled ? 'active' : 'inactive'}`}
                  onClick={() => setAnnouncementEnabled((v) => !v)}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Bell size={13} /> {announcementEnabled ? 'Đang bật' : 'Đang tắt'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          <div className="admin-panel-card" style={{ padding: 16, gap: 14 }}>
            <div className="admin-form-field">
              <label className="field-label">Mẫu thông báo nhanh (Template)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.key}
                    type="button"
                    className={`status-pill-btn ${templateKey === tpl.key ? 'active' : 'inactive'}`}
                    onClick={() => handleSelectTemplate(tpl)}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="m-grid-2">
              <div className="admin-form-field">
                <label className="field-label">
                  Tiêu đề thông báo <span className="req">*</span>
                </label>
                <input
                  type="text"
                  className="steam-text-input"
                  value={title}
                  onChange={(e) => {
                    setTemplateKey('custom');
                    setTitle(e.target.value);
                  }}
                  placeholder="Hệ thống đang bảo trì..."
                  required
                />
              </div>

              <div className="admin-form-field">
                <label className="field-label">Thời gian dự kiến (tuỳ chọn)</label>
                <input
                  type="text"
                  className="steam-text-input"
                  value={etaText}
                  onChange={(e) => setEtaText(e.target.value)}
                  placeholder="VD: Dự kiến hoàn tất lúc 22:00"
                />
              </div>
            </div>

            <div className="admin-form-field">
              <label className="field-label">
                Nội dung thông báo <span className="req">*</span>
              </label>
              <textarea
                rows={3}
                className="steam-text-input lookup-textarea"
                value={message}
                onChange={(e) => {
                  setTemplateKey('custom');
                  setMessage(e.target.value);
                }}
                placeholder="Nhập nội dung thông báo gửi đến người dùng..."
                required
              />
            </div>

            <div
              style={{
                padding: 14,
                borderRadius: 10,
                background: '#09090B',
                border: `1px solid ${isLocked ? 'rgba(239,68,68,0.35)' : 'rgba(255,255,255,0.1)'}`,
              }}
            >
              <div style={{ fontSize: '0.72rem', color: '#8E8E93', textTransform: 'uppercase', marginBottom: 6 }}>
                Xem trước hiển thị ({isLocked ? 'Màn hình khóa bảo trì' : announcementEnabled ? 'Banner thông báo' : 'Đang tắt'})
              </div>
              <div style={{ fontWeight: 700, color: '#FAFAFA', fontSize: '0.96rem', marginBottom: 4 }}>
                {title || 'Tiêu đề thông báo'}
              </div>
              <div style={{ color: '#A1A1AA', fontSize: '0.84rem', lineHeight: 1.5 }}>
                {message || 'Nội dung thông báo...'}
              </div>
              {etaText.trim() && (
                <div style={{ color: '#fbbf24', fontSize: '0.78rem', marginTop: 6 }}>{etaText}</div>
              )}
            </div>

            {status && (
              <div className={`admin-status-bar ${status.type}`}>
                {status.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{status.text}</span>
              </div>
            )}

            <div className="admin-form-footer" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="btn-steam-primary" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 size={15} className="spin-icon" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <Save size={15} />
                    <span>Lưu cấu hình bảo trì</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
