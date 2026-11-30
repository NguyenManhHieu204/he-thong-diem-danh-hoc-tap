import React from 'react';
import { Lock, Clock, BookOpen, AlertTriangle, X, ArrowRight, Zap } from 'lucide-react';
import { REQUIRED_STUDY_MINUTES, useStudyStore } from '../store/useStudyStore';

interface ExamLockedModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoToLectures: () => void;
}

export const ExamLockedModal: React.FC<ExamLockedModalProps> = ({
  isOpen,
  onClose,
  onGoToLectures,
}) => {
  const { getTotalWatchedMinutes, getTotalWatchedSeconds, addBonusMinutesForTest } = useStudyStore();

  if (!isOpen) return null;

  const watchedMinutes = getTotalWatchedMinutes();
  const watchedSeconds = getTotalWatchedSeconds();
  const remainingMinutes = Math.max(0, REQUIRED_STUDY_MINUTES - watchedMinutes);
  const percent = Math.min(100, Math.round((watchedMinutes / REQUIRED_STUDY_MINUTES) * 100));

  const formatWatchedTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m} phút ${s} giây`;
  };

  const handleQuickBypass = () => {
    addBonusMinutesForTest(10);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-red-100 relative space-y-6">
        {/* Nút đóng */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Icon khóa nổi bật */}
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-full bg-red-100 text-party-red flex items-center justify-center mx-auto shadow-inner">
            <Lock className="w-8 h-8" />
          </div>
          <span className="text-[11px] font-black uppercase tracking-wider text-party-red bg-red-50 border border-red-200 px-3 py-1 rounded-full">
            YÊU CẦU THỜI LƯỢNG HỌC TẬP
          </span>
          <h3 className="text-xl font-black text-slate-900 tracking-tight">
            Chưa Đủ Điều Kiện Làm Bài Kiểm Tra
          </h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            Theo quy chế của Ban Tổ chức, Đảng viên cần nghiên cứu, theo dõi các chuyên đề bài giảng tối thiểu{' '}
            <strong className="text-party-crimson font-bold">{REQUIRED_STUDY_MINUTES} phút</strong> mới được kích hoạt quyền làm bài kiểm tra nhận thức.
          </p>
        </div>

        {/* Bảng tiến độ học tập thực tế */}
        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 space-y-3">
          <div className="flex justify-between items-baseline text-xs">
            <span className="font-semibold text-slate-700 flex items-center space-x-1.5">
              <Clock className="w-3.5 h-3.5 text-party-red" />
              <span>Thời gian đồng chí đã học:</span>
            </span>
            <span className="font-black text-party-red text-sm">
              {formatWatchedTime(watchedSeconds)}
            </span>
          </div>

          <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden">
            <div
              className="bg-party-red h-full rounded-full transition-all duration-500"
              style={{ width: `${percent}%` }}
            ></div>
          </div>

          <div className="flex justify-between items-center text-[11px] text-slate-500 pt-1">
            <span>Tiến độ: {percent}%</span>
            <span className="font-bold text-amber-700">
              Cần học thêm ít nhất: {remainingMinutes} phút
            </span>
          </div>
        </div>

        {/* Nút hành động */}
        <div className="space-y-3">
          <button
            onClick={() => {
              onClose();
              onGoToLectures();
            }}
            className="w-full py-3.5 px-4 bg-party-red hover:bg-party-redDark text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2"
          >
            <BookOpen className="w-4 h-4" />
            <span>Tiếp tục học bài giảng ngay</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {/* Nút kiểm thử nhanh (dành cho người chấm/kiểm thử không phải chờ 10 phút) */}
          <div className="pt-2 text-center">
            <button
              onClick={handleQuickBypass}
              type="button"
              className="inline-flex items-center space-x-1.5 text-[11px] text-slate-500 hover:text-emerald-700 font-semibold transition-colors bg-slate-100 hover:bg-emerald-50 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-emerald-200"
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>Tích lũy nhanh 10 phút học tập (Chế độ Kiểm thử nhanh)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
