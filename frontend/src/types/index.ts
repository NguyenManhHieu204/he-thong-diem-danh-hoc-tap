export interface User {
  id: string;
  phone: string;
  full_name: string;
  branch_id: string;
  branch_name?: string;
  date_of_birth?: string;
  role: string;
  created_at?: string;
}

export interface Branch {
  id: string;
  name: string;
}

export interface Question {
  q_id: number;
  content: string;
  options: string[];
  // TUYỆT ĐỐI KHÔNG CÓ correct_answer theo SRS!
}

export interface Lecture {
  id: string;
  order: number;
  title: string;
  code: string;
  resolution_number: string;
  lecturer: string;
  duration_minutes: number;
  description: string;
  video_url: string;
  key_points: string[];
  is_completed?: boolean;
}

export interface Exam {
  id: string;
  title: string;
  description?: string;
  questions: Question[];
  duration_minutes: number;
  total_questions: number;
}

export interface ExamSession {
  exam_id: string;
  session_id: string;
  start_time: string;
  expire_time: string;
  duration_minutes: number;
  duration_seconds: number;
}

export interface CertificateData {
  certificate_code: string;
  recipient_name: string;
  branch_name: string;
  exam_title: string;
  score: number;
  status: string;
  issued_at: string;
  verification_url: string;
  qr_payload: string;
}

export interface SubmissionResult {
  id: string;
  user_id: string;
  exam_id: string;
  full_name: string;
  branch_name: string;
  attendance_time: string;
  submit_time: string;
  score: number;
  status: 'PASSED' | 'FAILED';
  correct_count: number;
  total_questions: number;
  answers_count: number;
  ip_address: string;
  certificate?: CertificateData;
}

export interface AttendanceStatus {
  status: string;
  first_login_at: string;
  last_active_at: string;
  ip_address: string;
  user_agent: string;
  user_id: string;
  full_name: string;
  branch_id: string;
}
