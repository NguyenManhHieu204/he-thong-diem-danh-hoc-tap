import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { useAuthStore } from '../store/useAuthStore';
import { LECTURES_DATA } from '../data/lectures';
import type { AttendanceStatus, SubmissionResult, Lecture } from '../types';
import { useStudyStore, REQUIRED_STUDY_MINUTES } from '../store/useStudyStore';
import { formatDeviceName, formatAttendanceDateTime } from '../utils/device';
import {
  BookOpen,
  Award,
  Clock,
  CheckCircle2,
  ArrowRight,
  Monitor,
  Sparkles,
  Calendar,
  Lock,
  CheckSquare,
  PlayCircle,
  Video,
} from 'lucide-react';

interface HomeHubProps {
  onSelectLecture: (lecture: Lecture) => void;
  onGoToLectures: () => void;
  onGoToExams: () => void;
  onViewCertificate: () => void;
  lastSubmission: SubmissionResult | null;
}

export const HomeHub: React.FC<HomeHubProps> = ({
  onSelectLecture,
  onGoToLectures,
  onGoToExams,
  onViewCertificate,
  lastSubmission,
}) => {
  const { user } = useAuthStore();
  const [attendance, setAttendance] = useState<AttendanceStatus | null>(null);
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [activeExam, setActiveExam] = useState<any | null>(null);
  const [examStats, setExamStats] = useState<{ total: number; passed: number }>({ total: 0, passed: 0 });

  const {
    completedLectures,
    watchedSeconds,
    getTotalWatchedSeconds,
    getTotalWatchedMinutes,
    canTakeExam,
    syncWithServer,
  } = useStudyStore();

  useEffect(() => {
    api.getAttendanceStatus()
      .then(setAttendance)
      .catch((err) => console.error(err));

    api.getLectures()
      .then((data) => {
        if (Array.isArray(data)) setLectures(data);
      })
      .catch(() => {});

    api.getActiveExam()
      .then(setActiveExam)
      .catch(() => {});

    api.getExams()
      .then(async (list) => {
        if (!Array.isArray(list)) return;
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

    api.getStudyProgress()
      .then((prog) => {
        if (prog) syncWithServer(prog);
      })
      .catch((err) => console.error(err));
  }, []);

  const batchLectureIds = new Set(lectures.map((l) => l.id));
  const batchCompletedCount = completedLectures.filter((id) => batchLectureIds.has(id)).length;
  const batchTotalSeconds = Object.entries(watchedSeconds).reduce(
    (sum, [lid, sec]) => (batchLectureIds.has(lid) ? sum + (sec || 0) : sum),
    0
  );
  const totalSeconds = batchTotalSeconds;
  const totalMinutes = Math.floor(batchTotalSeconds / 60);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const studyTimeFormatted =
    hours > 0
      ? `${hours} giờ ${mins.toString().padStart(2, '0')} phút`
      : `${mins} phút ${secs.toString().padStart(2, '0')} giây`;

  const isEligible = canTakeExam();

  const { fullStr: attendanceDateTimeStr } = formatAttendanceDateTime(
    attendance?.first_login_at || new Date()
  );
  const deviceDetailStr = formatDeviceName(attendance?.user_agent);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8 secure-read-zone">
      {/* 1. BANNER CHÀO MỪNG & TỔNG QUAN THỜI GIAN ĐÃ HỌC */}
      <div className="bg-gradient-to-br from-red-900 via-party-red to-party-crimson rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-4 top-1/2 -translate-y-1/2 opacity-10 pointer-events-none select-none">
          <span className="text-[140px] font-black text-yellow-300 leading-none">★</span>
        </div>

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-2.5">
            <div className="inline-flex items-center space-x-2 bg-yellow-400/20 text-yellow-200 px-3 py-1 rounded-full text-xs font-bold border border-yellow-300/30">
              <Sparkles className="w-3.5 h-3.5" />
              <span>HỘI NGHỊ TRUNG ƯƠNG 8 KHÓA XIII</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Kính chào đồng chí {user?.full_name}
            </h1>
            <p className="text-xs sm:text-sm text-red-100 leading-relaxed">
              Đơn vị: <span className="font-bold text-yellow-200">{user?.branch_name || user?.branch_id}</span>
            </p>

            {/* Thông tin điểm danh gọn gàng */}
            <div className="pt-2 flex flex-wrap gap-3 text-[11px] text-red-100">
              <span className="inline-flex items-center space-x-1.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/15">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                <span>Đã điểm danh: <strong className="text-white">{attendanceDateTimeStr}</strong></span>
              </span>
              <span className="inline-flex items-center space-x-1.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/15">
                <Monitor className="w-3.5 h-3.5 text-yellow-200" />
                <span className="text-white">{deviceDetailStr}</span>
              </span>
            </div>
          </div>

          {/* TỔNG QUAN TIẾN ĐỘ & SỐ GIỜ ĐÃ HỌC */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl p-4 space-y-1">
              <div className="flex items-center space-x-1.5 text-yellow-200 text-xs font-semibold">
                <Clock className="w-4 h-4" />
                <span>Tổng thời gian đã học</span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {studyTimeFormatted}
              </div>
              <div className="text-[11px] text-red-100">
                {isEligible ? (
                  <span className="text-emerald-300 font-bold">✓ Đã đạt điều kiện (≥ {REQUIRED_STUDY_MINUTES}p)</span>
                ) : (
                  <span>Cần tối thiểu {REQUIRED_STUDY_MINUTES} phút để thi</span>
                )}
              </div>
            </div>

            <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl p-4 space-y-1">
              <div className="flex items-center space-x-1.5 text-yellow-200 text-xs font-semibold">
                <BookOpen className="w-4 h-4" />
                <span>Bài học hoàn thành</span>
              </div>
              <div className="text-xl sm:text-2xl font-black text-white">
                {batchCompletedCount} / {lectures.length} <span className="text-sm font-semibold">bài</span>
              </div>
              <div className="text-[11px] text-red-100">
                {examStats.total > 0 ? (
                  <span className="text-emerald-300 font-bold">
                    ✓ Đã thi: {examStats.passed} / {examStats.total} bài
                  </span>
                ) : (
                  <span>Chưa làm bài kiểm tra</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. DANH SÁCH BÀI HỌC (HIỂN THỊ TRỰC TIẾP ĐỂ BẤM VÀO RA BÀI HỌC NGAY) */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight flex items-center space-x-2">
              <Video className="w-5 h-5 text-party-red" />
              <span>Danh Sách Bài Học Nghị Quyết ({lectures.length} Chuyên Đề)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bấm trực tiếp vào từng bài học bên dưới để mở video bài giảng và tài liệu
            </p>
          </div>
          <button
            onClick={onGoToLectures}
            className="text-xs font-bold text-party-red hover:underline inline-flex items-center space-x-1 self-start sm:self-auto"
          >
            <span>Xem tất cả bài học</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {lectures.map((lecture) => {
            const isCompleted = completedLectures.includes(lecture.id);
            const watchedSecs = watchedSeconds[lecture.id] || 0;
            const watchedMins = Math.floor(watchedSecs / 60);

            return (
              <div
                key={lecture.id}
                onClick={() => onSelectLecture(lecture)}
                className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 hover:border-party-red hover:shadow-lg transition-all cursor-pointer group flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-party-red bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
                      Bài {lecture.order} • {lecture.resolution_number}
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium flex items-center space-x-1">
                      <Clock className="w-3 h-3" />
                      <span>{lecture.duration_minutes}p</span>
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-party-red transition-colors line-clamp-2 leading-snug">
                    {lecture.title}
                  </h3>

                  <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                    {lecture.description}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  {isCompleted ? (
                    <span className="inline-flex items-center space-x-1 text-emerald-700 text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Đã xong</span>
                    </span>
                  ) : watchedSecs > 0 ? (
                    <span className="text-[11px] font-semibold text-amber-700">
                      Đã học {watchedMins > 0 ? `${watchedMins}p` : `${watchedSecs}s`}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">Chưa học</span>
                  )}

                  <span className="inline-flex items-center space-x-1 text-xs font-bold text-party-red group-hover:translate-x-0.5 transition-transform">
                    <PlayCircle className="w-4 h-4" />
                    <span>Vào học</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. BÀI KIỂM TRA NHẬN THỨC */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-start space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0">
            <CheckSquare className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base sm:text-lg font-black text-slate-900">
                Bài Kiểm Tra Nhận Thức Nghị Quyết
              </h3>
              {isEligible ? (
                <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                  ĐỦ ĐIỀU KIỆN THI
                </span>
              ) : (
                <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full inline-flex items-center space-x-1">
                  <Lock className="w-3 h-3" />
                  <span>CẦN HỌC THÊM {Math.max(0, REQUIRED_STUDY_MINUTES - totalMinutes)} PHÚT</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              Hoàn thành bài giảng và bấm vào để xem danh sách các bộ đề kiểm tra, làm bài và nhận Giấy chứng nhận điện tử QR Code.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onGoToExams}
          className="w-full md:w-auto px-6 py-3 bg-party-red hover:bg-party-redDark text-white text-xs sm:text-sm font-bold rounded-2xl transition-all flex items-center justify-center space-x-2 shadow-md flex-shrink-0"
        >
          <span>Vào Bài Kiểm Tra</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
