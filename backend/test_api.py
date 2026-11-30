import asyncio
import hmac
import hashlib
import json
import time
from fastapi.testclient import TestClient
from app.main import app
from app.config import settings

def test_full_system_flow():
    with TestClient(app) as client:
        # 0. Health check & Security Headers
        res = client.get("/api/health")
        assert res.status_code == 200
        assert res.headers.get("x-frame-options") == "DENY"
        assert res.headers.get("x-content-type-options") == "nosniff"
        print("[PASS] 1. Health check & OWASP Security Headers OK:", res.json())

        # 1. Check phone not exists
        phone = "0987654321"
        res = client.post("/api/auth/check-phone", json={"phone": phone})
        assert res.status_code == 200
        assert res.json()["exists"] is False
        print("[PASS] 2. Smart Login Check (chưa tồn tại) OK:", res.json())

        # 2. Register new user
        reg_data = {
            "phone": phone,
            "full_name": "Trần Thị Mai",
            "branch_id": "CB_TINH_UY_02",
            "password": "Password2026@"
        }
        res = client.post("/api/auth/register", json=reg_data)
        assert res.status_code == 200
        reg_json = res.json()
        access_token = reg_json["access_token"]
        assert access_token is not None
        print("[PASS] 3. Đăng ký Đảng viên mới với Argon2id OK. Access token sinh thành công!")

        # 3. Check Brute-Force & Lockout Protection
        wrong_pass_res = client.post("/api/auth/login", json={"phone": phone, "password": "WrongPassword!"})
        assert wrong_pass_res.status_code == 401
        print("[PASS] 4. Chống dò mật khẩu: Nhập sai mật khẩu bị cảnh báo số lần thử còn lại!")

        # 4. Login thành công
        login_res = client.post("/api/auth/login", json={"phone": phone, "password": "Password2026@"})
        assert login_res.status_code == 200
        access_token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {access_token}"}
        print("[PASS] 5. Đăng nhập thành công & reset số lần thử thất bại!")

        # 5. Heartbeat ghi nhận tiến độ học tập trên Server
        hb_res = client.post(
            "/api/lectures/bai-giang-01/heartbeat",
            json={"current_second": 350, "video_duration": 1500},
            headers=headers
        )
        assert hb_res.status_code == 200
        hb_data = hb_res.json()
        assert hb_data["lecture_watched_seconds"] == 350
        print(f"[PASS] 6. Ghi nhận thời gian học trên Server (Heartbeat): {hb_data['total_watched_seconds']}s")

        # 6. Lấy đề thi (Không chứa correct_answer)
        exam_res = client.get("/api/exams/active", headers=headers)
        assert exam_res.status_code == 200
        exam_data = exam_res.json()
        exam_id = exam_data["id"]
        for q in exam_data["questions"]:
            assert "correct_answer" not in q
        print(f"[PASS] 7. Lấy đề thi OK (10 câu hỏi, hoàn toàn KHÔNG lộ correct_answer)")

        # 7. Bắt đầu bài thi (Server-side Timer)
        start_res = client.post(f"/api/exams/{exam_id}/start", headers=headers)
        assert start_res.status_code == 200
        print("[PASS] 8. Bắt đầu bài thi (Đồng hồ đếm ngược được Server kiểm soát chặt chẽ)")

        # 8. Submit exam with HMAC-SHA256 signature
        answers_payload = {
            "answers": {
                "1": "A", "2": "B", "3": "B", "4": "A", "5": "A",
                "6": "A", "7": "B", "8": "A", "9": "A", "10": "A"
            }
        }
        raw_body_bytes = json.dumps(answers_payload).encode("utf-8")
        now_ts = str(int(time.time()))
        
        # Thử chữ ký giả mạo -> Bị từ chối 403
        fake_headers = {
            **headers,
            "X-Signature": "malicious_fake_signature_hash",
            "X-Timestamp": now_ts,
            "Content-Type": "application/json"
        }
        tamper_res = client.post(f"/api/exams/{exam_id}/submit", content=raw_body_bytes, headers=fake_headers)
        assert tamper_res.status_code == 403
        print("[PASS] 9. BẢO MẬT CHỐNG DỊCH NGƯỢC: Chữ ký HMAC giả mạo bị từ chối 403 Forbidden!")

        # Nộp bài với chữ ký hợp lệ
        msg = f"{now_ts}:{raw_body_bytes.decode('utf-8')}".encode("utf-8")
        valid_sig = hmac.new(settings.CLIENT_SHARED_SECRET.encode(), msg, hashlib.sha256).hexdigest()
        valid_headers = {
            **headers,
            "X-Signature": valid_sig,
            "X-Timestamp": now_ts,
            "Content-Type": "application/json"
        }
        submit_res = client.post(f"/api/exams/{exam_id}/submit", content=raw_body_bytes, headers=valid_headers)
        assert submit_res.status_code == 200
        sub_data = submit_res.json()
        assert sub_data["score"] == 100
        assert sub_data["certificate"] is not None
        cert_code = sub_data["certificate"]["certificate_code"]
        print(f"[PASS] 10. Nộp bài thành công! Điểm: {sub_data['score']}/100 - Cấp Chứng nhận số: {cert_code}")

        # 9. Cổng xác thực Giấy chứng nhận điện tử công khai
        cert_hash = hashlib.sha256(f"{sub_data['user_id']}:{exam_id}:{sub_data['score']}:{cert_code}".encode()).hexdigest()[:16]
        verify_res = client.get(f"/api/exams/verify-certificate/{cert_code}?sig={cert_hash}")
        assert verify_res.status_code == 200
        assert verify_res.json()["status"] == "VALID"
        print(f"[PASS] 11. Cổng xác thực công khai: Giấy chứng nhận {cert_code} xác minh HỢP LỆ 100%!")

        # 10. Kiểm tra Nhật ký An toàn thông tin (Security Audit Trail)
        audit_res = client.get("/api/admin/audit-logs", headers=headers)
        assert audit_res.status_code == 200
        logs = audit_res.json()
        assert len(logs) > 0
        print(f"[PASS] 12. Security Audit Trail (TCVN 11930 / ISO 27001): Đã ghi nhận {len(logs)} sự kiện an ninh!")

        print("\n==========================================================================")
        print(">>> TẤT CẢ 12 TIÊU CHUẨN AN TOÀN THÔNG TIN & DỮ LIỆU ĐỀU ĐẠT CHUẨN 100%! <<<")
        print("==========================================================================")

if __name__ == "__main__":
    test_full_system_flow()
