import React, { useState } from 'react';
import { api } from '../api/client';
import { Exam, SubmissionResult } from '../types';
import { useStudyStore, REQUIRED_STUDY_MINUTES } from '../store/useStudyStore';
import { ExamLockedModal } from './ExamLockedModal';
import { 
  ArrowLeft, Clock, Award, CheckCircle2, Lock, 
  HelpCircle, AlertTriangle, ArrowRight, FileCheck, Sparkles, BookOpen 
} from 'lucide-react';

interface ExamsListProps {
  exam: Exam | null;
  lastSubmission: SubmissionResult | null;
  onBackToHome: () => void;
  onStartExam: (selectedExam?: Exam) => void;
  onViewCertificate: () => void;
  onGoToLectures: () => void;
}

export const ExamsList: React.FC<ExamsListProps> = ({
  exam,
  lastSubmission,
  onBackToHome,
  onStartExam,
  onViewCertificate,
  onGoToLectures,
}) => {
  const { 
    getTotalWatchedMinutes, 
    getTotalWatchedSeconds, 
    canTakeExam,
    syncWithServer 
  } = useStudyStore();
  const [showLockedModal, setShowLockedModal] = useState(false);
  const [allExams, setAllExams] = useState<Exam[]>([]);
  const [examResults, setExamResults] = useState<Record<string, SubmissionResult>>({});
  const [batchMeta, setBatchMeta] = useState<any | null>(null);

  React.useEffect(() => {
    // Đồng bộ thời gian học từ server khi vào trang kiểm tra
    api.getStudyProgress()
      .then((prog) => {
        if (prog) syncWithServer(prog);
      })
      .catch(() => {});

    api.getActiveBatch().then(setBatchMeta).catch(() => {});
    api.getExams()
      .then(async (list) => {
        if (Array.isArray(list)) {
          setAllExams(list);
          const entries = await Promise.all(
            list.map(async (ex) => {
              try {
                const res = await api.getMyResult(ex.id);
                return res.has_submitted && res.submission ? [ex.id, res.submission] as const : null;
              } catch {
                return null;
              }
            })
          );
          const map: Record<string, SubmissionResult> = {};
          for (const e of entries) {
            if (e) map[e[0]] = e[1];
          }
          setExamResults(map);
        }
      })
      .catch(() => {});
  }, []);

  const watchedMinutes = getTotalWatchedMinutes();
  const watchedSeconds = getTotalWatchedSeconds();
  const isEligible = canTakeExam();
  const isPassed = lastSubmission?.status === 'PASSED';

  const handleStartExamClick = () => {
    // Nếu chưa đủ điều kiện 10 phút học tập, hiện Modal thông báo khóa bài thi
    if (!isEligible && !lastSubmission) {
      setShowLockedModal(true);
      return;
    }
    onStartExam();
  };

  const progressPercent = Math.min(100, Math.round((watchedMinutes / REQUIRED_STUDY_MINUTES) * 100));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 secure-read-zone">
      {/* Nút quay lại */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <button
          onClick={onBackToHome}
          className="inline-flex items-center space-x-2 text-xs font-bold text-slate-700 hover:text-party-red bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-sm transition-all hover:border-slate-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Trang Tổng quan</span>
        </button>

        <div className="text-xs">
          <span className="font-semibold text-slate-500">Quy định:</span>{' '}
          <strong className="text-party-crimson">Học tối thiểu {REQUIRED_STUDY_MINUTES} phút để mở đề thi</strong>
        </div>
      </div>

      {/* Banner Tiêu đề Bài kiểm tra */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-3">
        <div className="inline-flex items-center space-x-2 text-party-red bg-red-50 border border-red-200 px-3 py-1 rounded-full text-xs font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>KIỂM TRA ĐÁNH GIÁ NHẬN THỨC</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          {batchMeta?.exams_title || 'Danh Mục Bài Kiểm Tra Nhận Thức Nghị Quyết'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
          {batchMeta?.exams_subtitle || 'Bài kiểm tra nhận thức được tổ chức theo hình thức trắc nghiệm trực tuyến nhằm đánh giá mức độ tiếp thu và hiểu biết của cán bộ, Đảng viên sau khi hoàn thành các chuyên đề bài giảng.'}
        </p>
      </div>

      {/* Thẻ Bài kiểm tra chi tiết */}
      {allExams.length === 0 && (
        <div className="bg-white rounded-3xl p-8 shadow-sm border border-slate-200 text-center space-y-2">
          <p className="text-sm font-bold text-slate-700">Chưa có bài kiểm tra nào trong đợt học tập này.</p>
          <p className="text-xs text-slate-500">Vui lòng quay lại sau khi Quản trị viên cập nhật bộ đề mới.</p>
        </div>
      )}
      {false && (
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-black uppercase tracking-wider text-party-red bg-red-50 border border-red-200 px-3 py-1 rounded-lg">
              BÀI KIỂM TRA NHẬN THỨC
            </span>
          </div>

          <div className="flex items-center space-x-3 text-xs">
            <span className="text-slate-600 bg-slate-100 px-3 py-1 rounded-lg font-medium flex items-center space-x-1">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>Thời gian: {exam?.duration_minutes || 15} phút</span>
            </span>
            <span className="text-slate-600 bg-slate-100 px-3 py-1 rounded-lg font-medium">
              {exam?.total_questions || 0} câu trắc nghiệm ngẫu nhiên
            </span>
          </div>
        </div>

        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {exam?.title || 'Kiểm tra nhận thức: Nghị quyết Hội nghị lần thứ tám Ban Chấp hành Trung ương Đảng khóa XIII'}
          </h2>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            Đề thi được xáo trộn ngẫu nhiên từ Ngân hàng câu hỏi của Đảng ủy Xã Thuận Hạnh. Đồng hồ tính giờ được kiểm soát chặt chẽ từ máy chủ. Điểm đạt yêu cầu: tối thiểu 80/100 điểm để được cấp Giấy chứng nhận điện tử đính kèm QR Code.
          </p>
        </div>

        {/* Thanh Điều kiện tiên quyết: Yêu cầu học ít nhất 10 phút bài giảng */}
        <div className="p-4 sm:p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center space-x-2">
              <Clock className="w-4 h-4 text-party-red" />
              <span className="font-bold text-slate-800">Điều kiện tiên quyết mở đề thi:</span>
              <span className="text-slate-600">Đã học ít nhất {REQUIRED_STUDY_MINUTES} phút bài giảng</span>
            </div>

            <div>
              {isEligible ? (
                <span className="inline-flex items-center space-x-1.5 text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>ĐỦ ĐIỀU KIỆN LÀM BÀI</span>
                </span>
              ) : (
                <span className="inline-flex items-center space-x-1.5 text-amber-800 bg-amber-100 px-3 py-1 rounded-full text-xs font-bold">
                  <Lock className="w-3.5 h-3.5" />
                  <span>CHƯA ĐỦ ĐIỀU KIỆN (CẦN HỌC THÊM)</span>
                </span>
              )}
            </div>
          </div>

          {/* Thanh tiến độ học tập */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-slate-500 font-medium">
              <span>Đã theo dõi bài giảng: <strong className="text-party-red">{watchedMinutes} phút</strong> ({watchedSeconds} giây)</span>
              <span>Yêu cầu: <strong>{REQUIRED_STUDY_MINUTES} phút</strong></span>
            </div>

            <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isEligible ? 'bg-emerald-600' : 'bg-party-red'
                }`}
                style={{ width: `${progressPercent}%` }}
              ></div>
            </div>

            {!isEligible && (
              <p className="text-[11px] text-amber-700 pt-0.5">
                * Đồng chí cần theo dõi thêm ít nhất <strong className="font-bold">{REQUIRED_STUDY_MINUTES - watchedMinutes} phút</strong> các chuyên đề bài giảng để mở quyền làm bài kiểm tra.
              </p>
            )}
          </div>
        </div>

        {/* Trạng thái bài thi & Nút hành động */}
        <div className="pt-2 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-slate-100">
          <div>
            {lastSubmission ? (
              <div className="space-y-1">
                <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                  <FileCheck className="w-4 h-4 text-emerald-600" />
                  <span>KẾT QUẢ ĐÃ NỘP: {lastSubmission?.score}/100 ĐIỂM</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Trạng thái: <strong className="text-emerald-700">{isPassed ? 'ĐẠT YÊU CẦU - XUẤT SẮC' : 'CHƯA ĐẠT'}</strong>
                </p>
              </div>
            ) : (
              <div className="text-xs text-slate-500 flex items-center space-x-1.5">
                <HelpCircle className="w-4 h-4 text-slate-400" />
                <span>Trạng thái: <strong>Chưa làm bài kiểm tra</strong></span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3 w-full sm:w-auto">
            {!isEligible && (
              <button
                type="button"
                onClick={onGoToLectures}
                className="w-full sm:w-auto px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-1.5"
              >
                <BookOpen className="w-4 h-4" />
                <span>Xem tiếp bài giảng</span>
              </button>
            )}

            {lastSubmission ? (
              <button
                type="button"
                onClick={onViewCertificate}
                className={`w-full sm:w-auto px-6 py-3.5 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 ${
                  isPassed ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-800 hover:bg-slate-900'
                }`}
              >
                <Award className="w-4 h-4 text-yellow-300" />
                <span>{isPassed ? 'Xem Giấy Chứng Nhận Điện Tử' : 'Xem Chi Tiết Kết Quả'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartExamClick}
                className={`w-full sm:w-auto px-6 py-3.5 text-xs sm:text-sm font-bold rounded-xl shadow-lg transition-all flex items-center justify-center space-x-2 ${
                  isEligible
                    ? 'bg-party-red hover:bg-party-redDark text-white'
                    : 'bg-slate-800 hover:bg-slate-900 text-white'
                }`}
              >
                {!isEligible && <Lock className="w-4 h-4 text-yellow-400" />}
                <span>Bắt đầu làm bài kiểm tra</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Danh sách các bộ đề kiểm tra hiện có */}
      {allExams.length > 0 && (
        <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-3">
          <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
            Danh Sách Đề Thi ({allExams.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {allExams.map((item, idx) => {
              const sub = examResults[item.id];
              const passed = sub?.status === 'PASSED';
              return (
              <div
                key={item.id}
                className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-900 truncate">
                      Đề {idx + 1}: {item.title}
                    </span>
                    {sub ? (
                      passed ? (
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-bold whitespace-nowrap">
                          ✓ Hoàn thành ({sub.score}/100đ)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full text-[10px] font-bold whitespace-nowrap">
                          Chưa đạt ({sub.score}/100đ)
                        </span>
                      )
                    ) : (
                      <span className="px-2 py-0.5 bg-slate-200 text-slate-600 rounded-full text-[10px] font-bold whitespace-nowrap">
                        Chưa làm
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {item.questions?.length ?? 0} câu • {item.duration_minutes} phút • Đạt ≥ {(item as any).pass_score ?? 80}/100
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isEligible) {
                      setShowLockedModal(true);
                    } else {
                      onStartExam(item);
                    }
                  }}
                  className={`shrink-0 py-2 px-3.5 text-white text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${
                    passed ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-party-red hover:bg-party-redDark'
                  }`}
                >
                  {sub ? 'Xem kết quả' : 'Làm bài →'}
                </button>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal khóa bài thi khi chưa đủ 10 phút */}
      <ExamLockedModal
        isOpen={showLockedModal}
        onClose={() => setShowLockedModal(false)}
        onGoToLectures={onGoToLectures}
      />
    </div>
  );
};
