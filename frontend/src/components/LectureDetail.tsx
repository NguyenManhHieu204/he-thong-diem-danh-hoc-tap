import React, { useState, useRef, useEffect } from 'react';
import { Lecture } from '../types';
import { useStudyStore } from '../store/useStudyStore';
import { api } from '../api/client';
import { 
  ArrowLeft, Play, Pause, AlertTriangle, BookOpen, Clock, 
  CheckCircle2, ArrowRight, Video, User, Check, Sparkles 
} from 'lucide-react';

interface LectureDetailProps {
  lecture: Lecture;
  totalLectures: number;
  onBack: () => void;
  onNextLecture?: () => void;
  onGoToExam: () => void;
}

export const LectureDetail: React.FC<LectureDetailProps> = ({
  lecture,
  totalLectures,
  onBack,
  onNextLecture,
  onGoToExam,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [maxTimeWatched, setMaxTimeWatched] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seekWarning, setSeekWarning] = useState(false);
  const [showAllCompletedAlert, setShowAllCompletedAlert] = useState(false);
  const lastHeartbeatRef = useRef<number>(0);

  const { 
    watchedSeconds, 
    updateWatchedSeconds, 
    markCompleted, 
    completedLectures 
  } = useStudyStore();

  const isCompleted = completedLectures.includes(lecture.id);
  const isLastLecture = lecture.order === totalLectures; // Đang ở bài giảng số 4 (cuối cùng)

  useEffect(() => {
    // Reset video state when switching lecture
    setIsPlaying(false);
    const savedWatched = watchedSeconds[lecture.id] || 0;
    setMaxTimeWatched(savedWatched);
    setCurrentTime(0);
    setShowAllCompletedAlert(false);
  }, [lecture.id]);

  // Kiểm soát tua nhanh Video theo SRS: "Khóa tua nhanh, khóa chuột phải"
  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const curr = videoRef.current.currentTime;
    setCurrentTime(curr);

    if (curr > maxTimeWatched) {
      setMaxTimeWatched(curr);
      // Ghi nhận tích lũy thời gian học thực tế vào Store
      updateWatchedSeconds(lecture.id, curr);
    }

    // Gửi Heartbeat lên Server mỗi 15 giây để Máy chủ xác thực thời gian học thực tế
    if (curr - lastHeartbeatRef.current >= 15 || (curr > 5 && lastHeartbeatRef.current === 0)) {
      lastHeartbeatRef.current = curr;
      api.sendStudyHeartbeat(lecture.id, curr, duration || lecture.duration_minutes * 60).catch(() => {});
    }

    // Đánh dấu hoàn thành khi xem trên 90%
    if (duration > 0 && curr / duration > 0.9 && !isCompleted) {
      markCompleted(lecture.id);
    }
  };

  const handleSeeking = () => {
    if (!videoRef.current) return;
    // Nếu người dùng cố ý kéo thanh trượt vượt quá thời gian đã xem thực tế
    if (videoRef.current.currentTime > maxTimeWatched + 1) {
      videoRef.current.currentTime = maxTimeWatched;
      setSeekWarning(true);
      setTimeout(() => setSeekWarning(false), 3500);
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const getYouTubeEmbedUrl = (url?: string): string | null => {
    if (!url) return null;
    const match = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return match ? `https://www.youtube.com/embed/${match[1]}?rel=0&modestbranding=1` : null;
  };

  const youtubeEmbedUrl = getYouTubeEmbedUrl(lecture.video_url);

  useEffect(() => {
    if (!youtubeEmbedUrl) return;
    const totalSecs = (lecture.duration_minutes || 25) * 60;
    setDuration(totalSecs);
    const timer = setInterval(() => {
      setCurrentTime((prev) => {
        const next = prev + 1;
        setMaxTimeWatched((m) => Math.max(m, next));
        if (next >= totalSecs * 0.9 && !isCompleted) {
          markCompleted(lecture.id);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [youtubeEmbedUrl, lecture.id, lecture.duration_minutes, isCompleted, markCompleted]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const watchedPercent = duration > 0 ? Math.min(100, Math.round((maxTimeWatched / duration) * 100)) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 secure-read-zone" onContextMenu={(e) => e.preventDefault()}>
      {/* Nút quay lại & Breadcrumb */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center space-x-2 text-xs font-bold text-slate-700 hover:text-party-red bg-white border border-slate-200 px-3.5 py-2 rounded-xl shadow-sm transition-all hover:border-slate-300"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Danh sách Bài giảng</span>
        </button>

        <div className="flex items-center space-x-2 text-xs">
          {isCompleted ? (
            <span className="inline-flex items-center space-x-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Đã hoàn thành bài học này</span>
            </span>
          ) : (
            <span className="inline-flex items-center space-x-1 text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg font-semibold">
              <span>Đang học ({watchedPercent}%)</span>
            </span>
          )}
        </div>
      </div>

      {/* Thông báo chúc mừng khi hoàn thành chuyên đề cuối cùng (Chuyên đề 4) */}
      {showAllCompletedAlert && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl text-emerald-900 text-xs sm:text-sm flex items-start space-x-3 shadow-md animate-fade-in">
          <Sparkles className="w-6 h-6 text-emerald-600 flex-shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold text-base text-emerald-800">
              Chúc mừng đồng chí đã hoàn thành toàn bộ 4 chuyên đề bài giảng!
            </h4>
            <p className="text-slate-600">
              Đồng chí đã theo dõi đầy đủ các chuyên đề Nghị quyết Hội nghị TW 8. Đồng chí có thể xem lại bài giảng bất cứ lúc nào hoặc chuyển sang mục **Bài kiểm tra** để thực hiện bài trắc nghiệm nhận thức.
            </p>
          </div>
        </div>
      )}

      {/* Header Bài giảng */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-party-red bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg">
            {lecture.code} • {lecture.resolution_number}
          </span>
          <span className="text-xs text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg font-medium flex items-center space-x-1">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Thời lượng: {lecture.duration_minutes} phút</span>
          </span>
        </div>
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
          {lecture.title}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 flex items-center space-x-1.5 pt-1">
          <User className="w-4 h-4 text-slate-400 flex-shrink-0" />
          <span>Báo cáo viên: <strong className="text-slate-800">{lecture.lecturer}</strong></span>
        </p>
      </div>

      {/* Khung video và tài liệu */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Cột trái: Trình chiếu Video có kiểm soát chống tua */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-200">
            <div className="p-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Video className="w-4 h-4 text-yellow-300" />
                <span className="text-xs font-bold uppercase tracking-wide">
                  Video Bài Giảng Trực Tuyến
                </span>
              </div>
              <span className="text-[10px] bg-red-900/80 text-yellow-200 px-2 py-0.5 rounded border border-red-500/30">
                Khóa tính năng tua nhanh
              </span>
            </div>

            {/* Video Container với Anti-Fast-Forward */}
            <div className="relative bg-black aspect-video flex items-center justify-center">
              {youtubeEmbedUrl ? (
                <iframe
                  src={youtubeEmbedUrl}
                  title={lecture.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                key={lecture.id}
                ref={videoRef}
                src={lecture.video_url}
                playsInline
                preload="auto"
                onError={(e) => {
                  const vid = e.currentTarget;
                  if (!vid.src.includes('flower.mp4')) {
                    vid.src = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';
                    vid.load();
                  }
                }}
                onTimeUpdate={handleTimeUpdate}
                onSeeking={handleSeeking}
                onLoadedMetadata={() => setDuration(videoRef.current?.duration || lecture.duration_minutes * 60)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                controlsList="nodownload noplaybackrate"
                disablePictureInPicture
                className="w-full h-full object-contain pointer-events-auto"
              />
              )}

              {/* Cảnh báo khi người dùng cố tình tua */}
              {seekWarning && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-600/95 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-2xl flex items-center space-x-2 backdrop-blur animate-bounce z-20">
                  <AlertTriangle className="w-4 h-4 text-yellow-300 flex-shrink-0" />
                  <span>Quy định: Vui lòng xem tuần tự bài giảng, không được tua nhanh!</span>
                </div>
              )}
            </div>

            {/* Thanh điều khiển video chống tua */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                onClick={togglePlay}
                className="px-4 py-2 bg-party-red hover:bg-party-redDark text-white text-xs font-bold rounded-xl flex items-center space-x-1.5 transition-colors shadow-sm"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Tạm dừng' : 'Xem bài giảng'}</span>
              </button>

              <div className="flex items-center space-x-3 text-xs text-slate-600 font-mono">
                <span>{formatTime(currentTime)}</span>
                <span className="text-slate-400">/</span>
                <span>{formatTime(duration || lecture.duration_minutes * 60)}</span>
              </div>

              {/* Tiến độ đã xem thực tế */}
              <div className="text-xs text-slate-600 flex items-center space-x-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Đã xem:</span>
                <span className="font-bold text-party-red">
                  {watchedPercent}%
                </span>
              </div>
            </div>
          </div>

          {/* Điều hướng bài học - Xử lý thông minh khi ở chuyên đề 4 */}
          <div className="p-5 bg-gradient-to-r from-red-50 to-amber-50 rounded-2xl border border-red-200 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {isLastLecture ? 'Đã đến chuyên đề cuối cùng (4/4)' : 'Tiếp tục chương trình học tập'}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {isLastLecture
                  ? 'Đồng chí đã học hết 4 bài giảng. Có thể ôn lại hoặc vào xem mục Bài kiểm tra.'
                  : 'Đồng chí có thể chuyển sang chuyên đề tiếp theo hoặc quay lại danh sách bài giảng.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 w-full sm:w-auto">
              {!isLastLecture && onNextLecture ? (
                <button
                  onClick={onNextLecture}
                  className="flex-1 sm:flex-none px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-1.5 shadow-sm"
                >
                  <span>Chuyên đề tiếp theo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  onClick={() => setShowAllCompletedAlert(true)}
                  className="flex-1 sm:flex-none px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center space-x-1.5 shadow-sm"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Hoàn thành tất cả chuyên đề</span>
                </button>
              )}

              <button
                onClick={onGoToExam}
                className="flex-1 sm:flex-none px-5 py-2.5 bg-party-red hover:bg-party-redDark text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center justify-center space-x-1.5"
              >
                <span>Chuyển sang Bài Kiểm Tra</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Cột phải: Nội dung trọng tâm của chính bài giảng đó */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4">
            <div className="flex items-center space-x-2 pb-3 border-b border-slate-100">
              <BookOpen className="w-5 h-5 text-party-red" />
              <h3 className="text-sm font-bold text-slate-900 uppercase">Nội Dung Trọng Tâm Bài Giảng</h3>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed italic bg-slate-50 p-3 rounded-xl border border-slate-100">
              "{lecture.description}"
            </p>

            <div className="space-y-3 pt-1">
              <h4 className="text-xs font-bold text-party-crimson uppercase tracking-wider">
                Các Luận Điểm Cốt Lõi Cần Nắm Vững:
              </h4>
              <div className="space-y-2.5">
                {lecture.key_points.map((pt, idx) => (
                  <div key={idx} className="p-3 bg-red-50/50 rounded-xl border border-red-100 text-xs text-slate-700 flex items-start space-x-2.5">
                    <span className="w-5 h-5 rounded-full bg-party-red text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{pt}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-400 text-center">
              * Tài liệu nội bộ quán triệt Nghị quyết - Khóa sao chép & chuột phải.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
