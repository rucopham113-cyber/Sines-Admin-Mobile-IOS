import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Đã xảy ra lỗi giao diện không mong muốn.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('React render crash:', error, info.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleOpenLogs = (): void => {
    /* no-op in standalone admin app */
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        style={{
          minHeight: '100vh',
          backgroundColor: '#09090B',
          color: '#FAFAFA',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: '480px',
            width: '100%',
            backgroundColor: '#121215',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '12px',
            padding: '24px',
          }}
        >
          <h2 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 600 }}>
            Giao diện gặp sự cố bất ngờ
          </h2>
          <p style={{ margin: '0 0 16px 0', fontSize: '14px', color: '#8E8E93', lineHeight: 1.5 }}>
            Chi tiết lỗi đã được tự động ghi vào nhật ký hệ thống để hỗ trợ kiểm tra.
          </p>
          <div
            style={{
              backgroundColor: '#09090B',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '8px',
              padding: '10px 12px',
              fontSize: '12px',
              color: '#8E8E93',
              marginBottom: '20px',
              wordBreak: 'break-word',
            }}
          >
            {this.state.errorMessage}
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                backgroundColor: '#FFFFFF',
                color: '#09090B',
                border: 'none',
                borderRadius: '8px',
                padding: '9px 16px',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Tải lại giao diện
            </button>
            <button
              type="button"
              onClick={this.handleOpenLogs}
              style={{
                backgroundColor: 'transparent',
                color: '#FAFAFA',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                borderRadius: '8px',
                padding: '9px 16px',
                fontSize: '13px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Mở thư mục nhật ký
            </button>
          </div>
        </div>
      </div>
    );
  }
}
