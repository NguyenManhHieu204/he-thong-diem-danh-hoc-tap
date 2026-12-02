import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuthStore } from '../store/useAuthStore';
import type { Branch } from '../types';
import { Phone, Lock, User as UserIcon, Building2, ArrowRight, ShieldAlert, CheckCircle2, Loader2, Eye, EyeOff, QrCode, Copy, Download, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

const DEFAULT_BRANCHES: Branch[] = [
  { id: 'CB_TH_01', name: 'Chi bộ Cơ quan Đảng ủy - UBND xã Thuận Hạnh' },
  { id: 'CB_TH_02', name: 'Chi bộ Công an xã Thuận Hạnh' },
  { id: 'CB_TH_03', name: 'Chi bộ Quân sự xã Thuận Hạnh' },
  { id: 'CB_TH_04', name: 'Chi bộ Trường học xã Thuận Hạnh' },
  { id: 'CB_TH_05', name: 'Chi bộ Trạm Y tế xã Thuận Hạnh' },
  { id: 'CB_TH_06', name: 'Chi bộ Thôn 1 - xã Thuận Hạnh' },
  { id: 'CB_TH_07', name: 'Chi bộ Thôn 2 - xã Thuận Hạnh' },
  { id: 'CB_TH_08', name: 'Chi bộ Thôn 3 - xã Thuận Hạnh' },
];

export const SmartLogin: React.FC = () => {
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    fetch('https://he-thong-diem-danh-backend.onrender.com/api/health').catch(() => {});
  }, []);
  const [hasChecked, setHasChecked] = useState(false);
  const [userExists, setUserExists] = useState(false);
  const [existingUserGreeting, setExistingUserGreeting] = useState<{ name?: string; branch?: string } | null>(null);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [branchId, setBranchId] = useState(DEFAULT_BRANCHES[0].id);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // States
  const [branches, setBranches] = useState<Branch[]>(DEFAULT_BRANCHES);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { setAuth } = useAuthStore();

  useEffect(() => {
    // Tải danh sách chi bộ từ Backend (có sẵn fallback nếu Backend chưa bật)
    api.getBranches()
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setBranches(data);
          setBranchId((prev) => prev || data[0].id);
        }
      })
      .catch(() => {});
  }, []);

  // Bước 1: Kiểm tra số điện thoại (Smart Phone Check)
  const handleCheckPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanPhone = phone.trim().replace(/\s+/g, '');
    if (cleanPhone.toLowerCase() !== 'admin' && !/^0\d{9}$/.test(cleanPhone)) {
      setError('Vui lòng nhập số điện thoại hợp lệ (10 chữ số, bắt đầu bằng 0).');
      return;
    }

    setLoading(true);
    try {
      const res = await api.checkPhone(cleanPhone);
      setHasChecked(true);
      setUserExists(res.exists);
      if (res.exists) {
        setExistingUserGreeting({
          name: res.full_name,
          branch: res.branch_name,
        });
      } else {
        setExistingUserGreeting(null);
      }
    } catch (err: any) {
      setError(err.message || 'Không thể kiểm tra số điện thoại. Vui lòng thử lại!');
    } finally {
      setLoading(false);
    }
  };

  // Đổi số điện thoại khác
  const handleResetPhone = () => {
    setHasChecked(false);
    setUserExists(false);
    setPassword('');
    setConfirmPassword('');
    setError(null);
  };

  // Bước 2a: Đăng nhập (khi số điện thoại đã tồn tại)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await api.login({
        phone: phone.trim(),
        password,
      });
      setAuth(res.user, res.access_token);
    } catch (err: any) {
      setError(err.message || 'Đăng nhập không thành công. Vui lòng kiểm tra lại mật khẩu!');
    } finally {
      setLoading(false);
    }
  };

  // Bước 2b: Đăng ký (khi số điện thoại chưa tồn tại)
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('Vui lòng nhập Họ và tên.');
      return;
    }
    if (!branchId) {
      setError('Vui lòng chọn Chi bộ trực thuộc.');
      return;
    }
    if (password.length < 6) {
      setError('Mật khẩu phải có tối thiểu 6 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.register({
        phone: phone.trim(),
        full_name: fullName.trim(),
        branch_id: branchId,
        password,
      });
      setAuth(res.user, res.access_token);
    } catch (err: any) {
      setError(err.message || 'Đăng ký tài khoản không thành công.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full flex flex-col items-center justify-center px-0 sm:px-4 py-4 sm:py-10 gap-4">
      <div className="max-w-md w-full flex justify-end">
        <button
          type="button"
          onClick={() => setShowQrModal(true)}
          className="inline-flex items-center space-x-2 px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-xl shadow-sm text-xs font-bold transition-all"
        >
          <QrCode className="w-4 h-4 text-party-red" />
          <span>Mã QR Trang</span>
        </button>
      </div>
      <div className="max-w-md w-full bg-white/95 backdrop-blur-md rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden">
        {/* Banner đầu trang */}
        <div className="bg-gradient-to-br from-party-crimson via-party-red to-party-redDark p-5 sm:p-7 text-center text-white relative overflow-hidden">
          <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-yellow-400/10 pointer-events-none" />
          <div className="w-16 h-16 mx-auto mb-3 bg-party-gold rounded-full flex items-center justify-center shadow-lg border-2 border-yellow-200">
            <svg viewBox="0 0 100 100" className="w-9 h-9">
              <polygon points="50,10 61,38 91,38 67,56 76,85 50,67 24,85 33,56 9,38 39,38" fill="#B71C1C" />
            </svg>
          </div>
          <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight">Đăng Nhập Hệ Thống</h2>
          <p className="text-[11px] sm:text-xs text-yellow-100 mt-1">
            Điểm danh &amp; Học tập Nghị quyết • Xã Thuận Hạnh
          </p>
        </div>

        <div className="p-5 sm:p-6 md:p-8">
          {error && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-start space-x-2.5">
              <ShieldAlert className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Giai đoạn 1: Nhập số điện thoại */}
          {!hasChecked ? (
            <form onSubmit={handleCheckPhone} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Số điện thoại Đảng viên
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Phone className="w-5 h-5" />
                  </div>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ví dụ: 0912345678"
                    autoFocus
                    required
                    className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-party-red focus:border-transparent transition-all"
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  * Hệ thống sẽ tự động nhận diện tài khoản đã đăng ký hoặc mở form mới.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 bg-party-red hover:bg-party-redDark text-white font-bold rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 disabled:opacity-70"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Đang kiểm tra...</span>
                  </>
                ) : (
                  <>
                    <span>Tiếp tục xác thực</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : userExists ? (
            /* Giai đoạn 2a: ĐÃ CÓ TÀI KHOẢN -> Chỉ yêu cầu nhập Mật khẩu */
            <form onSubmit={handleLogin} className="space-y-5">
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-start space-x-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-slate-900">
                    Kính chào đồng chí: {existingUserGreeting?.name || 'Đảng viên'}
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    {existingUserGreeting?.branch ? `Chi bộ: ${existingUserGreeting.branch}` : ''}
                  </p>
                  <div className="flex items-center space-x-2 mt-1">
                    <span className="font-semibold text-slate-700">SĐT: {phone}</span>
                    <button
                      type="button"
                      onClick={handleResetPhone}
                      className="text-party-red hover:underline text-[11px] font-medium"
                    >
                      (Đổi số)
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Mật khẩu đăng nhập
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-5 h-5" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu của đồng chí"
                    autoFocus
                    required
                    className="w-full pl-11 pr-11 py-3 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-party-red focus:border-transparent transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-4 bg-party-red hover:bg-party-redDark text-white font-bold rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 disabled:opacity-70"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Đang xác thực & Điểm danh...</span>
                  </>
                ) : (
                  <>
                    <span>Đăng nhập & Điểm danh</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            /* Giai đoạn 2b: CHƯA CÓ TÀI KHOẢN -> Mở form Đăng ký */
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center justify-between">
                <div>
                  <span className="font-semibold">SĐT mới: {phone}</span>
                  <p className="text-[11px] text-amber-700">Chưa có thông tin. Vui lòng hoàn tất biểu mẫu đăng ký.</p>
                </div>
                <button
                  type="button"
                  onClick={handleResetPhone}
                  className="text-party-red hover:underline text-xs font-semibold"
                >
                  Đổi số
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Họ và tên đồng chí
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <UserIcon className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    required
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Chọn Chi bộ sinh hoạt
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    required
                    className="w-full pl-10 pr-8 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red appearance-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Tạo Mật khẩu
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự"
                      required
                      className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Nhập lại mật khẩu
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Xác nhận lại"
                      required
                      className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-3.5 px-4 bg-party-red hover:bg-party-redDark text-white font-bold rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 disabled:opacity-70"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Đang đăng ký & Điểm danh...</span>
                  </>
                ) : (
                  <>
                    <span>Hoàn tất Đăng ký & Điểm danh</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

        </div>
      </div>

      {/* Modal Mã QR Cổng Thông Tin Trực Tuyến */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-6 space-y-5 border border-slate-100">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Mã QR Cổng Thông Tin Trực Tuyến
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Quét mã bằng Camera điện thoại hoặc Zalo để mở trang trên thiết bị di động
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex justify-center">
              <div className="p-5 bg-white rounded-2xl border-2 border-dashed border-red-200 shadow-inner">
                <QRCodeSVG
                  id="portal-qr-svg"
                  value={window.location.origin}
                  size={200}
                  level="H"
                  fgColor="#0f172a"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">Đường dẫn trang web:</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={window.location.origin}
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(window.location.origin);
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 2000);
                  }}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center space-x-1 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedUrl ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>
            </div>

            <div className="p-3 bg-red-50/70 border border-red-100 rounded-2xl text-xs text-slate-600 leading-relaxed">
              ✨ <strong>Hiệu lực vĩnh viễn:</strong> Đồng chí có thể tải hình ảnh này để in ấn, trình chiếu hoặc chia sẻ cho các cán bộ, đảng viên cùng tham gia.
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const svg = document.getElementById('portal-qr-svg');
                  if (!svg) return;
                  const svgData = new XMLSerializer().serializeToString(svg);
                  const canvas = document.createElement('canvas');
                  canvas.width = 480;
                  canvas.height = 480;
                  const ctx = canvas.getContext('2d');
                  const img = new Image();
                  img.onload = () => {
                    if (ctx) {
                      ctx.fillStyle = '#ffffff';
                      ctx.fillRect(0, 0, 480, 480);
                      ctx.drawImage(img, 40, 40, 400, 400);
                      const a = document.createElement('a');
                      a.download = 'ma-qr-cong-thong-tin.png';
                      a.href = canvas.toDataURL('image/png');
                      a.click();
                    }
                  };
                  img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-party-red hover:bg-party-redDark rounded-xl flex items-center space-x-1.5 shadow-sm"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tải ảnh QR (PNG)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
