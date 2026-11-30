import CryptoJS from 'crypto-js';

// Khóa bí mật chia sẻ với Backend (Được mã hóa làm rối luồng thông qua Obfuscator)
const CLIENT_SECRET_KEY = "NghiQuyetTW2026_SecureHMAC_AntiTamper_Key99#";

/**
 * Tạo chữ ký toàn vẹn HMAC-SHA256 cho payload nộp bài thi
 * @param payload Object dữ liệu nộp bài (vd: { answers: { "1": "A" } })
 * @returns { signature: string, timestamp: string, rawBody: string }
 */
export function generatePayloadSignature(payload: any): { signature: string; timestamp: string; rawBody: string } {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const rawBody = JSON.stringify(payload);
  const message = `${timestamp}:${rawBody}`;
  
  const hash = CryptoJS.HmacSHA256(message, CLIENT_SECRET_KEY);
  const signature = hash.toString(CryptoJS.enc.Hex);
  
  return {
    signature,
    timestamp,
    rawBody
  };
}

/**
 * CÀI ĐẶT BẢO MẬT CHỐNG DỊCH NGƯỢC & ANTI-DEVTOOLS (SRS MỤC 4)
 * - Vô hiệu hóa F12, Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+U, Ctrl+S
 * - Khóa Context Menu (Chuột phải)
 * - Kích hoạt vòng lặp debugger ngầm nếu cố tình ép mở DevTools
 */
export function initAntiDevToolsProtection() {
  // 1. Khóa chuột phải (Context Menu)
  document.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    return false;
  });

  // 2. Chặn các phím tắt mở công cụ phát triển (DevTools / View Source)
  document.addEventListener('keydown', (e) => {
    // Chặn F12
    if (e.key === 'F12' || e.keyCode === 123) {
      e.preventDefault();
      return false;
    }

    // Chặn Ctrl+Shift+I / Ctrl+Shift+J / Ctrl+Shift+C
    if (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'i' || e.key === 'J' || e.key === 'j' || e.key === 'C' || e.key === 'c')) {
      e.preventDefault();
      return false;
    }

    // Chặn Ctrl+U (Xem nguồn trang web)
    if (e.ctrlKey && (e.key === 'U' || e.key === 'u')) {
      e.preventDefault();
      return false;
    }

    // Chặn Ctrl+S (Lưu trang)
    if (e.ctrlKey && (e.key === 'S' || e.key === 's')) {
      e.preventDefault();
      return false;
    }
  });

  // 3. Phát hiện & Phong tỏa DevTools (Kiểm tra kích thước cửa sổ + debugger)
  const blockWithWarning = (title: string, desc: string) => {
    document.body.innerHTML = `
      <div style="display:flex;height:100vh;align-items:center;justify-content:center;background:#0f172a;color:#f87171;font-family:sans-serif;text-align:center;padding:20px;">
        <div style="max-width:480px;background:#1e293b;padding:28px;border-radius:16px;border:1px solid #ef4444;">
          <h1 style="font-size:20px;font-weight:bold;margin-bottom:12px;">${title}</h1>
          <p style="color:#cbd5e1;font-size:14px;line-height:1.6;">${desc}</p>
          <button onclick="window.location.reload()" style="margin-top:20px;padding:10px 22px;background:#dc2626;color:white;border:none;border-radius:8px;cursor:pointer;font-weight:bold;">
            Tải lại trang
          </button>
        </div>
      </div>
    `;
  };

  setInterval(() => {
    // Chỉ kiểm tra kích thước DevTools docked trên desktop thực sự (tránh báo nhầm trên điện thoại / chia đôi màn hình / dev)
    const isDesktop = window.innerWidth >= 1024 && !('ontouchstart' in window);
    if (import.meta.env.PROD && isDesktop) {
      const widthThreshold = window.outerWidth - window.innerWidth > 320;
      const heightThreshold = window.outerHeight - window.innerHeight > 320;
      if (widthThreshold || heightThreshold) {
        blockWithWarning(
          'CẢNH BÁO AN TOÀN HỆ THỐNG',
          'Phát hiện công cụ kiểm tra (DevTools) đang mở. Vui lòng đóng DevTools và tải lại trang để tiếp tục học tập và kiểm tra.'
        );
        return;
      }
    }

    if (import.meta.env.PROD) {
      const startTime = performance.now();
      // eslint-disable-next-line no-debugger
      debugger;
      if (performance.now() - startTime > 100) {
        blockWithWarning(
          'CẢNH BÁO AN TOÀN HỆ THỐNG',
          'Hệ thống phát hiện hành vi can thiệp mã nguồn hoặc mở DevTools. Phiên làm việc đã bị tạm dừng.'
        );
      }
    }
  }, 1500);
}

/**
 * CHỐNG GIAN LẬN MỞ NHIỀU TAB CÙNG LÚC (BroadcastChannel API)
 */
export function initSingleTabProtection(userId: string): () => void {
  if (typeof BroadcastChannel === 'undefined' || !userId) return () => {};
  const tabId = Math.random().toString(36).slice(2);
  const channel = new BroadcastChannel(`party_single_tab_lock_${userId}`);

  // Thông báo tab mới vừa mở
  channel.postMessage({ type: 'NEW_TAB_OPENED', tabId });

  channel.onmessage = (event) => {
    if (event.data?.type === 'NEW_TAB_OPENED' && event.data.tabId !== tabId) {
      // Tab cũ nhận được tín hiệu -> báo lại cho tab mới biết đã có tab đang chạy
      channel.postMessage({ type: 'TAB_ALREADY_ACTIVE', targetTabId: event.data.tabId });
    } else if (event.data?.type === 'TAB_ALREADY_ACTIVE' && event.data.targetTabId === tabId) {
      document.body.innerHTML = `
        <div style="display:flex;height:100vh;align-items:center;justify-content:center;background:#0f172a;color:#fbbf24;font-family:sans-serif;text-align:center;padding:20px;">
          <div style="max-width:460px;background:#1e293b;padding:28px;border-radius:16px;border:1px solid #f59e0b;">
            <h1 style="font-size:20px;font-weight:bold;margin-bottom:12px;">PHÁT HIỆN MỞ NHIỀU TAB CÙNG LÚC</h1>
            <p style="color:#e2e8f0;font-size:14px;line-height:1.6;">
              Để chống gian lận, hệ thống chỉ cho phép học tập và kiểm tra trên <strong>1 tab trình duyệt duy nhất</strong>. Vui lòng đóng tab này và quay lại tab đang hoạt động.
            </p>
          </div>
        </div>
      `;
    }
  };

  return () => {
    channel.close();
  };
}
