import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { Lecture } from '../types';
import { LECTURES_DATA } from '../data/lectures';
import { useStudyStore, REQUIRED_STUDY_MINUTES } from '../store/useStudyStore';
import { 
  ArrowLeft, Clock, CheckCircle2, ArrowRight, Video, 
  BookOpen, Sparkles, User, FileText 
} from 'lucide-react';

interface LecturesListProps {
  onSelectLecture: (lecture: Lecture) => void;
  onBackToHome: () => void;
  onGoToExam: () => void;
}

export const LecturesList: React.FC<LecturesListProps> = ({
  onSelectLecture,
  onBackToHome,
  onGoToExam,
}) => {
  const { 
    completedLectures, 
    watchedSeconds, 
    getTotalWatchedMinutes, 
    canTakeExam 
  } = useStudyStore();

  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [batchMeta, setBatchMeta] = useState<any | null>(null);

  useEffect(() => {
    api.getLectures()
      .then((data) => {
        if (Array.isArray(data)) setLectures(data);
      })
      .catch(() => {});
    api.getActiveBatch().then(setBatchMeta).catch(() => {});
  }, []);

  const totalMinutes = getTotalWatchedMinutes();
  const eligibleForExam = canTakeExam();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 secure-read-zone">
      {/* Thanh điều hướng quay lại & Tiến độ */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <button
          onClick={onBackToHome}
          className="inline-flex items-center space-x-2 text-xs font-bold text-slate-700 hover:text-party-red bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-sm transition-all hover:border-slate-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Trang Tổng quan</span>
        </button>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-sm flex items-center space-x-2">
            <Clock className="w-4 h-4 text-party-red" />
            <span className="text-slate-600">Thời gian đã học:</span>
            <span className="font-bold text-party-crimson">{totalMinutes} phút</span>
            <span className="text-slate-400">/ tối thiểu {REQUIRED_STUDY_MINUTES} phút</span>
          </div>

          <div className="bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-sm flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span className="text-slate-600">Đã hoàn thành:</span>
            <span className="font-bold text-emerald-700">{completedLectures.length} / {LECTURES_DATA.length} bài</span>
          </div>
        </div>
      </div>

      {/* Banner Tiêu đề Kho Bài Giảng */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center space-x-2 text-party-red bg-red-50 border border-red-200 px-3 py-1 rounded-full text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>CHƯƠNG TRÌNH HỌC TẬP CHÍNH THỨC</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {batchMeta?.lectures_title || 'Kho Bài Giảng Quán Triệt Nghị Quyết'} ({lectures.length} Chuyên Đề)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl leading-relaxed">
            {batchMeta?.lectures_subtitle || 'Đồng chí chọn từng bài giảng để xem video bài giảng trực tuyến và nghiên cứu văn kiện cốt lõi.'}
          </p>
        </div>

        {/* Nút tắt sang bài kiểm tra */}
        <button
          onClick={onGoToExam}
          className={`px-5 py-3 rounded-xl text-xs font-bold transition-all flex items-center space-x-2 shadow-sm ${
            eligibleForExam
              ? 'bg-party-red hover:bg-party-redDark text-white shadow-md'
              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>{eligibleForExam ? 'Đi tới Bài Kiểm Tra' : `Xem điều kiện kiểm tra (${totalMinutes}/${REQUIRED_STUDY_MINUTES}p)`}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Danh sách 4 bài giảng */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {lectures.map((lecture) => {
          const isCompleted = completedLectures.includes(lecture.id);
          const watchedSecs = watchedSeconds[lecture.id] || 0;
          const watchedMins = Math.floor(watchedSecs / 60);

          return (
            <div
              key={lecture.id}
              onClick={() => onSelectLecture(lecture)}
              className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 hover:border-party-red hover:shadow-lg transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div className="space-y-3.5">
                {/* Header Card */}
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase tracking-wider text-party-red bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg">
                    {lecture.code} • {lecture.resolution_number}
                  </span>
                  <span className="text-[11px] text-slate-500 flex items-center space-x-1 font-medium bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100 whitespace-nowrap shrink-0">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Thời lượng: {lecture.duration_minutes} phút</span>
                  </span>
                </div>

                {/* Tiêu đề bài giảng */}
                <h3 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-party-red transition-colors leading-snug">
                  {lecture.title}
                </h3>

                {/* Báo cáo viên */}
                <p className="text-xs text-slate-500 line-clamp-1 italic flex items-center space-x-1">
                  <User className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                  <span>Báo cáo: {lecture.lecturer}</span>
                </p>

                {/* Mô tả tóm tắt */}
                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {lecture.description}
                </p>

                {/* Thời gian đã theo dõi của bài giảng */}
                {watchedSecs > 0 && (
                  <div className="text-[11px] text-slate-500 flex items-center space-x-1.5 pt-1">
                    <span>Đã học bài này:</span>
                    <strong className="text-party-crimson">{watchedMins > 0 ? `${watchedMins} phút` : `${watchedSecs} giây`}</strong>
                  </div>
                )}
              </div>

              {/* Footer Card */}
              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <div>
                  {isCompleted ? (
                    <span className="inline-flex items-center space-x-1 text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Đã hoàn thành</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center space-x-1 text-slate-400 text-xs font-medium">
                      <Video className="w-4 h-4" />
                      <span>Chưa hoàn thành</span>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="px-4 py-2 bg-slate-100 group-hover:bg-party-red text-slate-700 group-hover:text-white text-xs font-bold rounded-xl transition-all flex items-center space-x-1.5 shadow-sm"
                >
                  <span>{isCompleted ? 'Xem lại bài giảng' : 'Bấm vào học'}</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
