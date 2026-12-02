import React, { useState, useEffect, useRef } from 'react';
import { api } from '../api/client';
import type { Exam, SubmissionResult } from '../types';
import { Clock, AlertCircle, Send, Loader2, ArrowLeft } from 'lucide-react';

interface ExamViewProps {
  lectureId?: string | null;
  selectedExam?: Exam | null;
  onExamSubmitted: (result: SubmissionResult) => void;
  onBackToLearning: () => void;
}

export const ExamView: React.FC<ExamViewProps> = ({ lectureId, selectedExam, onExamSubmitted, onBackToLearning }) => {
  const [exam, setExam] = useState<Exam | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Đồng hồ đếm ngược kiểm soát từ Backend (Server-side Timer)
  const [timeLeft, setTimeLeft] = useState<number>(15 * 60);
  const [isTimeUp, setIsTimeUp] = useState(false);
  const timerRef = useRef<any>(null);

  useEffect(() => {
    loadExam();

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const loadExam = async () => {
    setLoading(true);
    setError(null);
    try {
      // 1. Tải đề thi từ server theo đúng chuyên đề (TUYỆT ĐỐI KHÔNG CÓ correct_answer)
      const examData = selectedExam || (await api.getActiveExam(lectureId || undefined));
      setExam(examData);

      // 2. Kiểm tra xem người dùng đã từng nộp bài thi này chưa
      const myResult = await api.getMyResult(examData.id);
      if (myResult.has_submitted && myResult.submission) {
        onExamSubmitted(myResult.submission);
        return;
      }

      // 3. Kích hoạt phiên làm bài và lấy Đồng hồ Server chính xác
      const session = await api.startExam(examData.id);
      setTimeLeft(session.duration_seconds > 0 ? session.duration_seconds : (exam?.duration_minutes || 15) * 60);

      // Chạy đồng hồ đếm ngược
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timerRef.current);
            setIsTimeUp(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err: any) {
      setError(err.message || 'Không thể tải đề thi. Vui lòng thử lại!');
    } finally {
      setLoading(false);
    }
  };

  // Chọn đáp án
  const handleSelectOption = (qId: number, optionLetter: string) => {
    if (isTimeUp || submitting) return;
    setAnswers((prev) => ({
      ...prev,
      [qId.toString()]: optionLetter,
    }));
  };

  // Nộp bài thi
  const handleSubmit = async (isAutoSubmit = false) => {
    if (!exam || submitting) return;

    if (!isAutoSubmit) {
      const answeredCount = Object.keys(answers).length;
      const totalCount = exam.questions.length;
      if (answeredCount < totalCount) {
        const confirmSubmit = confirm(
          `Đồng chí mới hoàn thành ${answeredCount}/${totalCount} câu hỏi. Đồng chí có chắc chắn muốn nộp bài ngay?`
        );
        if (!confirmSubmit) return;
      }
    }

    setSubmitting(true);
    setError(null);

    try {
      // Gọi API nộp bài: Client tự động tính toán HMAC-SHA256 signature
      const result = await api.submitExam(exam.id, answers);
      if (timerRef.current) clearInterval(timerRef.current);
      onExamSubmitted(result);
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra khi nộp bài thi!');
      setSubmitting(false);
    }
  };

  // Tự động nộp khi hết giờ Server
  useEffect(() => {
    if (isTimeUp && exam && !submitting) {
      handleSubmit(true);
    }
  }, [isTimeUp]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-3">
        <Loader2 className="w-10 h-10 animate-spin text-party-red" />
        <p className="text-sm font-semibold text-slate-600">Đang khởi tạo đề thi & đồng bộ đồng hồ máy chủ...</p>
      </div>
    );
  }

  if (error && !exam) {
    return (
      <div className="max-w-md mx-auto my-12 p-6 bg-white rounded-2xl shadow-sm border border-stone-200 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-party-red mx-auto" />
        <h3 className="text-base font-bold text-slate-900">Chưa có bài kiểm tra</h3>
        <p className="text-xs text-slate-600">{error}</p>
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            onClick={onBackToLearning}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
          >
            ← Quay lại
          </button>
          <button
            onClick={loadExam}
            className="px-4 py-2 bg-party-red text-white text-xs font-bold rounded-xl"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const answeredCount = Object.keys(answers).length;
  const totalCount = exam?.questions.length || 0;
  const progressPercent = Math.round((answeredCount / totalCount) * 100);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6 secure-read-zone" onContextMenu={(e) => e.preventDefault()}>
      {/* Nút quay lại Danh mục */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBackToLearning}
          className="inline-flex items-center space-x-2 text-xs font-bold text-slate-600 hover:text-party-red bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-sm transition-all hover:border-slate-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Trang Tổng quan</span>
        </button>
      </div>

      {/* Thanh Header Bài thi với Server-side Timer */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 sticky top-20 z-40">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-party-red bg-red-50 px-2 py-0.5 rounded border border-red-200">
              Kiểm Tra Nhận Thức Trực Tuyến
            </span>
            <h2 className="text-base font-bold text-slate-900 mt-1">
              {exam?.title}
            </h2>
          </div>

          {/* Đồng hồ đếm ngược từ máy chủ */}
          <div className="flex items-center space-x-3 w-full sm:w-auto justify-between sm:justify-end">
            <div
              className={`flex items-center space-x-2 px-4 py-2 rounded-xl font-mono text-base font-bold shadow-sm ${
                timeLeft < 180
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'bg-slate-900 text-yellow-300'
              }`}
            >
              <Clock className="w-4 h-4 text-party-gold" />
              <span>{formatTime(timeLeft)}</span>
            </div>

            <button
              onClick={() => handleSubmit(false)}
              disabled={submitting || isTimeUp}
              className="px-5 py-2.5 bg-party-red hover:bg-party-redDark text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center space-x-1.5 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang nộp...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Nộp bài thi</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Thanh tiến độ làm bài */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2 text-slate-600">
            <span>Tiến độ:</span>
            <span className="font-bold text-slate-900">
              {answeredCount} / {totalCount} câu
            </span>
          </div>
          <div className="w-48 bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className="bg-party-red h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            ></div>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Danh sách câu hỏi trắc nghiệm */}
      <div className="space-y-6">
        {exam?.questions.map((q, idx) => {
          const selectedAns = answers[q.q_id.toString()];
          const isAnswered = !!selectedAns;

          return (
            <div
              key={q.q_id}
              className={`bg-white rounded-2xl p-6 shadow-sm border transition-all ${
                isAnswered ? 'border-red-200 ring-1 ring-red-100' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start space-x-3">
                <span className="w-7 h-7 rounded-lg bg-party-red text-white text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-slate-900 leading-relaxed mb-4">
                    {q.content}
                  </h3>

                  {/* Danh sách phương án chọn lựa */}
                  <div className="space-y-2.5">
                    {q.options.map((opt, optIdx) => {
                      const letter = opt.substring(0, 1).toUpperCase(); // "A", "B", "C", "D"
                      const isChosen = selectedAns === letter;

                      return (
                        <div
                          key={optIdx}
                          onClick={() => handleSelectOption(q.q_id, letter)}
                          className={`p-3.5 rounded-xl border cursor-pointer text-xs transition-all flex items-start space-x-3 ${
                            isChosen
                              ? 'bg-red-50/80 border-party-red text-slate-900 shadow-sm font-medium'
                              : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100/80 hover:border-slate-300'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center text-[10px] font-bold flex-shrink-0 mt-0.5 ${
                              isChosen
                                ? 'bg-party-red border-party-red text-white'
                                : 'border-slate-400 text-slate-500 bg-white'
                            }`}
                          >
                            {letter}
                          </div>
                          <span className="leading-relaxed">{opt}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Nút nộp bài dưới cùng */}
      <div className="p-6 bg-white rounded-2xl shadow-sm border border-slate-200 text-center space-y-3">
        <button
          onClick={() => handleSubmit(false)}
          disabled={submitting || isTimeUp}
          className="px-8 py-3.5 bg-party-red hover:bg-party-redDark text-white text-sm font-bold rounded-xl shadow-lg transition-all inline-flex items-center space-x-2 disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Đang tính toán chữ ký & nộp bài thi...</span>
            </>
          ) : (
            <>
              <Send className="w-5 h-5" />
              <span>Hoàn tất & Nộp bài kiểm tra</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
