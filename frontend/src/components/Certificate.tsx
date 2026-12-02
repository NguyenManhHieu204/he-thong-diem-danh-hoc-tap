import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { QRCodeSVG } from 'qrcode.react';
import { api } from '../api/client';
import type { SubmissionResult } from '../types';
import { Printer, CheckCircle2, XCircle, ShieldCheck, Check, Sparkles } from 'lucide-react';
import { CertificateVerificationModal } from './CertificateVerificationModal';

interface CertificateProps {
  result: SubmissionResult | null;
  onRetake?: () => void;
  onBackToLearning: () => void;
}

export const Certificate: React.FC<CertificateProps> = ({ result, onBackToLearning }) => {
  const isPassed = result?.status === 'PASSED';
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [examStats, setExamStats] = useState<{ total: number; passed: number } | null>(null);

  useEffect(() => {
    api.getExams()
      .then(async (list) => {
        if (!Array.isArray(list) || list.length === 0) return;
        const results = await Promise.all(
          list.map(async (ex) => {
            try {
              const r = await api.getMyResult(ex.id);
              return r.has_submitted && r.submission?.status === 'PASSED';
            } catch {
              return false;
            }
          })
        );
        setExamStats({ total: list.length, passed: results.filter(Boolean).length });
      })
      .catch(() => {});
  }, [result?.id]);

  useEffect(() => {
    const allPassed = !examStats || examStats.total <= 1 || examStats.passed >= examStats.total;
    if (isPassed && allPassed) {
      try {
        confetti({
          particleCount: 120,
          spread: 80,
          origin: { y: 0.6 },
          colors: ['#DA251D', '#FFCD00', '#B71C1C', '#4CAF50'],
        });
      } catch (e) {
        console.log(e);
      }
    }
  }, [isPassed, examStats]);

  if (examStats === null) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center text-xs text-slate-500">
        Đang kiểm tra điều kiện cấp Giấy Chứng Nhận...
      </div>
    );
  }

  if (examStats.total > 1 && examStats.passed < examStats.total) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center">
            <ShieldCheck className="w-8 h-8 text-amber-600" />
          </div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900">
            Đã Hoàn Thành {examStats.passed} / {examStats.total} Bài Kiểm Tra
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Để được cấp <strong>Giấy Chứng Nhận Điện Tử</strong> của khóa học, đồng chí cần hoàn thành đạt yêu cầu (≥ 80/100 điểm) <strong>tất cả {examStats.total} bài kiểm tra</strong>.
          </p>
          <div className="pt-2">
            <button
              onClick={onBackToLearning}
              className="px-5 py-2.5 bg-party-red hover:bg-party-redDark text-white text-xs sm:text-sm font-bold rounded-xl shadow-md transition-all"
            >
              Quay lại làm các bài kiểm tra còn lại
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="bg-white rounded-3xl shadow-xl border border-slate-200 p-6 sm:p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center">
            <ShieldCheck className="w-8 h-8 text-amber-600" />
          </div>
          <h2 className="text-lg sm:text-xl font-black text-slate-900">
            Chưa Có Giấy Chứng Nhận Điện Tử
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Để được cấp Giấy chứng nhận điện tử kèm mã QR, đồng chí cần hoàn thành đầy đủ các chuyên đề bài giảng và đạt từ <strong>80/100 điểm</strong> trở lên ở bài kiểm tra nhận thức của đợt học tập.
          </p>
          <div className="pt-2">
            <button
              onClick={onBackToLearning}
              className="px-5 py-2.5 bg-party-red hover:bg-party-redDark text-white text-xs sm:text-sm font-bold rounded-xl shadow-md transition-all"
            >
              Quay lại Học tập &amp; Kiểm tra
            </button>
          </div>
        </div>
      </div>
    );
  }



  const handlePrint = () => {
    window.print();
  };

  // Trích xuất signature hash
  let sig = '';
  if (result.certificate?.verification_url) {
    const match = result.certificate.verification_url.match(/sig=([a-f0-9]+)/i);
    if (match) sig = match[1];
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      {/* 1. KẾT QUẢ TRỰC QUAN (% ĐIỂM SỐ & THANH TIẾN ĐỘ THEO SRS) */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 text-center space-y-4 no-print">
        <div className="inline-flex p-3 rounded-2xl bg-slate-50 border border-slate-100">
          {isPassed ? (
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10" />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
              <XCircle className="w-10 h-10" />
            </div>
          )}
        </div>

        <div>
          <span
            className={`inline-block px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-2 ${
              isPassed ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
            }`}
          >
            {isPassed ? 'HOÀN THÀNH XUẤT SẮC - ĐẠT YÊU CẦU' : 'CHƯA ĐẠT YÊU CẦU (YÊU CẦU TỐI THIỂU 80%)'}
          </span>
          <h2 className="text-2xl font-black text-slate-900">
            Kết Quả Bài Kiểm Tra Nhận Thức
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Đồng chí: <span className="font-bold text-slate-800">{result.full_name}</span> | Chi bộ:{' '}
            <span className="font-bold text-slate-800">{result.branch_name}</span>
          </p>
        </div>

        {/* Điểm số & Thanh tiến độ % */}
        <div className="max-w-md mx-auto space-y-2 pt-2">
          <div className="flex justify-between items-baseline">
            <span className="text-xs font-semibold text-slate-600">Điểm số nhận thức:</span>
            <span className="text-3xl font-black text-party-red">
              {result.score}<span className="text-sm text-slate-400">/100 điểm</span>
            </span>
          </div>

          <div className="w-full bg-slate-100 rounded-full h-3.5 overflow-hidden p-0.5 border border-slate-200">
            <div
              className={`h-full rounded-full transition-all duration-1000 ${
                isPassed ? 'bg-gradient-to-r from-emerald-500 to-emerald-600' : 'bg-party-red'
              }`}
              style={{ width: `${result.score}%` }}
            ></div>
          </div>

          <div className="flex justify-between text-[11px] text-slate-400">
            <span>Đúng: {result.correct_count} / {result.total_questions} câu</span>
            <span>Tỷ lệ hoàn thành: {result.score}%</span>
          </div>
        </div>

        {/* Thanh công cụ hành động */}
        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
          {isPassed && (
            <>
              <button
                onClick={handlePrint}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center space-x-2"
              >
                <Printer className="w-4 h-4 text-party-gold" />
                <span>In Giấy Chứng Nhận (A4)</span>
              </button>

              <button
                onClick={() => setShowVerifyModal(true)}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center space-x-2"
              >
                <ShieldCheck className="w-4 h-4 text-yellow-300" />
                <span>Xác thực Chữ ký số Mật mã</span>
              </button>
            </>
          )}

          <button
            onClick={onBackToLearning}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all flex items-center space-x-2"
          >
            <span>Quay lại Trang Tổng quan</span>
          </button>
        </div>
      </div>

      {/* 2. GIẤY CHỨNG NHẬN ĐIỆN TỬ ĐÍNH KÈM QR CODE ĐỊNH DANH (THEO SRS MỤC 2) */}
      {isPassed && result.certificate && (
        <div
          id="printable-certificate"
          className="bg-white rounded-3xl p-8 sm:p-12 shadow-2xl border-8 border-double border-amber-300 relative overflow-hidden text-slate-900"
          style={{
            backgroundImage: 'radial-gradient(#fffbeb 15%, transparent 16%)',
            backgroundSize: '24px 24px',
          }}
        >
          {/* Đường viền hoa văn góc trang trọng */}
          <div className="absolute top-3 left-3 w-12 h-12 border-t-2 border-l-2 border-party-gold"></div>
          <div className="absolute top-3 right-3 w-12 h-12 border-t-2 border-r-2 border-party-gold"></div>
          <div className="absolute bottom-3 left-3 w-12 h-12 border-b-2 border-l-2 border-party-gold"></div>
          <div className="absolute bottom-3 right-3 w-12 h-12 border-b-2 border-r-2 border-party-gold"></div>

          <div className="text-center space-y-6 relative z-10">
            {/* Quốc hiệu, Tiêu ngữ */}
            <div className="space-y-1">
              <h4 className="text-xs sm:text-sm font-black uppercase tracking-widest text-party-red">
                ĐẢNG CỘNG SẢN VIỆT NAM
              </h4>
              <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                ĐẢNG ỦY XÃ THUẬN HẠNH
              </p>
              <div className="w-24 h-0.5 bg-party-red mx-auto mt-1"></div>
            </div>

            {/* Huy hiệu Búa Liềm & Sao Vàng */}
            <div className="w-16 h-16 mx-auto rounded-full bg-party-red flex items-center justify-center text-party-gold text-3xl font-black shadow-lg border-2 border-yellow-300">
              ★
            </div>

            {/* Tiêu đề Giấy Chứng Nhận */}
            <div>
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-sans font-black tracking-tight text-party-crimson uppercase">
                GIẤY CHỨNG NHẬN
              </h1>
              <p className="text-xs sm:text-sm font-sans italic text-slate-600 mt-1">
                Chứng nhận hoàn thành chương trình học tập, quán triệt Nghị quyết
              </p>
            </div>

            {/* Thông tin Đảng viên */}
            <div className="space-y-2 py-4 border-y border-amber-200/80">
              <p className="text-xs text-slate-500 uppercase tracking-widest">Chứng nhận đồng chí</p>
              <h3 className="text-xl sm:text-2xl font-sans font-black text-slate-900 tracking-wide">
                {result.full_name}
              </h3>
              <p className="text-xs sm:text-sm font-medium text-slate-700">
                Sinh hoạt tại: <span className="font-bold text-party-crimson">{result.branch_name}</span>
              </p>
              <p className="text-xs text-slate-600 max-w-xl mx-auto pt-2 leading-relaxed">
                Đã hoàn thành xuất sắc đợt học tập và bài kiểm tra nhận thức{' '}
                <span className="font-semibold">{result.certificate.exam_title}</span> với kết quả đạt{' '}
                <span className="font-bold text-party-red">{result.score}/100 điểm</span>.
              </p>
            </div>

            {/* Chân trang: QR Code định danh & Chữ ký điện tử */}
            <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-6 pt-4">
              {/* QR Code xác thực điện tử (bấm vào để mở modal xác thực) */}
              <div 
                className="flex flex-col items-center sm:items-start text-center sm:text-left space-y-2 cursor-pointer group"
                onClick={() => setShowVerifyModal(true)}
                title="Bấm vào để tra cứu xác thực chữ ký số"
              >
                <div className="p-2 bg-white rounded-xl shadow border border-amber-200 inline-block group-hover:border-emerald-500 transition-colors">
                  <QRCodeSVG
                    value={result.certificate.qr_payload || result.certificate.verification_url}
                    size={90}
                    level="M"
                    fgColor="#8B0000"
                  />
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  Mã số: <span className="font-bold text-slate-800">{result.certificate.certificate_code}</span>
                </div>
              </div>

              {/* Con dấu bảo mật điện tử */}
              <div className="text-center hidden sm:block">
                <div 
                  onClick={() => setShowVerifyModal(true)}
                  className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold cursor-pointer hover:bg-emerald-100 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>XÁC THỰC SỐ 2026 (CHỨNG THỰC)</span>
                </div>
              </div>

              {/* Đại diện Ban Tổ chức */}
              <div className="text-center sm:text-right space-y-1">
                <p className="text-[11px] italic text-slate-500">
                  Ngày {new Date(result.submit_time).getDate()} tháng {new Date(result.submit_time).getMonth() + 1} năm {new Date(result.submit_time).getFullYear()}
                </p>
                <p className="text-xs font-bold uppercase text-slate-800">
                  HỘI ĐỒNG KIỂM TRA NHẬN THỨC
                </p>
                <div className="h-10 flex items-center justify-center sm:justify-end">
                  <span className="font-sans italic text-xs text-party-crimson font-bold border-b border-dashed border-red-300">
                    (Đã ký số điện tử)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal xác thực chữ ký mật mã */}
      {result.certificate && (
        <CertificateVerificationModal
          isOpen={showVerifyModal}
          onClose={() => setShowVerifyModal(false)}
          certificateCode={result.certificate.certificate_code}
          signature={sig}
        />
      )}
    </div>
  );
};
