import asyncio
from datetime import datetime, timezone
from app.database import init_db, get_database, close_db
from app.security import hash_password

SAMPLE_EXAM = {
    "title": "Kiểm tra nhận thức: Nghị quyết Hội nghị lần thứ tám Ban Chấp hành Trung ương Đảng khóa XIII",
    "description": "Đợt học tập, quán triệt và kiểm tra nhận thức Nghị quyết Trung ương 8 khóa XIII dành cho toàn thể cán bộ, Đảng viên.",
    "duration_minutes": 15,
    "passing_score": 80,
    "is_active": True,
    "questions": [
        {
            "q_id": 1,
            "content": "Nghị quyết số 43-NQ/TW của Hội nghị Trung ương 8 khóa XIII xác định mục tiêu nào về phát huy truyền thống đại đoàn kết toàn dân tộc?",
            "options": [
                "A. Xây dựng nước ta ngày càng phồn vinh, hạnh phúc, văn minh và phát triển bền vững",
                "B. Hoàn thành mục tiêu công nghiệp hóa hiện đại hóa trước năm 2030",
                "C. Trở thành nước phát triển có thu nhập trung bình thấp",
                "D. Ưu tiên phát triển kinh tế vùng kinh tế trọng điểm phía Nam"
            ],
            "correct_answer": "A"
        },
        {
            "q_id": 2,
            "content": "Theo Nghị quyết số 42-NQ/TW, chính sách xã hội phải được đặt ở vị trí nào trong chiến lược phát triển?",
            "options": [
                "A. Đi sau phát triển kinh tế khi đã có đủ nguồn lực tài chính",
                "B. Đặt ngang tầm với phát triển kinh tế, gắn liền với bảo đảm tiến bộ và công bằng xã hội",
                "C. Chỉ tập trung hỗ trợ đối tượng yếu thế và hộ nghèo",
                "D. Là nhiệm vụ thứ yếu sau quốc phòng và an ninh"
            ],
            "correct_answer": "B"
        },
        {
            "q_id": 3,
            "content": "Nghị quyết số 44-NQ/TW xác định quan điểm cốt lõi nào về Chiến lược bảo vệ Tổ quốc trong tình hình mới?",
            "options": [
                "A. Chỉ tăng cường sức mạnh quân sự đơn thuần",
                "B. Bảo vệ Tổ quốc từ sớm, từ xa, giữ nước từ khi nước chưa nguy",
                "C. Chờ đợi diễn biến quốc tế để có đối sách cục bộ",
                "D. Dựa vào sự trợ giúp của các liên minh quân sự bên ngoài"
            ],
            "correct_answer": "B"
        },
        {
            "q_id": 4,
            "content": "Nghị quyết số 45-NQ/TW nhấn mạnh vai trò của đội ngũ trí thức trong giai đoạn mới là gì?",
            "options": [
                "A. Lực lượng lao động sáng tạo đặc biệt quan trọng trong tiến trình phát triển đất nước",
                "B. Lực lượng phụ trợ cho khối công nhân và nông dân",
                "C. Đội ngũ chỉ phục vụ nghiên cứu lý thuyết hàn lâm",
                "D. Thành phần tập trung chủ yếu ở khu vực tư nhân"
            ],
            "correct_answer": "A"
        },
        {
            "q_id": 5,
            "content": "Mục tiêu đến năm 2030 về phát triển đội ngũ trí thức theo Nghị quyết 45-NQ/TW là gì?",
            "options": [
                "A. Đạt trình độ tiên tiến của khu vực và thế giới ở một số lĩnh vực trọng điểm",
                "B. Gấp đôi số lượng tiến sĩ trong các cơ quan nhà nước",
                "C. Đưa toàn bộ trí thức đi tu nghiệp tại nước ngoài",
                "D. Phổ cập bằng đại học cho 90% dân số"
            ],
            "correct_answer": "A"
        },
        {
            "q_id": 6,
            "content": "Nguyên tắc cao nhất trong việc củng cố, tăng cường khối đại đoàn kết toàn dân tộc là gì?",
            "options": [
                "A. Lợi ích quốc gia - dân tộc là trên hết, trước hết, dựa trên nền tảng liên minh công - nông - trí thức",
                "B. Chia đều nguồn lực cho tất cả các địa phương",
                "C. Ưu tiên tuyệt đối cho phát triển đô thị loại đặc biệt",
                "D. Tập trung vào các dự án FDI nước ngoài"
            ],
            "correct_answer": "A"
        },
        {
            "q_id": 7,
            "content": "Yêu cầu đặt ra đối với cán bộ, Đảng viên trong việc học tập và thực hiện Nghị quyết là gì?",
            "options": [
                "A. Chỉ cần tham gia điểm danh đầy đủ buổi học trực tiếp",
                "B. Nắm vững quan điểm cốt lõi, liên hệ thực tiễn và xây dựng chương trình hành động cụ thể",
                "C. Đọc lướt qua tài liệu và hoàn thành trắc nghiệm hình thức",
                "D. Sao chép kế hoạch hành động của đơn vị khác"
            ],
            "correct_answer": "B"
        },
        {
            "q_id": 8,
            "content": "Quan điểm xây dựng nền an ninh nhân dân, quốc phòng toàn dân được xác định thế nào?",
            "options": [
                "A. Là sự nghiệp của toàn dân dưới sự lãnh đạo trực tiếp, toàn diện của Đảng",
                "B. Thuộc về trách nhiệm độc quyền của lực lượng vũ trang",
                "C. Chỉ triển khai tại các địa bàn biên giới và hải đảo",
                "D. Dựa vào ngân sách viện trợ quốc tế"
            ],
            "correct_answer": "A"
        },
        {
            "q_id": 9,
            "content": "Phương châm hành động 'Dân biết, dân bàn, dân làm, dân kiểm tra, dân giám sát, dân thụ hưởng' thể hiện bản chất gì?",
            "options": [
                "A. Dân chủ xã hội chủ nghĩa và quyền làm chủ thực sự của nhân dân",
                "B. Khẩu hiệu vận động quần chúng đơn thuần",
                "C. Thủ tục hành chính cần tinh gọn",
                "D. Quy chế làm việc nội bộ của các hội đoàn thể"
            ],
            "correct_answer": "A"
        },
        {
            "q_id": 10,
            "content": "Trọng tâm bảo vệ Tổ quốc trong thời đại số và không gian mạng là gì?",
            "options": [
                "A. Chủ động phòng ngừa, phát hiện, đấu tranh ngăn chặn các hoạt động chống phá trên không gian mạng",
                "B. Cắt đứt kết nối internet quốc tế trong tình huống khẩn cấp",
                "C. Ngăn cấm toàn bộ mạng xã hội nước ngoài hoạt động",
                "D. Chỉ bảo vệ máy chủ của cơ quan trung ương"
            ],
            "correct_answer": "A"
        }
    ]
}

async def seed_data():
    await init_db()
    db = get_database()
    
    # Kiểm tra xem đã có đề thi chưa
    existing_exam = await db["exams"].find_one({"is_active": True})
    if not existing_exam:
        res = await db["exams"].insert_one(SAMPLE_EXAM)
        print(f"[SEED] Đã tạo thành công đề thi mẫu: {SAMPLE_EXAM['title']} (ID: {res.inserted_id})")
    else:
        print(f"[SEED] Đề thi đã tồn tại: {existing_exam['title']} (ID: {existing_exam['_id']})")

    # Tạo tài khoản Đảng viên mẫu để kiểm thử ngay
    sample_phone = "0912345678"
    existing_user = await db["users"].find_one({"phone": sample_phone})
    if not existing_user:
        hashed = hash_password("NghiQuyet2026@")
        user_doc = {
            "phone": sample_phone,
            "full_name": "Nguyễn Văn An",
            "branch_id": "CB_TINH_UY_01",
            "password_hash": hashed,
            "role": "MEMBER",
            "created_at": datetime.now(timezone.utc)
        }
        user_res = await db["users"].insert_one(user_doc)
        print(f"[SEED] Đã tạo Đảng viên mẫu: {user_doc['full_name']} - SĐT: {sample_phone} / Mật khẩu: NghiQuyet2026@ (ID: {user_res.inserted_id})")
    else:
        print(f"[SEED] Đảng viên mẫu đã tồn tại: SĐT {sample_phone}")

    await close_db()

if __name__ == "__main__":
    asyncio.run(seed_data())
