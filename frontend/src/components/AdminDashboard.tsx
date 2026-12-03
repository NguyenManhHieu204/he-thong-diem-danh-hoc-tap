import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import { useDialogStore } from '../store/useDialogStore';
import { parseWordExamFile, ParsedQuestion } from '../utils/wordParser';
import { LECTURES_DATA } from '../data/lectures';
import {
  Users,
  FileUp,
  BookOpen,
  Unlock,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Plus,
  Loader2,
  ShieldCheck,
  KeyRound,
  Trash2,
  Clock,
  Award,
  Pencil,
  Upload,
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'word_exam' | 'exams_list' | 'users' | 'lectures' | 'results'>('word_exam');
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [editingBatchMeta, setEditingBatchMeta] = useState<any | null>(null);
  const { showAlert, showConfirm, showPrompt } = useDialogStore();

  // Users state
  const [users, setUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [branches, setBranches] = useState<any[]>([]);
  const [filterBranchId, setFilterBranchId] = useState<string>('');
  const [searchUserQuery, setSearchUserQuery] = useState<string>('');
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [progressUser, setProgressUser] = useState<any | null>(null);
  const [userPage, setUserPage] = useState(1);
  const [attendanceDate, setAttendanceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const USERS_PER_PAGE = 20;

  const filteredUsers = useMemo(() => {
    const q = searchUserQuery.trim().toLowerCase();
    return users.filter(
      (u) =>
        (!filterBranchId || u.branch_id === filterBranchId) &&
        (!q || u.full_name?.toLowerCase().includes(q) || u.phone?.includes(q))
    );
  }, [users, filterBranchId, searchUserQuery]);

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / USERS_PER_PAGE));
  const safeUserPage = Math.min(userPage, totalUserPages);
  const paginatedUsers = useMemo(
    () =>
      filteredUsers.slice(
        (safeUserPage - 1) * USERS_PER_PAGE,
        safeUserPage * USERS_PER_PAGE
      ),
    [filteredUsers, safeUserPage]
  );

  const handleExportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'STT',
      'Họ và tên',
      'Số điện thoại / Tài khoản',
      'Chi bộ',
      'Vai trò',
      'Bài đã hoàn thành',
      'Tổng số bài',
      'Tiến độ (%)',
      'Thời gian học (phút)',
      `Điểm danh (${attendanceDate})`,
      'Trạng thái',
    ];
    const rows = filteredUsers.map((u, idx) => {
      const att = u.attendance_by_date?.[attendanceDate];
      return [
      idx + 1,
      u.full_name,
      u.phone,
      u.branch_name || u.branch_id,
      u.role,
      u.completed_lectures_count ?? 0,
      u.total_lectures ?? 0,
      `${u.completion_percent ?? 0}%`,
      Math.floor((u.total_watched_seconds ?? 0) / 60),
      att
        ? new Date(att).toLocaleString('vi-VN')
        : 'Chưa điểm danh',
      u.is_locked ? 'Đang bị khóa' : 'Hoạt động',
    ];
    });
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `diem-danh-hoc-tap-${attendanceDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserBranch, setNewUserBranch] = useState('CB_TH_01');
  const [newUserPass, setNewUserPass] = useState('');

  // Word Exam & Exams List state
  const [examsList, setExamsList] = useState<any[]>([]);

  const batchExams = useMemo(
    () => examsList.filter((e: any) => !selectedBatchId || (e.batch_id || 'batch_1') === selectedBatchId),
    [examsList, selectedBatchId]
  );
  const batchSubmissions = useMemo(
    () => submissions.filter((s: any) => !selectedBatchId || (s.batch_id || 'batch_1') === selectedBatchId),
    [submissions, selectedBatchId]
  );
  const [expandedExamId, setExpandedExamId] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState('Đề kiểm tra nhận thức Nghị quyết');
  const [selectedExamLectureId, setSelectedExamLectureId] = useState<string>('bai-giang-01');
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [passingScore, setPassingScore] = useState(80);
  const [parsedQuestions, setParsedQuestions] = useState<ParsedQuestion[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [savingExam, setSavingExam] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // Lectures state
  const [lectures, setLectures] = useState(LECTURES_DATA);

  const batchLectures = useMemo(
    () => lectures.filter((l: any) => !selectedBatchId || (l.batch_id || 'batch_1') === selectedBatchId),
    [lectures, selectedBatchId]
  );
  const [editingLectureId, setEditingLectureId] = useState<string | null>(null);
  const [newLecTitle, setNewLecTitle] = useState('');
  const [newLecCode, setNewLecCode] = useState('CHUYÊN ĐỀ 05');
  const [newLecVideoUrl, setNewLecVideoUrl] = useState('https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4');
  const [newLecDesc, setNewLecDesc] = useState('');
  const [newLecKeyPoints, setNewLecKeyPoints] = useState('');
  const [newLecLecturer, setNewLecLecturer] = useState('Báo cáo viên Đảng ủy Xã Thuận Hạnh');
  const [newLecResolution, setNewLecResolution] = useState('');
  const [newLecDuration, setNewLecDuration] = useState(25);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  useEffect(() => {
    loadUsers();
    loadLectures();
    loadExams();
    api.getBranches().then(setBranches).catch(() => {});
  }, []);

  const handleAdminCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createAdminUser({
        phone: newUserPhone,
        full_name: newUserName,
        branch_id: newUserBranch,
        password: newUserPass,
      });
      setNewUserPhone('');
      setNewUserName('');
      setNewUserPass('');
      await showAlert('Thành công', res.message || 'Đã tạo tài khoản mới!', 'success');
      loadUsers();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Không thể tạo tài khoản', 'danger');
    }
  };

  const loadExams = async () => {
    try {
      const data = await api.getAdminExams();
      if (Array.isArray(data)) setExamsList(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleActivateExam = async (examId: string) => {
    try {
      const res = await api.activateAdminExam(examId);
      await showAlert('Thành công', res.message || 'Đã kích hoạt bộ đề!', 'success');
      loadExams();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Không thể kích hoạt bộ đề', 'danger');
    }
  };

  const handleDeactivateExam = async (examId: string) => {
    const ok = await showConfirm(
      'Vô hiệu hóa bộ đề thi',
      'Khi vô hiệu hóa, người dùng đang làm bài sẽ nhận thông báo dừng thi ngay lập tức để tránh sai lệch dữ liệu. Đồng chí chắc chắn muốn vô hiệu hóa để chỉnh sửa?',
      'warning',
      'Vô hiệu hóa ngay'
    );
    if (!ok) return;
    try {
      const res = await api.deactivateAdminExam(examId);
      await showAlert('Đã vô hiệu hóa', res.message || 'Đã vô hiệu hóa bộ đề!', 'info');
      loadExams();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Không thể vô hiệu hóa bộ đề', 'danger');
    }
  };

  const handleAddManualQuestion = () => {
    setParsedQuestions((prev) => [
      ...prev,
      {
        q_id: prev.length + 1,
        content: 'Nội dung câu hỏi mới...',
        options: ['A. Đáp án A', 'B. Đáp án B', 'C. Đáp án C', 'D. Đáp án D'],
        correct_answer: 'A',
        detected_by: 'Nhập thủ công',
      },
    ]);
  };

  const handleUpdateExistingExamQuestion = (
    examId: string,
    qIdx: number,
    field: 'content' | 'correct_answer' | 'option',
    value: string,
    optIdx?: number
  ) => {
    setExamsList((prev) =>
      prev.map((ex) => {
        if (ex.id !== examId) return ex;
        const newQs = ex.questions.map((q: any, idx: number) => {
          if (idx !== qIdx) return q;
          if (field === 'content') return { ...q, content: value };
          if (field === 'correct_answer') return { ...q, correct_answer: value };
          if (field === 'option' && optIdx !== undefined) {
            const newOpts = [...q.options];
            newOpts[optIdx] = value;
            return { ...q, options: newOpts };
          }
          return q;
        });
        return { ...ex, questions: newQs };
      })
    );
  };

  const handleSaveExistingExamChanges = async (ex: any) => {
    try {
      const res = await api.updateAdminExam(ex.id, {
        title: ex.title,
        lecture_id: ex.lecture_id || null,
        duration_minutes: ex.duration_minutes,
        passing_score: ex.passing_score,
        questions: ex.questions,
      });
      await showAlert('Thành công', res.message || 'Đã lưu thay đổi bộ đề!', 'success');
      loadExams();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Không thể lưu thay đổi', 'danger');
    }
  };

  const handleDeleteExam = async (examId: string, title: string) => {
    const ok = await showConfirm('Xác nhận xóa bộ đề', `Xóa bộ đề "${title}" khỏi Database?`, 'danger', 'Xóa');
    if (!ok) return;
    try {
      await api.deleteAdminExam(examId);
      await showAlert('Đã xóa', 'Đã xóa bộ đề khỏi MongoDB Atlas!', 'success');
      loadExams();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Lỗi xóa bộ đề', 'danger');
    }
  };

  const loadLectures = async () => {
    try {
      const data = await api.getLectures();
      if (Array.isArray(data) && data.length > 0) {
        setLectures(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadUsers = async () => {
    setLoadingUsers(true);
    try {
      const data = await api.getAdminUsers();
      setUsers(data);
      api.getAdminSubmissions().then(setSubmissions).catch(() => {});
      api.getAdminBatches().then((bList) => {
        if (Array.isArray(bList)) {
          setBatches(bList);
          const active = bList.find((b: any) => b.status === 'ACTIVE') || bList[0];
          if (active && !selectedBatchId) setSelectedBatchId(active.id);
        }
      }).catch(() => {});
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleUnlockUser = async (userId: string) => {
    try {
      await api.unlockAdminUser(userId);
      await showAlert('Thành công', 'Đã mở khóa tài khoản thành công!', 'success');
      loadUsers();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Lỗi mở khóa tài khoản', 'danger');
    }
  };

  const handleChangePassword = async (userId: string, phone: string) => {
    const newPass = await showPrompt(
      'Đổi mật khẩu tài khoản',
      `Nhập mật khẩu mới cho tài khoản (${phone}):`,
      'Tối thiểu 4 ký tự...'
    );
    if (!newPass) return;
    try {
      const res = await api.changeAdminUserPassword(userId, newPass);
      await showAlert('Thành công', res.message || 'Đổi mật khẩu thành công!', 'success');
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Lỗi đổi mật khẩu', 'danger');
    }
  };

  const handleSaveEditingUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !editingUser.full_name.trim()) return;
    try {
      const res = await api.updateAdminUser(editingUser.id, {
        full_name: editingUser.full_name.trim(),
        branch_id: editingUser.branch_id,
      });
      setEditingUser(null);
      await showAlert('Thành công', res.message || 'Đã cập nhật hồ sơ thành công!', 'success');
      loadUsers();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Lỗi cập nhật hồ sơ', 'danger');
    }
  };

  const handleDeleteUser = async (userId: string, phone: string) => {
    const ok = await showConfirm(
      'Xác nhận xóa tài khoản',
      `Đồng chí có chắc chắn muốn xóa tài khoản ${phone}? Thao tác này sẽ xóa vĩnh viễn khỏi Database.`,
      'danger',
      'Xóa tài khoản'
    );
    if (!ok) return;
    try {
      const res = await api.deleteAdminUser(userId);
      await showAlert('Đã xóa', res.message || 'Đã xóa tài khoản!', 'success');
      loadUsers();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Lỗi xóa tài khoản', 'danger');
    }
  };

  const handleWordUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    setSaveSuccess(null);

    try {
      const qs = await parseWordExamFile(file);
      if (qs.length === 0) {
        setParseError('Không tìm thấy câu hỏi nào hợp lệ trong file Word. Vui lòng kiểm tra định dạng Câu 1: ... A. B. C. D.');
      }
      setParsedQuestions(qs);
    } catch (err: any) {
      setParseError(err.message || 'Lỗi đọc file Word (.docx)');
    }
  };

  const handleCorrectAnswerChange = (qIndex: number, letter: string) => {
    setParsedQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex ? { ...q, correct_answer: letter, detected_by: 'Chỉnh tay' } : q
      )
    );
  };

  const handleParsedQuestionEdit = (
    qIndex: number,
    field: 'content' | 'option',
    value: string,
    optIdx?: number
  ) => {
    setParsedQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        if (field === 'content') return { ...q, content: value };
        if (field === 'option' && optIdx !== undefined) {
          const newOpts = [...q.options];
          newOpts[optIdx] = value;
          return { ...q, options: newOpts };
        }
        return q;
      })
    );
  };

  const handleRemoveParsedQuestion = (qIndex: number) => {
    setParsedQuestions((prev) =>
      prev.filter((_, idx) => idx !== qIndex).map((q, idx) => ({ ...q, q_id: idx + 1 }))
    );
  };

  const handleSaveExam = async () => {
    if (parsedQuestions.length === 0) return;
    setSavingExam(true);
    setParseError(null);
    setSaveSuccess(null);

    try {
      const res = await api.createAdminExam({
        title: examTitle,
        lecture_id: selectedExamLectureId || null,
        duration_minutes: durationMinutes,
        passing_score: passingScore,
        questions: parsedQuestions.map((q) => ({
          q_id: q.q_id,
          content: q.content,
          options: q.options,
          correct_answer: q.correct_answer,
        })),
      });
      setSaveSuccess(
        `Đã lưu & kích hoạt bộ đề "${res.title}" (${res.total_questions} câu hỏi) lên hệ thống!`
      );
      loadExams();
      await showAlert('Phát hành thành công', `Bộ đề "${res.title}" đã sẵn sàng cho Đảng viên làm bài!`, 'success');
    } catch (err: any) {
      setParseError(err.message || 'Không thể lưu bộ đề thi.');
    } finally {
      setSavingExam(false);
    }
  };

  const handleAddOrUpdateLecture = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLecTitle.trim() || !newLecVideoUrl.trim()) return;
    try {
      if (editingLectureId) {
        const kp = newLecKeyPoints.split('\n').map((s) => s.trim()).filter(Boolean);
        const res = await api.updateAdminLecture(editingLectureId, {
          title: newLecTitle.trim(),
          code: newLecCode.trim(),
          duration_minutes: newLecDuration,
          video_url: newLecVideoUrl.trim(),
          description: newLecDesc.trim() || undefined,
          key_points: kp.length > 0 ? kp : undefined,
          lecturer: newLecLecturer.trim() || undefined,
          resolution_number: newLecResolution.trim() || undefined,
        } as any);
        await showAlert('Thành công', res.message || 'Đã cập nhật bài giảng vào MongoDB Atlas!', 'success');
        setEditingLectureId(null);
      } else {
        const kp = newLecKeyPoints.split('\n').map((s) => s.trim()).filter(Boolean);
        const res = await api.createAdminLecture({
          title: newLecTitle.trim(),
          code: newLecCode.trim(),
          duration_minutes: newLecDuration,
          video_url: newLecVideoUrl.trim(),
          description: newLecDesc.trim() || undefined,
          key_points: kp.length > 0 ? kp : undefined,
          lecturer: newLecLecturer.trim() || undefined,
          resolution_number: newLecResolution.trim() || undefined,
          batch_id: selectedBatchId || undefined,
        } as any);
        await showAlert('Thành công', res.message || 'Đã thêm bài giảng vào MongoDB Atlas!', 'success');
      }
      setNewLecTitle('');
      loadLectures();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Không thể lưu bài giảng', 'danger');
    }
  };

  const handleEditLectureClick = (lec: any) => {
    setEditingLectureId(lec.id);
    setNewLecTitle(lec.title);
    setNewLecCode(lec.code);
    setNewLecVideoUrl(lec.video_url);
    setNewLecDesc(lec.description || '');
    setNewLecKeyPoints(Array.isArray(lec.key_points) ? lec.key_points.join('\n') : '');
    setNewLecLecturer(lec.lecturer || 'Báo cáo viên Đảng ủy Xã Thuận Hạnh');
    setNewLecResolution(lec.resolution_number || '');
    setNewLecDuration(lec.duration_minutes);
  };

  const handleCancelEditLecture = () => {
    setEditingLectureId(null);
    setNewLecTitle('');
    setNewLecCode('CHUYÊN ĐỀ 05');
    setNewLecVideoUrl('https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4');
    setNewLecDesc('');
    setNewLecKeyPoints('');
    setNewLecDuration(25);
  };

  const handleLocalVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingVideo(true);
    try {
      const res = await api.uploadAdminVideo(file);
      setNewLecVideoUrl(res.video_url);
      await showAlert('Tải lên thành công', 'Video từ máy đã được tải lên máy chủ và điền sẵn link!', 'success');
    } catch (err: any) {
      await showAlert('Lỗi tải video', err.message || 'Không thể tải video lên máy chủ', 'danger');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleDeleteLecture = async (lectureId: string, title: string) => {
    const ok = await showConfirm('Xác nhận xóa bài giảng', `Xóa bài giảng "${title}" khỏi Database?`, 'danger', 'Xóa');
    if (!ok) return;
    try {
      await api.deleteAdminLecture(lectureId);
      await showAlert('Đã xóa', 'Đã xóa bài giảng khỏi MongoDB Atlas!', 'success');
      loadLectures();
    } catch (err: any) {
      await showAlert('Lỗi', err.message || 'Lỗi xóa bài giảng', 'danger');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header Admin hiện đại */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-700/60 flex flex-col gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center space-x-2 bg-amber-400/15 text-amber-300 px-3 py-1 rounded-full text-xs font-bold border border-amber-400/25">
            <ShieldCheck className="w-4 h-4" />
            <span>HỆ THỐNG QUẢN TRỊ • ĐẢNG ỦY XÃ THUẬN HẠNH</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Bảng Điều Khiển Quản Trị Viên
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Quản lý tài khoản Đảng viên, biên soạn nhanh bộ đề thi từ file Word và quản lý chuyên đề bài giảng.
          </p>
        </div>

        {/* Segmented Pill Tabs */}
        <div className="bg-slate-950/60 p-1.5 rounded-2xl border border-slate-700/60 inline-flex flex-wrap items-center gap-1.5 self-start">
          <button
            onClick={() => setActiveTab('word_exam')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 whitespace-nowrap transition-all ${
              activeTab === 'word_exam'
                ? 'bg-party-red text-white shadow-lg'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <FileUp className="w-4 h-4" />
            <span>Tạo đề từ Word</span>
          </button>

          <button
            onClick={() => setActiveTab('exams_list')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 whitespace-nowrap transition-all ${
              activeTab === 'exams_list'
                ? 'bg-party-red text-white shadow-lg'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Award className="w-4 h-4" />
            <span>Bộ đề & Câu hỏi ({batchExams.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 whitespace-nowrap transition-all ${
              activeTab === 'users'
                ? 'bg-party-red text-white shadow-lg'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Tài khoản ({users.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('lectures')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 whitespace-nowrap transition-all ${
              activeTab === 'lectures'
                ? 'bg-party-red text-white shadow-lg'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Bài giảng ({batchLectures.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('results')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'results'
                ? 'bg-party-red text-white shadow-md'
                : 'text-slate-300 hover:text-white hover:bg-white/5'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Kết quả thi ({batchSubmissions.length})</span>
          </button>
        </div>
      </div>

      {/* 3 Thẻ KPI Thống kê nhanh */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Tổng số tài khoản</p>
            <p className="text-2xl font-black text-slate-900">{users.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-party-red flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Chuyên đề bài giảng</p>
            <p className="text-2xl font-black text-slate-900">{batchLectures.length} chuyên đề</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500">Bộ đề đã nhận diện</p>
            <p className="text-2xl font-black text-slate-900">{parsedQuestions.length} câu hỏi</p>
          </div>
        </div>
      </div>

      {/* TAB 1: TẠO NHANH ĐỀ THI TỪ FILE WORD (.DOCX) */}
      {/* Thanh Quản lý theo Đợt học tập (Chỉ hiển thị cho Admin) */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black text-slate-700 uppercase tracking-wide">
            Đợt học tập:
          </span>
          <select
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-party-red"
          >
            {batches.map((b: any) => (
              <option key={b.id} value={b.id}>
                {b.id === 'batch_1' ? 'Đợt 1' : b.name} {b.status === 'ACTIVE' ? '(Đang công bố)' : b.status === 'LOCKED' ? '(Đã khóa)' : '(Nháp)'}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const cur = batches.find((b: any) => b.id === selectedBatchId);
              if (!cur) return;
              setEditingBatchMeta({
                id: cur.id,
                name: cur.id === 'batch_1' ? 'Đợt 1' : cur.name,
                lectures_title: cur.lectures_title || 'Kho Bài Giảng Quán Triệt Nghị Quyết',
                lectures_subtitle: cur.lectures_subtitle || 'Đồng chí chọn từng bài giảng để xem video bài giảng trực tuyến và nghiên cứu văn kiện cốt lõi.',
                exams_title: cur.exams_title || 'Danh Mục Bài Kiểm Tra Nhận Thức Nghị Quyết',
                exams_subtitle: cur.exams_subtitle || 'Bài kiểm tra nhận thức được tổ chức theo hình thức trắc nghiệm trực tuyến nhằm đánh giá mức độ tiếp thu và hiểu biết của cán bộ, Đảng viên sau khi hoàn thành các chuyên đề bài giảng.',
              });
            }}
            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition-colors"
          >
            ✎ Tùy chỉnh tiêu đề
          </button>
          <button
            type="button"
            onClick={async () => {
              const name = window.prompt('Nhập tên đợt học tập mới (ví dụ: Đợt 2 - 2026):');
              if (!name || !name.trim()) return;
              try {
                const created = await api.createAdminBatch(name.trim());
                setBatches((prev) => [...prev, created]);
                setSelectedBatchId(created.id);
              } catch (err: any) {
                await showAlert('Lỗi', err.message || 'Không thể tạo đợt mới.', 'danger');
              }
            }}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors"
          >
            + Tạo đợt mới
          </button>
          {selectedBatchId && batches.find((b: any) => b.id === selectedBatchId)?.status !== 'ACTIVE' && (
            <button
              type="button"
              onClick={async () => {
                await api.publishAdminBatch(selectedBatchId);
                const updated = await api.getAdminBatches();
                setBatches(updated);
                await showAlert('Thành công', 'Đã công bố đợt học tập này cho Đảng viên!', 'success');
              }}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors"
            >
              Công bố đợt này
            </button>
          )}
          {selectedBatchId && batches.find((b: any) => b.id === selectedBatchId)?.status === 'ACTIVE' && (
            <button
              type="button"
              onClick={async () => {
                await api.lockAdminBatch(selectedBatchId);
                const updated = await api.getAdminBatches();
                setBatches(updated);
                await showAlert('Đã khóa', 'Đã khóa dữ liệu đợt học tập này!', 'info');
              }}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-colors"
            >
              Khóa đợt này
            </button>
          )}
        </div>
      </div>

      {activeTab === 'word_exam' && (
        <div className="space-y-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/80 p-4 rounded-2xl text-xs text-amber-900">
              <div className="flex items-start space-x-3">
                <Sparkles className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">Bộ luật tự động nhận diện đề thi từ File Word (.docx):</p>
                  <p className="leading-relaxed">
                    Hệ thống tự động tách câu hỏi (<code>Câu 1:</code>, <code>1.</code>) và 4 đáp án (<code>A. B. C. D.</code>).
                    Đáp án ĐÚNG được nhận diện khi: <strong>In đậm</strong>, <strong>Đổ màu chữ</strong>, <strong>Tô nền/Highlight</strong>, <strong>Đổ màu ô bảng</strong>, hoặc đánh dấu <code>*A.</code>
                  </p>
                </div>
              </div>
              <a
                href="/Mau_De_Thi_Chuan_He_Thong.docx"
                download="Mau_De_Thi_Chuan_He_Thong.docx"
                className="px-4 py-2.5 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl font-bold text-xs shadow-sm transition-colors flex-shrink-0 text-center"
              >
                ⬇ Tải File Mẫu Chuẩn (.docx)
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
              <div className="md:col-span-4">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Tên bộ đề thi</label>
                <input
                  type="text"
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Thời gian (phút)</label>
                <input
                  type="number"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Điểm đạt (%)</label>
                <input
                  type="number"
                  value={passingScore}
                  onChange={(e) => setPassingScore(Number(e.target.value))}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                />
              </div>
              <div className="md:col-span-6">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Áp dụng cho Bài giảng</label>
                <select
                  value={selectedExamLectureId}
                  onChange={(e) => setSelectedExamLectureId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                >
                  {batchLectures.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.title}
                    </option>
                  ))}
                  <option value="">Đề thi tổng hợp chung (áp dụng toàn khóa)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-party-red rounded-2xl p-6 cursor-pointer bg-slate-50/70 hover:bg-red-50/30 transition-all group">
                <div className="w-12 h-12 rounded-2xl bg-red-100 text-party-red flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                  <FileUp className="w-6 h-6" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-800">Tải lên File Word (.docx)</span>
                <span className="text-[11px] text-slate-500 mt-0.5">Tự động nhận diện câu hỏi & đáp án đúng</span>
                <input type="file" accept=".docx" onChange={handleWordUpload} className="hidden" />
              </label>

              <button
                type="button"
                onClick={handleAddManualQuestion}
                className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-600 rounded-2xl p-6 cursor-pointer bg-slate-50/70 hover:bg-blue-50/30 transition-all group"
              >
                <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                  <Plus className="w-6 h-6" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-800">Thêm Câu Hỏi Thủ Công</span>
                <span className="text-[11px] text-slate-500 mt-0.5">Tự nhập câu hỏi & 4 đáp án trực tiếp</span>
              </button>
            </div>

            {parseError && (
              <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{parseError}</span>
              </div>
            )}

            {saveSuccess && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center space-x-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>{saveSuccess}</span>
              </div>
            )}
          </div>

          {parsedQuestions.length > 0 && (
            <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <h3 className="text-base font-black text-slate-900">
                  Xem trước: Đã nhận diện {parsedQuestions.length} câu hỏi
                </h3>
                <button
                  onClick={handleSaveExam}
                  disabled={savingExam}
                  className="px-6 py-3 bg-party-red hover:bg-party-redDark text-white text-xs font-bold rounded-xl shadow-lg flex items-center justify-center space-x-2 disabled:opacity-60 transition-all"
                >
                  {savingExam ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>Lưu & Phát hành Bộ đề thi</span>
                </button>
              </div>

              <div className="space-y-4 max-h-[540px] overflow-y-auto pr-2">
                {parsedQuestions.map((q, idx) => (
                  <div key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-party-red">Câu {q.q_id}:</span>
                      <input
                        type="text"
                        value={q.content}
                        onChange={(e) => handleParsedQuestionEdit(idx, 'content', e.target.value)}
                        placeholder="Nhập nội dung câu hỏi..."
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                      />
                      <span className="text-[10px] bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full font-semibold flex-shrink-0">
                        {q.detected_by}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveParsedQuestion(idx)}
                        className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg border border-red-200"
                        title="Xóa câu hỏi này"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 pt-1">
                      {q.options.map((opt, oIdx) => {
                        const letter = String.fromCharCode(65 + oIdx);
                        const isRight = q.correct_answer === letter;
                        const cleanText = opt.replace(/^[A-D]\.\s*/i, '');
                        return (
                          <div key={oIdx} className="flex items-center gap-1.5">
                            <span className="font-black text-slate-500 w-5 text-center flex-shrink-0">{letter}.</span>
                            <input
                              type="text"
                              value={cleanText}
                              onChange={(e) => handleParsedQuestionEdit(idx, 'option', `${letter}. ${e.target.value}`, oIdx)}
                              placeholder={`Nhập nội dung đáp án ${letter}...`}
                              className={`flex-1 px-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-party-red ${
                                isRight
                                  ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => handleCorrectAnswerChange(idx, letter)}
                              title="Chọn làm đáp án đúng"
                              className={`px-2.5 py-2 rounded-xl font-bold transition-colors ${
                                isRight
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : 'bg-slate-200 hover:bg-slate-300 text-slate-600'
                              }`}
                            >
                              {isRight ? '✓' : letter}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DANH SÁCH BỘ ĐỀ & NGÂN HÀNG CÂU HỎI HIỆN CÓ */}
      {activeTab === 'exams_list' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  Danh Sách Bộ Đề & Ngân Hàng Câu Hỏi ({batchExams.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Quản lý các bộ đề đã lưu trong Database, xem chi tiết câu hỏi hoặc chọn đề đang mở thi
                </p>
              </div>
            </div>

            {batchExams.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">Chưa có bộ đề thi nào.</div>
            ) : (
              <div className="space-y-3">
                {batchExams.map((ex) => {
                  const isExpanded = expandedExamId === ex.id;
                  return (
                    <div key={ex.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                      <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {ex.is_active ? (
                              <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-black rounded-full uppercase">
                                ĐANG MỞ THI
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 bg-slate-200 text-slate-600 text-[10px] font-bold rounded-full uppercase">
                                ĐANG TẮT
                              </span>
                            )}
                            <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold rounded-full">
                              {lectures.find((l) => l.id === ex.lecture_id)?.code || 'ĐỀ TỔNG HỢP'}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500">
                              {ex.questions?.length || 0} câu hỏi • {ex.duration_minutes} phút • Đạt ≥ {ex.passing_score}%
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-slate-900">{ex.title}</h4>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                          <button
                            onClick={() => setExpandedExamId(isExpanded ? null : ex.id)}
                            className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-colors"
                          >
                            {isExpanded ? 'Ẩn câu hỏi' : `Xem ${ex.questions?.length || 0} câu hỏi`}
                          </button>

                          {ex.is_active ? (
                            <button
                              onClick={() => handleDeactivateExam(ex.id)}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-colors"
                            >
                              Vô hiệu hóa
                            </button>
                          ) : (
                            <button
                              onClick={() => handleActivateExam(ex.id)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors"
                            >
                              Kích hoạt đề này
                            </button>
                          )}

                          <button
                            onClick={() => handleDeleteExam(ex.id, ex.title)}
                            className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl border border-red-200"
                            title="Xóa bộ đề"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isExpanded && ex.questions && (
                        <div className="border-t border-slate-200 bg-white p-4 space-y-3 max-h-[500px] overflow-y-auto">
                          {!ex.is_active && (
                            <div className="space-y-3 bg-amber-50 border border-amber-200 p-3.5 rounded-xl text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-amber-900 font-semibold">
                                  Đề đang tắt: Sửa tên đề, thời gian, câu hỏi hoặc thêm/xóa câu rồi bấm Lưu.
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setExamsList((prev) =>
                                        prev.map((item) =>
                                          item.id === ex.id
                                            ? {
                                                ...item,
                                                questions: [
                                                  ...(item.questions || []),
                                                  {
                                                    q_id: (item.questions?.length || 0) + 1,
                                                    content: 'Câu hỏi mới...',
                                                    options: ['A. Đáp án A', 'B. Đáp án B', 'C. Đáp án C', 'D. Đáp án D'],
                                                    correct_answer: 'A',
                                                  },
                                                ],
                                              }
                                            : item
                                        )
                                      );
                                    }}
                                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-sm"
                                  >
                                    + Thêm câu hỏi
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveExistingExamChanges(ex)}
                                    className="px-4 py-1.5 bg-party-red hover:bg-party-redDark text-white font-bold rounded-lg shadow-sm"
                                  >
                                    Lưu thay đổi đề thi
                                  </button>
                                </div>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                <input
                                  type="text"
                                  value={ex.title}
                                  onChange={(e) =>
                                    setExamsList((prev) =>
                                      prev.map((item) => (item.id === ex.id ? { ...item, title: e.target.value } : item))
                                    )
                                  }
                                  className="sm:col-span-2 px-3 py-1.5 bg-white border border-amber-300 rounded-lg font-bold text-slate-900"
                                  placeholder="Tên bộ đề..."
                                />
                                <input
                                  type="number"
                                  value={ex.duration_minutes}
                                  onChange={(e) =>
                                    setExamsList((prev) =>
                                      prev.map((item) =>
                                        item.id === ex.id ? { ...item, duration_minutes: Number(e.target.value) } : item
                                      )
                                    )
                                  }
                                  className="px-3 py-1.5 bg-white border border-amber-300 rounded-lg"
                                  placeholder="Phút"
                                />
                                <input
                                  type="number"
                                  value={ex.passing_score}
                                  onChange={(e) =>
                                    setExamsList((prev) =>
                                      prev.map((item) =>
                                        item.id === ex.id ? { ...item, passing_score: Number(e.target.value) } : item
                                      )
                                    )
                                  }
                                  className="px-3 py-1.5 bg-white border border-amber-300 rounded-lg"
                                  placeholder="Điểm đạt %"
                                />
                                <select
                                  value={ex.lecture_id || ''}
                                  onChange={(e) =>
                                    setExamsList((prev) =>
                                      prev.map((item) =>
                                        item.id === ex.id ? { ...item, lecture_id: e.target.value || null } : item
                                      )
                                    )
                                  }
                                  className="sm:col-span-4 px-3 py-1.5 bg-white border border-amber-300 rounded-lg font-semibold text-slate-800"
                                >
                                  {batchLectures.map((l) => (
                                    <option key={l.id} value={l.id}>
                                      {l.code} — {l.title}
                                    </option>
                                  ))}
                                  <option value="">Đề thi tổng hợp chung (áp dụng toàn khóa)</option>
                                </select>
                              </div>
                            </div>
                          )}
                          {ex.questions.map((q: any, qIdx: number) => (
                            <div key={qIdx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
                              {!ex.is_active ? (
                                <input
                                  type="text"
                                  value={q.content}
                                  onChange={(e) => handleUpdateExistingExamQuestion(ex.id, qIdx, 'content', e.target.value)}
                                  className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-bold text-slate-900"
                                />
                              ) : (
                                <p className="font-bold text-slate-900">
                                  Câu {q.q_id}: {q.content}
                                </p>
                              )}
                              <div className="grid grid-cols-1 gap-2">
                                {q.options?.map((opt: string, oIdx: number) => {
                                  const letter = String.fromCharCode(65 + oIdx);
                                  const isRight = q.correct_answer === letter;
                                  const cleanText = opt.replace(/^[A-D]\.\s*/i, '');
                                  return !ex.is_active ? (
                                    <div key={oIdx} className="flex items-center gap-1.5">
                                      <span className="font-black text-slate-500 w-4 text-center flex-shrink-0">{letter}.</span>
                                      <input
                                        type="text"
                                        value={cleanText}
                                        onChange={(e) =>
                                          handleUpdateExistingExamQuestion(ex.id, qIdx, 'option', `${letter}. ${e.target.value}`, oIdx)
                                        }
                                        className={`flex-1 px-2.5 py-1.5 rounded-lg border ${
                                          isRight ? 'bg-emerald-50 border-emerald-400 font-bold' : 'bg-white border-slate-200'
                                        }`}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleUpdateExistingExamQuestion(ex.id, qIdx, 'correct_answer', letter)}
                                        className={`px-2 py-1.5 rounded-lg font-bold ${
                                          isRight ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                                        }`}
                                      >
                                        {isRight ? '✓' : letter}
                                      </button>
                                    </div>
                                  ) : (
                                    <div
                                      key={oIdx}
                                      className={`px-2.5 py-1.5 rounded-lg border ${
                                        isRight
                                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold'
                                          : 'bg-white border-slate-200 text-slate-600'
                                      }`}
                                    >
                                      {opt} {isRight && '✓'}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
        </div>
      )}

      {/* TAB 3: QUẢN LÝ TÀI KHOẢN & CHI BỘ */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          {/* Form Admin tạo tài khoản mới */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80 space-y-4">
            <h3 className="text-base font-black text-slate-900">Tạo Tài Khoản Đảng Viên Mới</h3>
            <form onSubmit={handleAdminCreateUser} className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <input
                type="text"
                placeholder="Số điện thoại..."
                value={newUserPhone}
                onChange={(e) => setNewUserPhone(e.target.value)}
                className="px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm"
                required
              />
              <input
                type="text"
                placeholder="Họ và tên..."
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm"
                required
              />
              <select
                value={newUserBranch}
                onChange={(e) => setNewUserBranch(e.target.value)}
                className="px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="password"
                placeholder="Mật khẩu..."
                value={newUserPass}
                onChange={(e) => setNewUserPass(e.target.value)}
                className="px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm"
                required
              />
              <button
                type="submit"
                className="px-4 py-2.5 bg-party-red hover:bg-party-redDark text-white text-xs font-bold rounded-xl flex items-center justify-center space-x-1.5 shadow-md"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo tài khoản</span>
              </button>
            </form>
          </div>

          {/* Lọc theo Chi bộ & Tìm kiếm hiện đại */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-black text-slate-900">
                  Danh Sách Tài Khoản ({users.filter((u) => (!filterBranchId || u.branch_id === filterBranchId) && (!searchUserQuery || u.full_name.toLowerCase().includes(searchUserQuery.toLowerCase()) || u.phone.includes(searchUserQuery))).length})
                </h3>
                <p className="text-xs text-slate-500">Quản lý Đảng viên theo từng Chi bộ xã Thuận Hạnh</p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
                <input
                  type="date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  title="Chọn ngày xem điểm danh"
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-party-red"
                />
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold whitespace-nowrap transition-colors shadow-sm"
                >
                  ⬇ Xuất Excel (CSV)
                </button>
                <input
                  type="text"
                  placeholder="Tìm theo tên hoặc SĐT..."
                  value={searchUserQuery}
                  onChange={(e) => setSearchUserQuery(e.target.value)}
                  className="px-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-party-red sm:w-52"
                />
                <select
                  value={filterBranchId}
                  onChange={(e) => setFilterBranchId(e.target.value)}
                  className="px-4 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-party-red"
                >
                  <option value="">Tất cả Chi bộ ({users.length})</option>
                  {branches.map((b) => {
                    const count = users.filter((u) => u.branch_id === b.id).length;
                    return (
                      <option key={b.id} value={b.id}>
                        {b.name} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
            {loadingUsers ? (
              <div className="py-10 text-center text-xs text-slate-500">Đang tải danh sách...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                      <th className="py-3 px-3">Họ và tên</th>
                      <th className="py-3 px-3">Tài khoản / SĐT</th>
                      <th className="py-3 px-3">Chi bộ</th>
                      <th className="py-3 px-3">Tiến độ học tập</th>
                      <th className="py-3 px-3">Điểm danh ({attendanceDate.slice(5)})</th>
                      <th className="py-3 px-3">Trạng thái</th>
                      <th className="py-3 px-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-3">
                        <div className="flex items-center space-x-3">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center font-black text-xs ${
                            u.role === 'ADMIN' ? 'bg-slate-900 text-amber-300' : 'bg-red-100 text-party-red'
                          }`}>
                            {u.full_name?.charAt(0)?.toUpperCase() || 'U'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">{u.full_name}</div>
                            <div className="text-[10px] text-slate-400 font-semibold">{u.role}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-mono font-semibold text-slate-700">{u.phone}</td>
                      <td className="py-3.5 px-3 text-slate-600">{u.branch_name}</td>
                      <td className="py-3.5 px-3 min-w-[170px]">
                        {(() => {
                          const batchLecIds = new Set(batchLectures.map((bl: any) => bl.id));
                          const batchProg = (u.lecture_progress || []).filter((lp: any) => batchLecIds.has(lp.lecture_id));
                          const total = batchLectures.length;
                          const completed = batchProg.filter((lp: any) => lp.is_completed).length;
                          const pct = total > 0 ? Math.round((completed * 100) / total) : 0;
                          return (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className="text-slate-700">
                              {completed}/{total} bài
                            </span>
                            <span className={
                              pct >= 100
                                ? 'text-emerald-600'
                                : pct > 0
                                ? 'text-amber-600'
                                : 'text-slate-400'
                            }>
                              {pct}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                pct >= 100
                                  ? 'bg-emerald-500'
                                  : 'bg-party-red'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <button
                            onClick={() => setProgressUser({ ...u, lecture_progress: batchProg, completed_lectures_count: completed, total_lectures: total, completion_percent: pct })}
                            className="text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline"
                          >
                            Xem chi tiết bài học →
                          </button>
                        </div>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-xs">
                        {u.attendance_by_date?.[attendanceDate] ? (
                          <span className="text-emerald-700 font-semibold">
                            {new Date(u.attendance_by_date[attendanceDate]).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </span>
                        ) : (
                          <span className="text-slate-400">Chưa điểm danh</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {u.is_locked ? (
                          <span className="inline-block whitespace-nowrap px-2.5 py-1 bg-red-100 text-red-700 rounded-full font-bold text-[10px]">
                            Đang bị khóa
                          </span>
                        ) : (
                          <span className="inline-block whitespace-nowrap px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-full font-bold text-[10px]">
                            Hoạt động
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setEditingUser({ ...u })}
                            title="Sửa hồ sơ"
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" />
                            <span>Sửa</span>
                          </button>
                          <button
                            onClick={() => handleChangePassword(u.id, u.phone)}
                            title="Đổi mật khẩu"
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors"
                          >
                            <KeyRound className="w-3.5 h-3.5 shrink-0" />
                            <span>Mật khẩu</span>
                          </button>
                          {u.is_locked && (
                            <button
                              onClick={() => handleUnlockUser(u.id)}
                              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-xl font-bold"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              <span>Mở khóa</span>
                            </button>
                          )}
                          {u.role !== 'ADMIN' && (
                            <button
                              onClick={() => handleDeleteUser(u.id, u.phone)}
                              className="inline-flex items-center space-x-1 px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl font-bold transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Xóa</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {totalUserPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-3 border-t border-slate-100 text-xs">
                  <span className="text-slate-500">
                    Hiển thị {(safeUserPage - 1) * USERS_PER_PAGE + 1}–{Math.min(safeUserPage * USERS_PER_PAGE, filteredUsers.length)} / {filteredUsers.length} tài khoản
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                      disabled={safeUserPage <= 1}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-50"
                    >
                      ← Trước
                    </button>
                    <span className="px-2.5 font-bold text-slate-700">
                      Trang {safeUserPage} / {totalUserPages}
                    </span>
                    <button
                      onClick={() => setUserPage((p) => Math.min(totalUserPages, p + 1))}
                      disabled={safeUserPage >= totalUserPages}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 font-bold disabled:opacity-40 hover:bg-slate-50"
                    >
                      Sau →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          </div>
        </div>
      )}

      {/* TAB 3: QUẢN LÝ BÀI GIẢNG */}
      {activeTab === 'lectures' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-slate-200/80 space-y-6">
          <form onSubmit={handleAddOrUpdateLecture} className="space-y-3 bg-slate-50 p-5 rounded-2xl border border-slate-200">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black uppercase text-slate-700">
                {editingLectureId ? 'Đang chỉnh sửa chuyên đề' : 'Thêm chuyên đề bài giảng mới'}
              </h4>
              {editingLectureId && (
                <button
                  type="button"
                  onClick={handleCancelEditLecture}
                  className="text-xs font-bold text-slate-500 hover:text-party-red"
                >
                  Hủy sửa
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
              <input
                type="text"
                placeholder="Tên chuyên đề bài giảng..."
                value={newLecTitle}
                onChange={(e) => setNewLecTitle(e.target.value)}
                className="md:col-span-3 px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                required
              />
              <input
                type="text"
                placeholder="Mã (VD: CHUYÊN ĐỀ 05)"
                value={newLecCode}
                onChange={(e) => setNewLecCode(e.target.value)}
                className="md:col-span-2 px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
              />
              <input
                type="number"
                placeholder="Phút"
                value={newLecDuration}
                onChange={(e) => setNewLecDuration(Number(e.target.value))}
                className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-center">
              <input
                type="text"
                placeholder="Dán link Video (.mp4) hoặc tải từ máy..."
                value={newLecVideoUrl}
                onChange={(e) => setNewLecVideoUrl(e.target.value)}
                className="md:col-span-4 px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
                required
              />
              <label className="px-3 py-2.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer flex items-center justify-center space-x-1.5 transition-colors">
                {uploadingVideo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-blue-600" />}
                <span>{uploadingVideo ? 'Đang tải...' : 'Video từ máy'}</span>
                <input type="file" accept="video/mp4,video/webm,video/*" onChange={handleLocalVideoUpload} className="hidden" />
              </label>
              <button
                type="submit"
                className="px-4 py-2.5 bg-party-red hover:bg-party-redDark text-white text-xs font-bold rounded-xl flex items-center justify-center space-x-1.5 shadow-md transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>{editingLectureId ? 'Cập nhật DB' : 'Lưu vào DB'}</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <input
                type="text"
                value={newLecResolution}
                onChange={(e) => setNewLecResolution(e.target.value)}
                placeholder="Số Nghị quyết (VD: Nghị quyết số 42-NQ/TW)..."
                className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-party-red"
              />
              <input
                type="text"
                value={newLecLecturer}
                onChange={(e) => setNewLecLecturer(e.target.value)}
                placeholder="Báo cáo viên..."
                className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-party-red"
              />
              <input
                type="text"
                value={newLecDesc}
                onChange={(e) => setNewLecDesc(e.target.value)}
                placeholder="Nội dung trọng tâm bài giảng (mô tả ngắn)..."
                className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-party-red"
              />
              <textarea
                rows={2}
                value={newLecKeyPoints}
                onChange={(e) => setNewLecKeyPoints(e.target.value)}
                placeholder="Các luận điểm cốt lõi (mỗi dòng 1 luận điểm)..."
                className="px-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-party-red"
              />
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {batchLectures.map((l) => (
              <div key={l.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between text-xs gap-3">
                <div className="space-y-0.5 pr-2">
                  <span className="text-[10px] font-black text-party-red uppercase">{l.code}</span>
                  <div className="font-bold text-slate-900">{l.title}</div>
                </div>
                <div className="flex items-center space-x-1.5 flex-shrink-0">
                  <span className="text-slate-500 font-semibold flex items-center space-x-1 bg-white px-2.5 py-1 rounded-lg border border-slate-200">
                    <Clock className="w-3 h-3" />
                    <span>{l.duration_minutes}p</span>
                  </span>
                  <button
                    onClick={() => handleEditLectureClick(l)}
                    className="p-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg border border-blue-200"
                    title="Chỉnh sửa bài giảng"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteLecture(l.id, l.title)}
                    className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg border border-red-200"
                    title="Xóa bài giảng"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {/* TAB 5: KẾT QUẢ THI & ĐIỂM SỐ */}
      {activeTab === 'results' && (
        <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-slate-900">
                Kết Quả Kiểm Tra ({submissions.length} lượt nộp bài)
              </h2>
              <p className="text-xs text-slate-500">
                Đạt yêu cầu: {submissions.filter((s) => s.status === 'PASSED').length} • Chưa đạt: {submissions.filter((s) => s.status !== 'PASSED').length}
              </p>
            </div>
          </div>

          {submissions.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-500">
              Chưa có Đảng viên nào nộp bài kiểm tra.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="py-3 px-3">Họ và tên</th>
                    <th className="py-3 px-3">Chi bộ</th>
                    <th className="py-3 px-3">Bài kiểm tra</th>
                    <th className="py-3 px-3">Điểm số</th>
                    <th className="py-3 px-3">Trạng thái</th>
                    <th className="py-3 px-3">Thời gian hoàn thành</th>
                    <th className="py-3 px-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submissions
                    .filter((s) => !selectedBatchId || (s.batch_id || 'batch_1') === selectedBatchId)
                    .map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-3 font-bold text-slate-900">{s.full_name}</td>
                      <td className="py-3 px-3 text-slate-600">{s.branch_name || s.branch_id}</td>
                      <td className="py-3 px-3 text-slate-700">
                        {(() => {
                          const ex = examsList.find((e: any) => e.id === s.exam_id);
                          const lec = ex?.lecture_id ? lectures.find((l: any) => l.id === ex.lecture_id) : null;
                          const title = ex?.title || s.exam_title || s.exam_id;
                          return lec ? `Chuyên đề ${lec.order}: ${title}` : title;
                        })()}
                      </td>
                      <td className="py-3 px-3 font-black text-slate-900">{s.score}/100</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {s.status === 'PASSED' ? (
                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-full font-bold text-[10px]">
                            Đạt yêu cầu
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 bg-amber-100 text-amber-700 rounded-full font-bold text-[10px]">
                            Chưa đạt
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                        {(s.submit_time || s.submitted_at) ? new Date(s.submit_time || s.submitted_at).toLocaleString('vi-VN') : '—'}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await showConfirm(
                              'Xóa kết quả thi',
                              `Bạn có chắc chắn muốn xóa kết quả thi của "${s.full_name}"?`,
                              'danger',
                              'Xóa'
                            );
                            if (!ok) return;
                            try {
                              await api.deleteAdminSubmission(s.id);
                              setSubmissions((prev) => prev.filter((item) => item.id !== s.id));
                            } catch (err: any) {
                              await showAlert('Lỗi', err.message || 'Không thể xóa kết quả thi.', 'danger');
                            }
                          }}
                          className="inline-flex items-center space-x-1 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-[11px] font-bold transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal Tùy chỉnh tiêu đề Kho Bài Giảng & Danh Mục Bài Kiểm Tra theo Đợt */}
      {editingBatchMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 space-y-4 border border-slate-100">
            <h3 className="text-base font-black text-slate-900">
              Tùy chỉnh tiêu đề: {editingBatchMeta.name}
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tiêu đề Kho Bài Giảng</label>
                <input
                  type="text"
                  value={editingBatchMeta.lectures_title}
                  onChange={(e) => setEditingBatchMeta({ ...editingBatchMeta, lectures_title: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mô tả Kho Bài Giảng</label>
                <textarea
                  rows={2}
                  value={editingBatchMeta.lectures_subtitle}
                  onChange={(e) => setEditingBatchMeta({ ...editingBatchMeta, lectures_subtitle: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tiêu đề Danh Mục Bài Kiểm Tra</label>
                <input
                  type="text"
                  value={editingBatchMeta.exams_title}
                  onChange={(e) => setEditingBatchMeta({ ...editingBatchMeta, exams_title: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mô tả Danh Mục Bài Kiểm Tra</label>
                <textarea
                  rows={2}
                  value={editingBatchMeta.exams_subtitle}
                  onChange={(e) => setEditingBatchMeta({ ...editingBatchMeta, exams_subtitle: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingBatchMeta(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 bg-slate-100 rounded-xl"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api.updateAdminBatch(editingBatchMeta.id, {
                      lectures_title: editingBatchMeta.lectures_title,
                      lectures_subtitle: editingBatchMeta.lectures_subtitle,
                      exams_title: editingBatchMeta.exams_title,
                      exams_subtitle: editingBatchMeta.exams_subtitle,
                    });
                    const updated = await api.getAdminBatches();
                    setBatches(updated);
                    setEditingBatchMeta(null);
                    await showAlert('Thành công', 'Đã lưu tiêu đề tùy chỉnh cho đợt học tập!', 'success');
                  } catch (err: any) {
                    await showAlert('Lỗi', err.message || 'Không thể lưu tiêu đề.', 'danger');
                  }
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-party-red hover:bg-party-redDark rounded-xl"
              >
                Lưu tiêu đề
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chi tiết Tiến độ Học tập của Đảng viên */}
      {progressUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full p-6 space-y-4 border border-slate-100 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Tiến độ học tập: {progressUser.full_name}
                </h3>
                <p className="text-xs text-slate-500">
                  {progressUser.branch_name} • Đã hoàn thành {progressUser.completed_lectures_count ?? 0}/{progressUser.total_lectures ?? 0} bài ({progressUser.completion_percent ?? 0}%) • Tổng thời gian: {Math.floor((progressUser.total_watched_seconds ?? 0) / 60)} phút {(progressUser.total_watched_seconds ?? 0) % 60} giây
                </p>
              </div>
              <button
                onClick={() => setProgressUser(null)}
                className="px-2 py-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <div className="overflow-y-auto space-y-2.5 pr-1">
              {(progressUser.lecture_progress || []).length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">Chưa có dữ liệu bài giảng.</p>
              ) : (
                (progressUser.lecture_progress || []).map((lp: any) => (
                  <div
                    key={lp.lecture_id}
                    className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-xs font-bold text-slate-800">
                        Chuyên đề {lp.order}: {lp.title}
                      </div>
                      {lp.is_completed ? (
                        <span className="shrink-0 px-2.5 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-bold">
                          Đã hoàn thành
                        </span>
                      ) : lp.percent > 0 ? (
                        <span className="shrink-0 px-2.5 py-0.5 bg-amber-100 text-amber-700 rounded-full text-[10px] font-bold">
                          Đang học ({lp.percent}%)
                        </span>
                      ) : (
                        <span className="shrink-0 px-2.5 py-0.5 bg-slate-200 text-slate-600 rounded-full text-[10px] font-bold">
                          Chưa học
                        </span>
                      )}
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          lp.is_completed ? 'bg-emerald-500' : 'bg-party-red'
                        }`}
                        style={{ width: `${lp.percent}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        Đã xem: {Math.floor(lp.watched_seconds / 60)}p {lp.watched_seconds % 60}s / {Math.floor(lp.duration_seconds / 60)}p
                      </span>
                      <span className="font-bold text-slate-700">{lp.percent}%</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                onClick={() => setProgressUser(null)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Chỉnh sửa Hồ sơ User (Họ tên & Chi bộ) */}
      {editingUser && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEditingUser}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <h3 className="text-lg font-black text-slate-900">Chỉnh Sửa Tài Khoản ({editingUser.phone})</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Họ và tên</label>
                <input
                  type="text"
                  value={editingUser.full_name}
                  onChange={(e) => setEditingUser({ ...editingUser, full_name: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Chi bộ sinh hoạt</label>
                <select
                  value={editingUser.branch_id}
                  onChange={(e) => setEditingUser({ ...editingUser, branch_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-party-red hover:bg-party-redDark text-white text-xs font-bold rounded-xl shadow-md"
              >
                Lưu thay đổi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
