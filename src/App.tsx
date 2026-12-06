import { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { LogOut, Minus, Shield, Square, Copy, X } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { AdminTab } from './components/AdminTab';
import { AuthUser, getCurrentAuthUser, onAuthStateChange, signOut } from './services/auth';

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [isMaximized, setIsMaximized] = useState<boolean>(true);

  useEffect(() => {
    let mounted = true;
    getCurrentAuthUser()
      .then((user) => {
        if (mounted) setAuthUser(user);
      })
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });

    const unsubscribe = onAuthStateChange((user) => {
      if (mounted) {
        setAuthUser(user);
        setAuthLoading(false);
      }
    });

    try {
      const win = getCurrentWindow();
      win.isMaximized().then((m) => mounted && setIsMaximized(m)).catch(() => {});
    } catch {
      /* browser fallback */
    }

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    await signOut();
    setAuthUser(null);
  };

  const handleMinimize = async () => {
    try {
      await getCurrentWindow().minimize();
    } catch {
      /* ignore */
    }
  };

  const handleToggleMaximize = async () => {
    try {
      const win = getCurrentWindow();
      await win.toggleMaximize();
      setIsMaximized(await win.isMaximized());
    } catch {
      /* ignore */
    }
  };

  const handleClose = async () => {
    try {
      await getCurrentWindow().close();
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="app-shell">
      <header className="app-titlebar" data-tauri-drag-region>
        <div className="titlebar-left" data-tauri-drag-region>
          <div className="titlebar-brand" data-tauri-drag-region>
            <Shield size={15} style={{ color: '#f59e0b' }} />
            <span className="titlebar-brand-name" data-tauri-drag-region>
              Sines Admin
            </span>
          </div>
        </div>

        <div
          className="titlebar-drag-spacer"
          data-tauri-drag-region
          onDoubleClick={handleToggleMaximize}
        />

        <div className="titlebar-right">
          {authUser && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginRight: 8 }}>
              <span style={{ fontSize: '0.8rem', color: '#A1A1AA' }}>
                @{authUser.username}
              </span>
              <button
                type="button"
                className="titlebar-nav-btn"
                onClick={handleLogout}
                title="Đăng xuất"
              >
                <LogOut size={13} />
                <span>Đăng xuất</span>
              </button>
            </div>
          )}

          <div className="titlebar-win-controls">
            <button
              type="button"
              className="titlebar-win-btn"
              onClick={handleMinimize}
              aria-label="Thu nhỏ"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className="titlebar-win-btn"
              onClick={handleToggleMaximize}
              aria-label={isMaximized ? 'Khôi phục' : 'Phóng to'}
            >
              {isMaximized ? <Copy size={12} /> : <Square size={12} />}
            </button>
            <button
              type="button"
              className="titlebar-win-btn close"
              onClick={handleClose}
              aria-label="Đóng"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      </header>

      <div className="app-shell-body">
        <AuthGate user={authUser} loading={authLoading} onUserChange={setAuthUser}>
          {authUser && authUser.role !== 'admin' ? (
            <div className="empty-state" style={{ margin: 'auto', padding: 32 }}>
              <Shield size={40} style={{ color: '#ef4444' }} />
              <h3>Không có quyền truy cập</h3>
              <p style={{ color: '#8E8E93', fontSize: '0.88rem', maxWidth: 420, textAlign: 'center' }}>
                Tài khoản <strong>@{authUser.username}</strong> không phải Quản trị viên. Vui lòng đăng
                nhập bằng tài khoản Admin.
              </p>
              <button type="button" className="btn-steam-primary" onClick={handleLogout}>
                <LogOut size={14} />
                <span>Đăng xuất</span>
              </button>
            </div>
          ) : (
            <main className="main-viewport">
              <AdminTab
                isAdmin={true}
                username={authUser?.username}
                onLogout={handleLogout}
                onNavigate={() => {}}
              />
            </main>
          )}
        </AuthGate>
      </div>
    </div>
  );
}
