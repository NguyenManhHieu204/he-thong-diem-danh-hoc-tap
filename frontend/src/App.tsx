import React, { useState, useEffect } from 'react';
import { useAuthStore } from './store/useAuthStore';
import { initAntiDevToolsProtection, initSingleTabProtection } from './api/security';
import { Navbar, TabType } from './components/Navbar';
import { SmartLogin } from './components/SmartLogin';
import { HomeHub } from './components/HomeHub';
import { LecturesList } from './components/LecturesList';
import { LectureDetail } from './components/LectureDetail';
import { ExamsList } from './components/ExamsList';
import { ExamView } from './components/ExamView';
import { Certificate } from './components/Certificate';
import { AdminDashboard } from './components/AdminDashboard';
import { GlobalDialog } from './components/GlobalDialog';
import { LECTURES_DATA } from './data/lectures';
import { api } from './api/client';
import { useStudyStore, REQUIRED_STUDY_MINUTES } from './store/useStudyStore';
import { useDialogStore } from './store/useDialogStore';
import type { SubmissionResult, Lecture, Exam } from './types';

export const App: React.FC = () => {
  const { isAuthenticated, user } = useAuthStore();
  const [currentTab, setCurrentTab] = useState<TabType>('home');
  const [selectedLecture, setSelectedLecture] = useState<Lecture | null>(null);
  const [activeExamLectureId, setActiveExamLectureId] = useState<string | null>(null);
  const [exam, setExam] = useState<Exam | null>(null);
  const [lastSubmission, setLastSubmission] = useState<SubmissionResult | null>(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setCurrentTab('home');
    } else if (user?.role === 'ADMIN') {
      setCurrentTab('admin');
    } else if (currentTab === 'admin') {
      setCurrentTab('home');
    }
  }, [isAuthenticated, user?.role]);

  useEffect(() => {
    // Khởi tạo bảo mật chống dịch ngược, Anti-DevTools
    initAntiDevToolsProtection();
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    const cleanupTabLock = initSingleTabProtection(user.id);
    return () => {
      cleanupTabLock();
    };
  }, [isAuthenticated, user?.id]);

  // Kiểm tra đề thi và kết quả nộp bài khi đã đăng nhập
  useEffect(() => {
    if (!isAuthenticated) {
      setLastSubmission(null);
      setExam(null);
      return;
    }
    setLastSubmission(null);
    api.getActiveExam()
      .then((examData) => {
        setExam(examData);
        return api.getMyResult(examData.id);
      })
      .then((res) => {
        if (res.has_submitted && res.submission) {
          setLastSubmission(res.submission);
        } else {
          setLastSubmission(null);
        }
      })
      .catch(() => {
        setLastSubmission(null);
      });

    // Giữ kết nối server luôn thức mỗi 5 phút khi người dùng đang mở trang
    const keepAlive = setInterval(() => {
      fetch('https://he-thong-diem-danh-backend.onrender.com/api/health').catch(() => {});
    }, 5 * 60 * 1000);
    return () => clearInterval(keepAlive);
  }, [isAuthenticated, user?.id]);

  // Chọn bài giảng để học
  const handleSelectLecture = (lecture: Lecture) => {
    setSelectedLecture(lecture);
    setCurrentTab('lecture_detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Chuyển sang bài giảng tiếp theo (Không tự động nhảy ra bài kiểm tra ở chuyên đề 4)
  const handleNextLecture = () => {
    if (!selectedLecture) return;
    const currentIndex = LECTURES_DATA.findIndex((l) => l.id === selectedLecture.id);
    if (currentIndex >= 0 && currentIndex < LECTURES_DATA.length - 1) {
      const next = LECTURES_DATA[currentIndex + 1];
      setSelectedLecture(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Điều hướng
  const handleGoToLectures = () => {
    setCurrentTab('lectures');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToExams = () => {
    setCurrentTab('exams');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartExam = async (lectureId?: string, selectedExam?: Exam) => {
    const { canTakeExam, getTotalWatchedMinutes } = useStudyStore.getState();
    if (!canTakeExam()) {
      const watched = getTotalWatchedMinutes();
      await useDialogStore.getState().showAlert(
        'Chưa đủ điều kiện làm bài kiểm tra',
        `Đồng chí cần học tối thiểu ${REQUIRED_STUDY_MINUTES} phút bài giảng trước khi làm bài kiểm tra (hiện tại đã học: ${watched} phút).`,
        'warning'
      );
      setCurrentTab('exams');
      return;
    }
    if (selectedExam) {
      setExam(selectedExam);
    } else {
      setExam(null);
    }
    setActiveExamLectureId(lectureId || null);
    setCurrentTab('exam_taking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExamSubmitted = (result: SubmissionResult) => {
    setLastSubmission(result);
    setCurrentTab('certificate');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToHome = () => {
    setCurrentTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-red-50/40 flex flex-col justify-between">
        <header className="bg-white/80 backdrop-blur-md border-b border-slate-200/80 py-3.5 px-6 text-center sticky top-0 z-20">
          <div className="inline-flex items-center space-x-2.5">
            <span className="w-8 h-8 rounded-xl bg-party-red text-party-gold font-black text-base flex items-center justify-center shadow-sm">
              ★
            </span>
            <span className="text-sm sm:text-base font-black uppercase tracking-wider text-slate-900">
              Đảng Bộ Xã Thuận Hạnh
            </span>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <SmartLogin />
        </main>

        <footer className="py-4 text-center text-xs text-slate-400">
          <p>© 2026 Đảng ủy Xã Thuận Hạnh.</p>
        </footer>
        <GlobalDialog />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Navbar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        hasPassedExam={lastSubmission?.status === 'PASSED'}
      />

      <main className="flex-1 pb-12">
        {/* 1. TRANG CHỦ: HIỂN THỊ TỔNG QUAN GIỜ HỌC, DANH SÁCH BÀI HỌC & BÀI KIỂM TRA */}
        {currentTab === 'home' && (
          <HomeHub
            onSelectLecture={handleSelectLecture}
            onGoToLectures={handleGoToLectures}
            onGoToExams={handleGoToExams}
            onViewCertificate={() => setCurrentTab('certificate')}
            lastSubmission={lastSubmission}
          />
        )}

        {/* 2. CHỨC NĂNG BÀI GIẢNG: BẤM VÀO MỚI HIỆN RA DANH SÁCH 4 BÀI GIẢNG */}
        {currentTab === 'lectures' && (
          <LecturesList
            onSelectLecture={handleSelectLecture}
            onBackToHome={handleBackToHome}
            onGoToExam={handleGoToExams}
          />
        )}

        {/* 3. CHI TIẾT BÀI GIẢNG ĐÃ CHỌN */}
        {currentTab === 'lecture_detail' && selectedLecture && (
          <LectureDetail
            lecture={selectedLecture}
            totalLectures={LECTURES_DATA.length}
            onBack={handleGoToLectures}
            onNextLecture={handleNextLecture}
            onGoToExam={() => handleStartExam(selectedLecture.id)}
          />
        )}

        {/* 4. CHỨC NĂNG BÀI KIỂM TRA: BẤM VÀO MỚI HIỆN RA BÀI KIỂM TRA VÀ ĐIỀU KIỆN ĐÃ HỌC ÍT NHẤT 10 PHÚT */}
        {currentTab === 'exams' && (
          <ExamsList
            exam={exam}
            lastSubmission={lastSubmission}
            onBackToHome={handleBackToHome}
            onStartExam={(selectedExam) => handleStartExam(undefined, selectedExam)}
            onViewCertificate={() => setCurrentTab('certificate')}
            onGoToLectures={handleGoToLectures}
          />
        )}

        {/* 5. MÀN HÌNH LÀM BÀI KIỂM TRA TRẮC NGHIỆM */}
        {currentTab === 'exam_taking' && (
          <ExamView
            lectureId={activeExamLectureId}
            selectedExam={exam}
            onExamSubmitted={handleExamSubmitted}
            onBackToLearning={handleGoToExams}
          />
        )}

        {/* 6. GIẤY CHỨNG NHẬN ĐIỆN TỬ */}
        {currentTab === 'certificate' && (
          <Certificate
            result={lastSubmission}
            onBackToLearning={() => setCurrentTab('exams')}
          />
        )}

        {/* 7. GIAO DIỆN QUẢN TRỊ VIÊN (CHỈ DÀNH CHO ADMIN) */}
        {currentTab === 'admin' && user?.role === 'ADMIN' && <AdminDashboard />}
      </main>

      <footer className="pt-4 pb-20 md:pb-4 text-center text-xs text-slate-500 bg-white border-t border-slate-200 no-print">
        <p>© 2026 Hệ thống Học tập Nghị quyết Đảng bộ Xã Thuận Hạnh.</p>
      </footer>
      <GlobalDialog />
    </div>
  );
};

export default App;
