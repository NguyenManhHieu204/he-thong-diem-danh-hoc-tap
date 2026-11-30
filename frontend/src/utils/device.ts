/**
 * Phân tích User-Agent để hiển thị rõ ràng thiết bị của Đảng viên
 * (VD: Máy tính Windows (Google Chrome), Điện thoại iPhone (Safari), v.v.)
 */
export function formatDeviceName(userAgent?: string): string {
  if (!userAgent) return 'Thiết bị không xác định';

  const ua = userAgent;

  // Xác định Hệ điều hành & Loại thiết bị
  let os = 'Máy tính';
  if (/iPhone/i.test(ua)) {
    os = 'Điện thoại iPhone (iOS)';
  } else if (/iPad/i.test(ua)) {
    os = 'Máy tính bảng iPad';
  } else if (/Android/i.test(ua)) {
    if (/Mobile/i.test(ua)) {
      os = 'Điện thoại Android';
    } else {
      os = 'Máy tính bảng Android';
    }
  } else if (/Windows NT 10.0/i.test(ua) || /Windows NT 11.0/i.test(ua)) {
    os = 'Máy tính Windows (PC/Laptop)';
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    os = 'Máy tính Apple Mac (macOS)';
  } else if (/Linux/i.test(ua)) {
    os = 'Máy tính Linux';
  }

  // Xác định Trình duyệt
  let browser = 'Trình duyệt Web';
  if (/Edg\//i.test(ua)) {
    browser = 'Microsoft Edge';
  } else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) {
    browser = 'Google Chrome';
  } else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) {
    browser = 'Apple Safari';
  } else if (/Firefox\//i.test(ua)) {
    browser = 'Mozilla Firefox';
  } else if (/CocCoc/i.test(ua)) {
    browser = 'Cốc Cốc';
  } else if (/Zalo/i.test(ua)) {
    browser = 'Ứng dụng Zalo';
  }

  return `${os} - ${browser}`;
}

/**
 * Định dạng Ngày và Giờ rõ ràng theo chuẩn Việt Nam
 * Ví dụ: "14:35:20 - Ngày 11/11/2026"
 */
export function formatAttendanceDateTime(dateInput?: string | Date): { timeStr: string; dateStr: string; fullStr: string } {
  const d = dateInput ? new Date(dateInput) : new Date();
  
  const hours = d.getHours().toString().padStart(2, '0');
  const minutes = d.getMinutes().toString().padStart(2, '0');
  const seconds = d.getSeconds().toString().padStart(2, '0');
  const day = d.getDate().toString().padStart(2, '0');
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const year = d.getFullYear();

  const timeStr = `${hours}:${minutes}:${seconds}`;
  const dateStr = `Ngày ${day}/${month}/${year}`;
  const fullStr = `${timeStr} - ${dateStr}`;

  return { timeStr, dateStr, fullStr };
}
