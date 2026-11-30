import React, { useState } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useDialogStore } from '../store/useDialogStore';
import { api } from '../api/client';
import { ProfileModal } from './ProfileModal';
import { LogOut, Award, ShieldCheck, BookOpen, LayoutDashboard, FileText, UserCog } from 'lucide-react';

export type TabType = 'home' | 'lectures' | 'lecture_detail' | 'exams' | 'exam_taking' | 'certificate' | 'admin';

interface NavbarProps {
  currentTab: TabType;
  setCurrentTab: (tab: TabType) => void;
  hasPassedExam?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({ currentTab, setCurrentTab, hasPassedExam }) => {
  const { user, isAuthenticated } = useAuthStore();
  const { showConfirm } = useDialogStore();
  const [showProfile, setShowProfile] = useState(false);

  const handleLogout = async () => {
    const ok = await showConfirm(
      'Xác nhận đăng xuất',
      'Đồng chí có chắc chắn muốn đăng xuất khỏi hệ thống?',
      'warning',
      'Đăng xuất'
    );
    if (ok) {
      useAuthStore.getState().logout();
      api.logout().catch(() => {});
    }
  };

  const isAdmin = user?.role === 'ADMIN';
  const isHomeActive = currentTab === 'home';
  const isLecturesActive = currentTab === 'lectures' || currentTab === 'lecture_detail';
  const isExamsActive = currentTab === 'exams' || currentTab === 'exam_taking';
  const isCertActive = currentTab === 'certificate';

  return (
    <header className="bg-gradient-to-r from-party-crimson via-party-red to-party-redDark text-white shadow-lg sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo & Tiêu đề */}
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setCurrentTab(isAdmin ? 'admin' : 'home')}>
            <div className="w-10 h-10 rounded-full bg-party-gold flex items-center justify-center text-party-crimson font-black text-xl shadow-md border-2 border-yellow-200">
              ★
            </div>
            <div>
              <h1 className="text-sm md:text-base font-bold tracking-tight uppercase leading-snug">
                Học Tập & Điểm Danh Nghị Quyết
              </h1>
              <p className="text-[11px] text-yellow-200 font-medium hidden sm:block">
                Hệ thống Quản lý Học tập &amp; Kiểm tra Trực tuyến
              </p>
            </div>
          </div>

          {/* Điều hướng & Thông tin Đảng viên */}
          {isAuthenticated && user && (
            <div className="flex items-center space-x-2 sm:space-x-4">
              <nav className="hidden md:flex items-center space-x-1 sm:space-x-2">
                {isAdmin ? (
                  <button
                    onClick={() => setCurrentTab('admin')}
                    className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
                      currentTab === 'admin'
                        ? 'bg-party-gold text-party-crimson shadow-md'
                        : 'text-white hover:bg-white/10'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Quản trị</span>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => setCurrentTab('home')}
                      className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
                        isHomeActive
                          ? 'bg-party-gold text-party-crimson shadow-md'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>Trang chủ</span>
                    </button>

                    <button
                      onClick={() => setCurrentTab('lectures')}
                      className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
                        isLecturesActive
                          ? 'bg-party-gold text-party-crimson shadow-md'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Bài giảng</span>
                    </button>

                    <button
                      onClick={() => setCurrentTab('exams')}
                      className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
                        isExamsActive
                          ? 'bg-party-gold text-party-crimson shadow-md'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Bài kiểm tra</span>
                    </button>

                    <button
                      onClick={() => setCurrentTab('certificate')}
                      className={`flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
                        isCertActive
                          ? 'bg-party-gold text-party-crimson shadow-md'
                          : 'text-white hover:bg-white/10'
                      }`}
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>Chứng nhận</span>
                    </button>
                  </>
                )}
              </nav>

              {/* Thông tin Đảng viên (Chỉ User thường mới bấm sửa hồ sơ, Admin không cần) */}
              {isAdmin ? (
                <div className="hidden lg:flex items-center space-x-2 pl-3 border-l border-red-400/40 text-right">
                  <div>
                    <div className="text-xs font-bold text-yellow-100 flex items-center justify-end space-x-1">
                      <span>{user.full_name}</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-party-gold" />
                    </div>
                    <div className="text-[10px] text-red-200 truncate max-w-[180px]">
                      Quản trị viên Hệ thống
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowProfile(true)}
                  title="Chỉnh sửa hồ sơ cá nhân"
                  className="flex items-center space-x-1.5 pl-3 border-l border-red-400/40 text-right hover:opacity-90 transition-opacity"
                >
                  <div className="hidden sm:block">
                    <div className="text-xs font-bold text-yellow-100 flex items-center justify-end space-x-1">
                      <span>{user.full_name}</span>
                      <UserCog className="w-3.5 h-3.5 text-party-gold" />
                    </div>
                    <div className="text-[10px] text-red-200 truncate max-w-[180px]">
                      {user.branch_name || user.branch_id}
                    </div>
                  </div>
                  <span className="sm:hidden px-2.5 py-1.5 bg-white/15 rounded-lg text-xs font-bold text-yellow-100 flex items-center space-x-1 whitespace-nowrap shrink-0">
                    <UserCog className="w-3.5 h-3.5 shrink-0" />
                    <span>Hồ sơ</span>
                  </span>
                </button>
              )}

              {/* Nút Đăng xuất */}
              <button
                onClick={handleLogout}
                title="Đăng xuất"
                className="p-2 text-red-100 hover:text-white hover:bg-red-800/60 rounded-lg transition-colors"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Thanh điều hướng dưới cùng tối ưu cho Điện thoại (Mobile Bottom Nav) */}
      {isAuthenticated && user && !isAdmin && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] z-50 flex justify-around items-center h-16 px-2 pb-safe no-print">
          <button
            onClick={() => setCurrentTab('home')}
            className={`flex flex-col items-center justify-center flex-1 py-1 rounded-xl text-[11px] font-bold transition-colors ${
              isHomeActive ? 'text-party-red' : 'text-slate-500'
            }`}
          >
            <LayoutDashboard className="w-5 h-5 mb-0.5" />
            <span>Trang chủ</span>
          </button>

          <button
            onClick={() => setCurrentTab('lectures')}
            className={`flex flex-col items-center justify-center flex-1 py-1 rounded-xl text-[11px] font-bold transition-colors ${
              isLecturesActive ? 'text-party-red' : 'text-slate-500'
            }`}
          >
            <BookOpen className="w-5 h-5 mb-0.5" />
            <span>Bài giảng</span>
          </button>

          <button
            onClick={() => setCurrentTab('exams')}
            className={`flex flex-col items-center justify-center flex-1 py-1 rounded-xl text-[11px] font-bold transition-colors ${
              isExamsActive ? 'text-party-red' : 'text-slate-500'
            }`}
          >
            <FileText className="w-5 h-5 mb-0.5" />
            <span>Kiểm tra</span>
          </button>

          {isAdmin && (
            <button
              onClick={() => setCurrentTab('admin')}
              className={`flex flex-col items-center justify-center flex-1 py-1 rounded-xl text-[11px] font-bold transition-colors ${
                currentTab === 'admin' ? 'text-party-red' : 'text-slate-500'
              }`}
            >
              <ShieldCheck className="w-5 h-5 mb-0.5" />
              <span>Quản trị</span>
            </button>
          )}

          <button
            onClick={() => setCurrentTab('certificate')}
            className={`flex flex-col items-center justify-center flex-1 py-1 rounded-xl text-[11px] font-bold transition-colors ${
              isCertActive ? 'text-emerald-600' : 'text-slate-500'
            }`}
          >
            <Award className="w-5 h-5 mb-0.5" />
            <span>Chứng nhận</span>
          </button>
        </nav>
      )}
      <ProfileModal isOpen={showProfile} onClose={() => setShowProfile(false)} />
    </header>
  );
};
