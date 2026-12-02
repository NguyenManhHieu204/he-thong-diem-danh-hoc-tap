import { useAuthStore } from '../store/useAuthStore';
import { generatePayloadSignature } from './security';
import type { User, Branch, Exam, ExamSession, SubmissionResult, AttendanceStatus } from '../types';

const BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? 'https://he-thong-diem-danh-backend.onrender.com' : '');

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().accessToken;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include', // Gửi kèm Refresh Cookie HttpOnly
  });

  // Nếu gặp lỗi 401 hết hạn token, tự động gọi Refresh
  if (response.status === 401 && !endpoint.includes('/api/auth/')) {
    const refreshed = await refreshToken();
    if (refreshed) {
      const newToken = useAuthStore.getState().accessToken;
      headers['Authorization'] = `Bearer ${newToken}`;
      const retryResponse = await fetch(`${BASE_URL}${endpoint}`, {
        ...options,
        headers,
        credentials: 'include',
      });
      if (!retryResponse.ok) {
        const errorData = await retryResponse.json().catch(() => ({}));
        throw new Error(errorData.detail || `Lỗi yêu cầu: ${retryResponse.statusText}`);
      }
      return retryResponse.json();
    } else {
      useAuthStore.getState().logout();
      throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
    }
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Lỗi hệ thống: ${response.statusText}`);
  }

  return response.json();
}

async function refreshToken(): Promise<boolean> {
  try {
    const response = await fetch(`${BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (response.ok) {
      const data = await response.json();
      useAuthStore.getState().setAccessToken(data.access_token);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const api = {
  // 1. Xác thực Thông minh (Smart Login)
  async checkPhone(phone: string): Promise<{ exists: boolean; phone: string; full_name?: string; branch_name?: string }> {
    return request('/api/auth/check-phone', {
      method: 'POST',
      body: JSON.stringify({ phone }),
    });
  },

  async getBranches(): Promise<Branch[]> {
    return request('/api/auth/branches', { method: 'GET' });
  },

  async register(data: { phone: string; full_name: string; branch_id: string; password: string }): Promise<{ access_token: string; user: User }> {
    return request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async login(data: { phone: string; password: string }): Promise<{ access_token: string; user: User }> {
    return request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async logout(): Promise<void> {
    try {
      await request('/api/auth/logout', { method: 'POST' });
    } finally {
      useAuthStore.getState().logout();
    }
  },

  async getMe(): Promise<User> {
    return request('/api/auth/me', { method: 'GET' });
  },

  async updateMyProfile(payload: { full_name: string; branch_id: string; date_of_birth?: string }): Promise<{ message: string; user: User }> {
    return request('/api/auth/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // 2. Điểm danh
  async getAttendanceStatus(): Promise<AttendanceStatus> {
    return request('/api/attendance/status', { method: 'GET' });
  },

  // 3. Tiến độ học tập Máy chủ (Server-validated study progress)
  async sendStudyHeartbeat(lectureId: string, currentSecond: number, videoDuration: number): Promise<any> {
    return request(`/api/lectures/${lectureId}/heartbeat`, {
      method: 'POST',
      body: JSON.stringify({
        current_second: Math.floor(currentSecond),
        video_duration: Math.floor(videoDuration)
      }),
    });
  },

  async getStudyProgress(): Promise<{
    total_watched_seconds: number;
    total_watched_minutes: number;
    is_eligible_for_exam: boolean;
    required_minutes: number;
    progress_by_lecture: Record<string, number>;
    completed_lectures: string[];
  }> {
    return request('/api/lectures/progress', { method: 'GET' });
  },

  // 4. Đề thi & Kiểm tra nhận thức
  async getExams(): Promise<Exam[]> {
    return request<Exam[]>('/api/exams');
  },

  async getActiveExam(lectureId?: string): Promise<Exam> {
    const query = lectureId ? `?lecture_id=${encodeURIComponent(lectureId)}` : '';
    return request(`/api/exams/active${query}`, { method: 'GET' });
  },

  async startExam(examId: string): Promise<ExamSession> {
    return request(`/api/exams/${examId}/start`, { method: 'POST' });
  },

  async getMyResult(examId: string): Promise<{ has_submitted: boolean; submission?: SubmissionResult }> {
    return request(`/api/exams/${examId}/my-result`, { method: 'GET' });
  },

  /**
   * Nộp bài thi có gắn CHỮ KÝ TOÀN VẸN HMAC-SHA256 (SRS MỤC 4)
   */
  async submitExam(examId: string, answers: Record<string, string>): Promise<SubmissionResult> {
    const payload = { answers };
    const { signature, timestamp, rawBody } = generatePayloadSignature(payload);

    return request(`/api/exams/${examId}/submit`, {
      method: 'POST',
      body: rawBody,
      headers: {
        'X-Signature': signature,
        'X-Timestamp': timestamp,
      },
    });
  },

  // 5. Cổng xác thực Giấy chứng nhận điện tử công khai
  async verifyCertificate(certCode: string, sig: string): Promise<any> {
    return request(`/api/exams/verify-certificate/${certCode}?sig=${encodeURIComponent(sig)}`, {
      method: 'GET'
    });
  },

  // 6. Quản trị viên (Admin Dashboard)
  async getActiveBatch(): Promise<any> {
    return request<any>('/api/batches/active');
  },

  async getAdminBatches(): Promise<any[]> {
    return request<any[]>('/api/admin/batches');
  },

  async createAdminBatch(name: string): Promise<any> {
    return request<any>('/api/admin/batches', {
      method: 'POST',
      body: JSON.stringify({ name }),
    });
  },

  async publishAdminBatch(batchId: string): Promise<any> {
    return request<any>(`/api/admin/batches/${batchId}/publish`, { method: 'POST' });
  },

  async lockAdminBatch(batchId: string): Promise<any> {
    return request<any>(`/api/admin/batches/${batchId}/lock`, { method: 'POST' });
  },

  async updateAdminBatch(
    batchId: string,
    data: {
      lectures_title?: string;
      lectures_subtitle?: string;
      exams_title?: string;
      exams_subtitle?: string;
    }
  ): Promise<any> {
    return request<any>(`/api/admin/batches/${batchId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async getAdminSubmissions(): Promise<any[]> {
    return request<any[]>('/api/admin/submissions');
  },

  async deleteAdminSubmission(subId: string): Promise<any> {
    return request<any>(`/api/admin/submissions/${subId}`, { method: 'DELETE' });
  },

  async getAdminUsers(): Promise<any[]> {
    return request('/api/admin/users', { method: 'GET' });
  },

  async createAdminUser(payload: { phone: string; full_name: string; branch_id: string; password: string }): Promise<any> {
    return request('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async unlockAdminUser(userId: string): Promise<any> {
    return request(`/api/admin/users/${userId}/unlock`, { method: 'POST' });
  },

  async changeAdminUserPassword(userId: string, newPassword: string): Promise<any> {
    return request(`/api/admin/users/${userId}/change-password`, {
      method: 'POST',
      body: JSON.stringify({ new_password: newPassword }),
    });
  },

  async updateAdminUser(userId: string, payload: { full_name: string; branch_id: string }): Promise<any> {
    return request(`/api/admin/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteAdminUser(userId: string): Promise<any> {
    return request(`/api/admin/users/${userId}`, { method: 'DELETE' });
  },

  async getAdminExams(): Promise<any[]> {
    return request('/api/admin/exams', { method: 'GET' });
  },

  async activateAdminExam(examId: string): Promise<any> {
    return request(`/api/admin/exams/${examId}/activate`, { method: 'POST' });
  },

  async deactivateAdminExam(examId: string): Promise<any> {
    return request(`/api/admin/exams/${examId}/deactivate`, { method: 'POST' });
  },

  async updateAdminExam(
    examId: string,
    payload: {
      title: string;
      description?: string;
      lecture_id?: string | null;
      duration_minutes: number;
      passing_score: number;
      questions: { q_id: number; content: string; options: string[]; correct_answer: string }[];
    }
  ): Promise<any> {
    return request(`/api/admin/exams/${examId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async deleteAdminExam(examId: string): Promise<any> {
    return request(`/api/admin/exams/${examId}`, { method: 'DELETE' });
  },

  async createAdminExam(payload: {
    title: string;
    description?: string;
    lecture_id?: string | null;
    duration_minutes: number;
    passing_score: number;
    questions: { q_id: number; content: string; options: string[]; correct_answer: string }[];
  }): Promise<any> {
    return request('/api/admin/exams', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getLectures(): Promise<any[]> {
    return request('/api/lectures', { method: 'GET' });
  },

  async createAdminLecture(payload: {
    title: string;
    code: string;
    duration_minutes: number;
    video_url: string;
    description?: string;
  }): Promise<any> {
    return request('/api/admin/lectures', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateAdminLecture(
    lectureId: string,
    payload: {
      title: string;
      code: string;
      duration_minutes: number;
      video_url: string;
      description?: string;
    }
  ): Promise<any> {
    return request(`/api/admin/lectures/${lectureId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async uploadAdminVideo(file: File): Promise<{ message: string; video_url: string }> {
    const token = useAuthStore.getState().accessToken;
    const response = await fetch(`${BASE_URL}/api/admin/upload-video`, {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/octet-stream',
      },
      body: file,
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.detail || 'Lỗi tải video lên máy chủ');
    }
    return response.json();
  },

  async deleteAdminLecture(lectureId: string): Promise<any> {
    return request(`/api/admin/lectures/${lectureId}`, { method: 'DELETE' });
  }
};
