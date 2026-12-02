use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use chrono::{DateTime, Utc};
use uuid::Uuid;
use mongodb::{Client, Database, options::ClientOptions};
use futures::stream::TryStreamExt;

use crate::config::Config;
use crate::models::{
    AttendanceDoc, BatchDoc, ExamDoc, ExamSessionDoc, LectureDoc, QuestionDoc, SecurityLogDoc,
    StudyProgressDoc, SubmissionDoc, UserDoc,
};
use crate::security::hash_password;

#[derive(Default)]
pub struct InMemoryStore {
    pub users: Vec<UserDoc>,
    pub lectures: Vec<LectureDoc>,
    pub batches: Vec<BatchDoc>,
    pub exams: Vec<ExamDoc>,
    pub attendances: Vec<AttendanceDoc>,
    pub study_progress: Vec<StudyProgressDoc>,
    pub exam_sessions: Vec<ExamSessionDoc>,
    pub submissions: Vec<SubmissionDoc>,
    pub security_logs: Vec<SecurityLogDoc>,
    // Rate limiter: IP -> list of request timestamps
    pub rate_limits: HashMap<String, Vec<DateTime<Utc>>>,
}

#[derive(Clone)]
pub struct AppState {
    pub config: Config,
    pub store: Arc<RwLock<InMemoryStore>>,
    pub mongo_db: Option<Database>,
}

impl AppState {
    pub async fn new(config: Config) -> Self {
        let mut store = InMemoryStore::default();
        let mut mongo_db: Option<Database> = None;

        // Kết nối MongoDB Atlas với Connection Pool max_pool_size = 100
        if let Ok(mut client_opts) = ClientOptions::parse(&config.mongodb_uri).await {
            client_opts.max_pool_size = Some(100);
            client_opts.min_pool_size = Some(5);
            if let Ok(client) = Client::with_options(client_opts) {
                let db = client.database(&config.database_name);
                if db.run_command(mongodb::bson::doc! { "ping": 1 }, None).await.is_ok() {
                    tracing::info!("✅ ÄĂ£ kết nối thành công tới MongoDB Atlas ({})", config.database_name);

                    // Nạp dữ liệu đã lưu từ MongoDB Atlas vào bộ nhớ
                    if let Ok(cursor) = db.collection::<UserDoc>("users").find(None, None).await {
                        if let Ok(list) = cursor.try_collect::<Vec<UserDoc>>().await {
                            store.users = list;
                        }
                    }
                    if let Ok(cursor) = db.collection::<BatchDoc>("batches").find(None, None).await {
                        if let Ok(list) = cursor.try_collect::<Vec<BatchDoc>>().await {
                            store.batches = list;
                        }
                    }
                    if let Ok(cursor) = db.collection::<ExamDoc>("exams").find(None, None).await {
                        if let Ok(list) = cursor.try_collect::<Vec<ExamDoc>>().await {
                            store.exams = list;
                        }
                    }
                    if let Ok(cursor) = db.collection::<LectureDoc>("lectures").find(None, None).await {
                        if let Ok(list) = cursor.try_collect::<Vec<LectureDoc>>().await {
                            store.lectures = list;
                        }
                    }
                    if let Ok(cursor) = db.collection::<SubmissionDoc>("submissions").find(None, None).await {
                        if let Ok(list) = cursor.try_collect::<Vec<SubmissionDoc>>().await {
                            store.submissions = list;
                        }
                    }
                    if let Ok(cursor) = db.collection::<StudyProgressDoc>("study_progress").find(None, None).await {
                        if let Ok(list) = cursor.try_collect::<Vec<StudyProgressDoc>>().await {
                            store.study_progress = list;
                        }
                    }

                    mongo_db = Some(db);
                } else {
                    tracing::warn!("⚠️ Không thể ping MongoDB Atlas, chạy tạm bằng In-Memory Store.");
                }
            }
        }

        // Seed sample active Exam (TW8)
        let sample_exam = ExamDoc {
                    batch_id: Some("batch_1".to_string()),
            id: Uuid::new_v4().to_string(),
            title: "Kiểm tra nhận thức: Nghị quyết Hội nghị lần thứ tám Ban Chấp hành Trung ương Đảng khóa XIII".to_string(),
            description: "Đợt học tập, quán triệt và kiểm tra nhận thức Nghị quyết Trung ương 8 khóa XIII dành cho toàn thể cán bộ, Đảng viên.".to_string(),
            lecture_id: Some("bai-giang-01".to_string()),
            duration_minutes: 15,
            passing_score: 80,
            is_active: true,
            questions: vec![
                QuestionDoc {
                    q_id: 1,
                    content: "Nghị quyết số 43-NQ/TW của Hội nghị Trung ương 8 khóa XIII xác định mục tiêu nào về phát huy truyền thống đại đoàn kết toàn dân tộc?".to_string(),
                    options: vec![
                        "A. Xây dựng nước ta ngày càng phồn vinh, hạnh phúc, văn minh và phát triển bền vững".to_string(),
                        "B. Hoàn thành mục tiêu công nghiệp hóa hiện đại hóa trước năm 2030".to_string(),
                        "C. Trở thành nước phát triển có thu nhập trung bình thấp".to_string(),
                        "D. Ưu tiên phát triển kinh tế vùng kinh tế trọng điểm phía Nam".to_string(),
                    ],
                    correct_answer: "A".to_string(),
                },
                QuestionDoc {
                    q_id: 2,
                    content: "Theo Nghị quyết số 42-NQ/TW, chính sách xã hội phải được đặt ở vị trí nào trong chiến lược phát triển?".to_string(),
                    options: vec![
                        "A. Đi sau phát triển kinh tế khi đã có đủ nguồn lực tài chính".to_string(),
                        "B. Đặt ngang tầm với phát triển kinh tế, gắn liền với bảo đảm tiến bộ và công bằng xã hội".to_string(),
                        "C. Chỉ tập trung hỗ trợ đối tượng yếu thế và hộ nghèo".to_string(),
                        "D. Là nhiệm vụ thứ yếu sau quốc phòng và an ninh".to_string(),
                    ],
                    correct_answer: "B".to_string(),
                },
                QuestionDoc {
                    q_id: 3,
                    content: "Nghị quyết số 44-NQ/TW xác định quan điểm cốt lõi nào về Chiến lược bảo vệ Tổ quốc trong tình hình mới?".to_string(),
                    options: vec![
                        "A. Chỉ tăng cường sức mạnh quân sự đơn thuần".to_string(),
                        "B. Bảo vệ Tổ quốc từ sớm, từ xa, giữ nước từ khi nước chưa nguy".to_string(),
                        "C. Chờ đợi diễn biến quốc tế để có đối sách cục bộ".to_string(),
                        "D. Dựa vào sự trợ giúp của các liên minh quân sự bên ngoài".to_string(),
                    ],
                    correct_answer: "B".to_string(),
                },
                QuestionDoc {
                    q_id: 4,
                    content: "Nghị quyết số 45-NQ/TW nhấn mạnh vai trò của đội ngũ trí thức trong giai đoạn mới là gì?".to_string(),
                    options: vec![
                        "A. Lực lượng lao động sáng tạo đặc biệt quan trọng trong tiến trình phát triển đất nước".to_string(),
                        "B. Lực lượng phụ trợ cho khối công nhân và nông dân".to_string(),
                        "C. Äá»™i ngũ chỉ phục vụ nghiên cứu lý thuyết hàn lâm".to_string(),
                        "D. Thành phần tập trung chủ yếu ở khu vực tư nhân".to_string(),
                    ],
                    correct_answer: "A".to_string(),
                },
                QuestionDoc {
                    q_id: 5,
                    content: "Mục tiêu đến năm 2030 về phát triển đội ngũ trí thức theo Nghị quyết 45-NQ/TW là gì?".to_string(),
                    options: vec![
                        "A. Đạt trình độ tiên tiến của khu vực và thế giới ở một số lĩnh vực trọng điểm".to_string(),
                        "B. Gấp đôi số lượng tiến sĩ trong các cơ quan nhà nước".to_string(),
                        "C. Đưa toàn bộ trí thức đi tu nghiệp tại nước ngoài".to_string(),
                        "D. Phổ cập bằng đại học cho 90% dân số".to_string(),
                    ],
                    correct_answer: "A".to_string(),
                },
            ],
        };
        // Chỉ seed nếu chưa có Ä‘á» thi nào
        if store.exams.is_empty() {
            store.exams.push(sample_exam.clone());
            if let Some(ref db) = mongo_db {
                let _ = db.collection::<ExamDoc>("exams").insert_one(sample_exam, None).await;
            }
        }

        // Seed 4 bài giảng mẫu có video xem được thật nếu chưa có
        if store.batches.is_empty() {
            store.batches.push(BatchDoc {
                id: "batch_1".to_string(),
                name: "Đợt 1".to_string(),
                status: "ACTIVE".to_string(),
                created_at: Utc::now(),
                lectures_title: None,
                lectures_subtitle: None,
                exams_title: None,
                exams_subtitle: None,
            });
        }

        if store.lectures.is_empty() {
            let sample_lectures = vec![
                LectureDoc {
                    batch_id: Some("batch_1".to_string()),
                    id: "bai-giang-01".to_string(),
                    order: 1,
                    title: "Phát huy truyền thống, sức mạnh đại đoàn kết toàn dân tộc".to_string(),
                    code: "CHUYĂN Äá»€ 01".to_string(),
                    resolution_number: "Nghị quyết số 43-NQ/TW".to_string(),
                    lecturer: "Báo cáo viên Đảng ủy Xã Thuận Hạnh".to_string(),
                    duration_minutes: 25,
                    description: "Nội dung cốt lõi về tiếp tục phát huy truyền thống, sức mạnh đại đoàn kết toàn dân tộc.".to_string(),
                    video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4".to_string(),
                    key_points: vec![
                        "Đại đoàn kết toàn dân tộc là truyền thống quý báu, nguồn sức mạnh to lớn.".to_string(),
                        "Phát huy dân chủ xã hội chủ nghĩa: Dân biết, dân bàn, dân làm, dân kiểm tra, dân giám sát, dân thụ hưởng.".to_string(),
                    ],
                },
                LectureDoc {
                    batch_id: Some("batch_1".to_string()),
                    id: "bai-giang-02".to_string(),
                    order: 2,
                    title: "Äá»•i mới, nâng cao chất lượng chính sách xã hội trong tình hình mới".to_string(),
                    code: "CHUYĂN Äá»€ 02".to_string(),
                    resolution_number: "Nghị quyết số 42-NQ/TW".to_string(),
                    lecturer: "Báo cáo viên Đảng ủy Xã Thuận Hạnh".to_string(),
                    duration_minutes: 30,
                    description: "Äá»•i mới căn bản, toàn diện chính sách xã hội lấy con người làm trung tâm.".to_string(),
                    video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4".to_string(),
                    key_points: vec![
                        "Chính sách xã hội đặt ngang tầm với chính sách kinh tế.".to_string(),
                        "Xây dựng hệ thống an sinh xã hội đa tầng, toàn diện, bao trùm.".to_string(),
                    ],
                },
                LectureDoc {
                    batch_id: Some("batch_1".to_string()),
                    id: "bai-giang-03".to_string(),
                    order: 3,
                    title: "Chiến lược bảo vệ Tổ quốc từ sớm, từ xa trong tình hình mới".to_string(),
                    code: "CHUYĂN Äá»€ 03".to_string(),
                    resolution_number: "Nghị quyết số 44-NQ/TW".to_string(),
                    lecturer: "Báo cáo viên Quân sự Xã Thuận Hạnh".to_string(),
                    duration_minutes: 35,
                    description: "Bảo vệ vững chắc độc lập, chủ quyền, toàn vẹn lãnh thổ từ khi nước chưa nguy.".to_string(),
                    video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4".to_string(),
                    key_points: vec![
                        "Giữ nước từ khi nước chưa nguy, tuyệt đối không để bị động, bất ngờ.".to_string(),
                        "Xây dựng thế trận lòng dân vững chắc.".to_string(),
                    ],
                },
                LectureDoc {
                    batch_id: Some("batch_1".to_string()),
                    id: "bai-giang-04".to_string(),
                    order: 4,
                    title: "Xây dựng và phát huy vai trò của đội ngũ trí thức Việt Nam".to_string(),
                    code: "CHUYĂN Äá»€ 04".to_string(),
                    resolution_number: "Nghị quyết số 45-NQ/TW".to_string(),
                    lecturer: "Báo cáo viên Đảng ủy Xã Thuận Hạnh".to_string(),
                    duration_minutes: 20,
                    description: "Xây dựng đội ngũ trí thức vững mạnh, thúc đẩy chuyển đổi số và phát triển bền vững.".to_string(),
                    video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4".to_string(),
                    key_points: vec![
                        "Äá»™i ngũ trí thức là lực lượng lao động sáng tạo đặc biệt quan trọng.".to_string(),
                        "Khuyến khích đổi mới sáng tạo và chuyển đổi số.".to_string(),
                    ],
                },
            ];
            store.lectures = sample_lectures.clone();
            if let Some(ref db) = mongo_db {
                let _ = db.collection::<LectureDoc>("lectures").insert_many(sample_lectures, None).await;
            }
        }

        // Seed Admin account (admin / admin@123)
        if !store.users.iter().any(|u| u.phone == "admin") {
            if let Ok(hashed_admin) = hash_password("admin@123") {
                let admin_doc = UserDoc {
                    id: Uuid::new_v4().to_string(),
                    phone: "admin".to_string(),
                    full_name: "Quản trị viên Hệ thống".to_string(),
                    branch_id: "CB_TH_01".to_string(),
                    date_of_birth: None,
                    password_hash: hashed_admin,
                    role: "ADMIN".to_string(),
                    failed_login_count: 0,
                    locked_until: None,
                    active_session_id: None,
                    created_at: Utc::now(),
                };
                store.users.push(admin_doc.clone());
                if let Some(ref db) = mongo_db {
                    let _ = db.collection::<UserDoc>("users").insert_one(admin_doc, None).await;
                }
            }
        }

        // Seed User account (0123456789 / 111111)
        if !store.users.iter().any(|u| u.phone == "0123456789") {
            if let Ok(hashed) = hash_password("111111") {
                let user_doc = UserDoc {
                    id: Uuid::new_v4().to_string(),
                    phone: "0123456789".to_string(),
                    full_name: "Đảng viên Mẫu".to_string(),
                    branch_id: "CB_TH_01".to_string(),
                    date_of_birth: Some("1990-05-19".to_string()),
                    password_hash: hashed,
                    role: "MEMBER".to_string(),
                    failed_login_count: 0,
                    locked_until: None,
                    active_session_id: None,
                    created_at: Utc::now(),
                };
                store.users.push(user_doc.clone());
                if let Some(ref db) = mongo_db {
                    let _ = db.collection::<UserDoc>("users").insert_one(user_doc, None).await;
                }
            }
        }

        Self {
            config,
            store: Arc::new(RwLock::new(store)),
            mongo_db,
        }
    }
}

