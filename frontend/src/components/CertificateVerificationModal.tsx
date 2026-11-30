import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { ShieldCheck, CheckCircle2, XCircle, X, Loader2, Award, Calendar, Hash } from 'lucide-react';

interface CertificateVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  certificateCode: string;
  signature: string;
}

export const CertificateVerificationModal: React.FC<CertificateVerificationModalProps> = ({
  isOpen,
  onClose,
  certificateCode,
  signature,
}) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && certificateCode) {
      setLoading(true);
      setError(null);
      api.verifyCertificate(certificateCode, signature)
        .then((res) => setData(res))
        .catch((err) => setError(err.message || 'Không thể xác thực Giấy chứng nhận'))
        .finally(() => setLoading(false));
    }
  }, [isOpen, certificateCode, signature]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-emerald-100 relative space-y-6">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-10 h-10 animate-spin text-party-red" />
            <p className="text-xs font-semibold text-slate-600">Đang tra cứu cơ sở dữ liệu và xác minh chữ ký số...</p>
          </div>
        ) : error ? (
          <div className="text-center py-6 space-y-4">
            <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <XCircle className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-900">Giấy Chứng Nhận Không Hợp Lệ</h3>
            <p className="text-xs text-red-600 bg-red-50 p-3 rounded-xl border border-red-200">
              {error}
            </p>
            <button
              onClick={onClose}
              className="px-5 py-2.5 bg-slate-800 text-white rounded-xl text-xs font-bold"
            >
              Đóng cửa sổ
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header xác thực thành công */}
            <div className="text-center space-y-2">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner border border-emerald-200">
                <ShieldCheck className="w-9 h-9" />
              </div>
              <span className="inline-block px-3 py-1 bg-emerald-100 text-emerald-800 text-[11px] font-black rounded-full uppercase tracking-wider">
                XÁC THỰC MẬT MÃ THÀNH CÔNG
              </span>
              <h3 className="text-xl font-black text-slate-900">
                Giấy Chứng Nhận Điện Tử Hợp Lệ
              </h3>
              <p className="text-xs text-slate-500">
                Chứng nhận được cấp bởi Hội đồng Kiểm tra Nhận thức Nghị quyết TW 8
              </p>
            </div>

            {/* Chi tiết dữ liệu đã được mã hóa xác thực */}
            <div className="bg-slate-50 rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-200/80">
                <span className="text-slate-500">Mã định danh chứng nhận:</span>
                <span className="font-mono font-bold text-slate-900">{data?.certificate_code}</span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-200/80">
                <span className="text-slate-500">Đảng viên được cấp:</span>
                <span className="font-bold text-slate-900">{data?.recipient_name}</span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-200/80">
                <span className="text-slate-500">Chi bộ trực thuộc:</span>
                <span className="font-bold text-party-crimson">{data?.branch_name}</span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-200/80">
                <span className="text-slate-500">Kết quả kiểm tra:</span>
                <span className="font-black text-emerald-700">{data?.score}/100 Điểm (ĐẠT YÊU CẦU)</span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-slate-200/80">
                <span className="text-slate-500">Ngày cấp chứng nhận:</span>
                <span className="font-semibold text-slate-700">
                  {data?.issued_at ? new Date(data.issued_at).toLocaleDateString('vi-VN') : 'Hôm nay'}
                </span>
              </div>

              <div className="pt-1 text-[10px] text-slate-400 font-mono break-all">
                Chữ ký kiểm chứng: <span className="text-slate-600">{data?.hash_signature}</span>
              </div>
            </div>

            {/* Chân trang Modal */}
            <div className="text-center space-y-2">
              <button
                onClick={onClose}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition-all"
              >
                Đóng thông tin xác thực
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
