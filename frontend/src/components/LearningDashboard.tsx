import React, { useState, useEffect, useRef } from 'react';
import { api } from '../api/client';
import { useAuthStore } from '../store/useAuthStore';
import type { AttendanceStatus } from '../types';
import { Clock, ShieldCheck, Monitor, Play, Pause, AlertTriangle, BookOpen, ArrowRight, CheckCircle2 } from 'lucide-react';

interface LearningDashboardProps {
  onStartExam: () => void;
}

export const LearningDashboard: React.FC<LearningDashboardProps> = ({ onStartExam }) => {
  const { user } = useAuthStore();
  const [attendance, setAttendance] = useState<AttendanceStatus | null>(null);
  const [loading, setLoading] = useState(true);

  // Video Anti-Fast-Forward state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [maxTimeWatched, setMaxTimeWatched] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seekWarning, setSeekWarning] = useState(false);

  useEffect(() => {
    api.getAttendanceStatus()
      .then((data) => setAttendance(data))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  // Kiểm soát tua nhanh Video theo SRS: "Khóa tua nhanh, khóa chuột phải"
  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const curr = videoRef.current.currentTime;
    setCurrentTime(curr);
    if (curr > maxTimeWatched) {
      setMaxTimeWatched(curr);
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

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8 secure-read-zone" onContextMenu={(e) => e.preventDefault()}>
      {/* 1. THẺ GHI NHẬN ĐIỂM DANH TỰ ĐỘNG THEO SRS */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center space-x-3.5">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-lg font-bold text-slate-900">Điểm Danh Học Tập Thành Công</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wider">
                  ĐÃ XÁC NHẬN
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Đồng chí <span className="font-semibold text-slate-800">{user?.full_name}</span> ({user?.branch_name || user?.branch_id})
              </p>
            </div>
          </div>

          {/* Dữ liệu Giám sát & An ninh: Timestamp, IP, Thiết bị */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs w-full md:w-auto">
            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                <Clock className="w-3.5 h-3.5 text-party-red" />
                <span className="text-[11px] font-medium">Thời gian điểm danh</span>
              </div>
              <div className="font-bold text-slate-800">
                {attendance?.first_login_at
                  ? new Date(attendance.first_login_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                  : 'Vừa xong'}
              </div>
            </div>

            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
              <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-[11px] font-medium">Địa chỉ IP kết nối</span>
              </div>
              <div className="font-bold text-slate-800 font-mono">
                {attendance?.ip_address || '127.0.0.1'}
              </div>
            </div>

            <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 col-span-2 sm:col-span-1">
              <div className="flex items-center space-x-1.5 text-slate-500 mb-1">
                <Monitor className="w-3.5 h-3.5 text-blue-600" />
                <span className="text-[11px] font-medium">Thiết bị ghi nhận</span>
              </div>
              <div className="font-semibold text-slate-800 truncate max-w-[140px]" title={attendance?.user_agent}>
                {attendance?.user_agent?.includes('Windows') ? 'PC / Windows' : 'Di động / Mobile'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. TRÌNH CHIẾU TÀI LIỆU & VIDEO BÀI GIẢNG (KHÓA TUA NHANH, KHÓA CHUỘT PHẢI) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Cột trái: Video bài giảng có kiểm soát */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-2xl overflow-hidden shadow-sm border border-slate-200">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Play className="w-4 h-4 text-party-gold" />
                <span className="text-xs font-bold uppercase tracking-wide">
                  Video Bài Giảng Quán Triệt Nghị Quyết
                </span>
              </div>
              <span className="text-[11px] bg-red-900/60 text-yellow-200 px-2 py-0.5 rounded border border-red-500/30">
                Khóa tính năng tua nhanh
              </span>
            </div>

            {/* Video Container với Anti-Fast-Forward */}
            <div className="relative bg-black aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                src="https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4"
                onTimeUpdate={handleTimeUpdate}
                onSeeking={handleSeeking}
                onLoadedMetadata={() => setDuration(videoRef.current?.duration || 600)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                controlsList="nodownload noplaybackrate"
                disablePictureInPicture
                className="w-full h-full object-contain pointer-events-auto"
              />

              {/* Cảnh báo khi người dùng cố tình tua */}
              {seekWarning && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-600/95 text-white px-4 py-2 rounded-xl text-xs font-semibold shadow-2xl flex items-center space-x-2 backdrop-blur animate-bounce z-20">
                  <AlertTriangle className="w-4 h-4 text-party-gold flex-shrink-0" />
                  <span>Quy định: Vui lòng xem tuần tự bài giảng, không được tua nhanh!</span>
                </div>
              )}
            </div>

            {/* Thanh điều khiển video chống tua */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                onClick={togglePlay}
                className="px-4 py-2 bg-party-red hover:bg-party-redDark text-white text-xs font-bold rounded-lg flex items-center space-x-1.5 transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{isPlaying ? 'Tạm dừng' : 'Xem bài giảng'}</span>
              </button>

              <div className="flex items-center space-x-3 text-xs text-slate-600 font-mono">
                <span>{formatTime(currentTime)}</span>
                <span className="text-slate-400">/</span>
                <span>{formatTime(duration || 600)}</span>
              </div>

              {/* Thanh tiến độ học tập thực tế */}
              <div className="text-xs text-slate-600 flex items-center space-x-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Đã học:</span>
                <span className="font-bold text-party-red">
                  {Math.round(((maxTimeWatched) / (duration || 600)) * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Nút Chuyển sang Làm bài thi */}
          <div className="p-5 bg-gradient-to-r from-red-50 to-amber-50 rounded-2xl border border-red-200 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Đã sẵn sàng Kiểm tra Nhận thức?
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Bài thi gồm 10 câu trắc nghiệm ngẫu nhiên, thời gian 15 phút được kiểm soát từ máy chủ.
              </p>
            </div>
            <button
              onClick={onStartExam}
              className="w-full sm:w-auto px-6 py-3 bg-party-red hover:bg-party-redDark text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center space-x-2"
            >
              <span>Vào Làm Bài Kiểm Tra</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Cột phải: Tài liệu văn kiện tóm tắt */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <div className="flex items-center space-x-2 pb-3 mb-3 border-b border-slate-100">
              <BookOpen className="w-5 h-5 text-party-red" />
              <h3 className="text-sm font-bold text-slate-900 uppercase">Tóm Tắt Nghị Quyết TW 8</h3>
            </div>

            <div className="space-y-4 text-xs text-slate-700 leading-relaxed max-h-[520px] overflow-y-auto pr-2">
              <div className="p-3 bg-red-50/60 rounded-xl border border-red-100">
                <h4 className="font-bold text-party-crimson mb-1">
                  1. Nghị quyết 43-NQ/TW: Đại đoàn kết toàn dân tộc
                </h4>
                <p>
                  Tiếp tục phát huy truyền thống, sức mạnh đại đoàn kết toàn dân tộc, xây dựng đất nước ngày càng phồn vinh, hạnh phúc. Lấy lợi ích quốc gia - dân tộc làm trọng tâm.
                </p>
              </div>

              <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-100">
                <h4 className="font-bold text-blue-900 mb-1">
                  2. Nghị quyết 42-NQ/TW: Đổi mới chính sách xã hội
                </h4>
                <p>
                  Nâng cao chất lượng chính sách xã hội, đáp ứng yêu cầu sự nghiệp xây dựng và bảo vệ Tổ quốc. Đặt con người vào vị trí trung tâm, bảo đảm an sinh bền vững.
                </p>
              </div>

              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100">
                <h4 className="font-bold text-emerald-900 mb-1">
                  3. Nghị quyết 44-NQ/TW: Bảo vệ Tổ quốc từ sớm, từ xa
                </h4>
                <p>
                  Chiến lược bảo vệ Tổ quốc trong tình hình mới. Giữ nước từ khi nước chưa nguy, kết hợp chặt chẽ giữa quốc phòng - an ninh với phát triển kinh tế - xã hội.
                </p>
              </div>

              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-100">
                <h4 className="font-bold text-amber-900 mb-1">
                  4. Nghị quyết 45-NQ/TW: Xây dựng đội ngũ trí thức
                </h4>
                <p>
                  Tiếp tục xây dựng và phát huy vai trò của đội ngũ trí thức đáp ứng yêu cầu phát triển đất nước nhanh và bền vững trong giai đoạn mới.
                </p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-400 text-center">
              * Toàn bộ tài liệu được bảo vệ bản quyền & chống sao chép trái phép.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
