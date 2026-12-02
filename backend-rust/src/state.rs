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

        // Káº¿t ná»‘i MongoDB Atlas vá»›i Connection Pool max_pool_size = 100
        if let Ok(mut client_opts) = ClientOptions::parse(&config.mongodb_uri).await {
            client_opts.max_pool_size = Some(100);
            client_opts.min_pool_size = Some(5);
            if let Ok(client) = Client::with_options(client_opts) {
                let db = client.database(&config.database_name);
                if db.run_command(mongodb::bson::doc! { "ping": 1 }, None).await.is_ok() {
                    tracing::info!("âœ… ÄĂ£ káº¿t ná»‘i thĂ nh cĂ´ng tá»›i MongoDB Atlas ({})", config.database_name);

                    // Náº¡p dá»¯ liá»‡u Ä‘Ă£ lÆ°u tá»« MongoDB Atlas vĂ o bá»™ nhá»›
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
                    tracing::warn!("â ï¸ KhĂ´ng thá»ƒ ping MongoDB Atlas, cháº¡y táº¡m báº±ng In-Memory Store.");
                }
            }
        }

        // Seed sample active Exam (TW8)
        let sample_exam = ExamDoc {
                    batch_id: Some("batch_1".to_string()),
            id: Uuid::new_v4().to_string(),
            title: "Kiá»ƒm tra nháº­n thá»©c: Nghá»‹ quyáº¿t Há»™i nghá»‹ láº§n thá»© tĂ¡m Ban Cháº¥p hĂ nh Trung Æ°Æ¡ng Äáº£ng khĂ³a XIII".to_string(),
            description: "Äá»£t há»c táº­p, quĂ¡n triá»‡t vĂ  kiá»ƒm tra nháº­n thá»©c Nghá»‹ quyáº¿t Trung Æ°Æ¡ng 8 khĂ³a XIII dĂ nh cho toĂ n thá»ƒ cĂ¡n bá»™, Äáº£ng viĂªn.".to_string(),
            lecture_id: Some("bai-giang-01".to_string()),
            duration_minutes: 15,
            passing_score: 80,
            is_active: true,
            questions: vec![
                QuestionDoc {
                    q_id: 1,
                    content: "Nghá»‹ quyáº¿t sá»‘ 43-NQ/TW cá»§a Há»™i nghá»‹ Trung Æ°Æ¡ng 8 khĂ³a XIII xĂ¡c Ä‘á»‹nh má»¥c tiĂªu nĂ o vá» phĂ¡t huy truyá»n thá»‘ng Ä‘áº¡i Ä‘oĂ n káº¿t toĂ n dĂ¢n tá»™c?".to_string(),
                    options: vec![
                        "A. XĂ¢y dá»±ng nÆ°á»›c ta ngĂ y cĂ ng phá»“n vinh, háº¡nh phĂºc, vÄƒn minh vĂ  phĂ¡t triá»ƒn bá»n vá»¯ng".to_string(),
                        "B. HoĂ n thĂ nh má»¥c tiĂªu cĂ´ng nghiá»‡p hĂ³a hiá»‡n Ä‘áº¡i hĂ³a trÆ°á»›c nÄƒm 2030".to_string(),
                        "C. Trá»Ÿ thĂ nh nÆ°á»›c phĂ¡t triá»ƒn cĂ³ thu nháº­p trung bĂ¬nh tháº¥p".to_string(),
                        "D. Æ¯u tiĂªn phĂ¡t triá»ƒn kinh táº¿ vĂ¹ng kinh táº¿ trá»ng Ä‘iá»ƒm phĂ­a Nam".to_string(),
                    ],
                    correct_answer: "A".to_string(),
                },
                QuestionDoc {
                    q_id: 2,
                    content: "Theo Nghá»‹ quyáº¿t sá»‘ 42-NQ/TW, chĂ­nh sĂ¡ch xĂ£ há»™i pháº£i Ä‘Æ°á»£c Ä‘áº·t á»Ÿ vá»‹ trĂ­ nĂ o trong chiáº¿n lÆ°á»£c phĂ¡t triá»ƒn?".to_string(),
                    options: vec![
                        "A. Äi sau phĂ¡t triá»ƒn kinh táº¿ khi Ä‘Ă£ cĂ³ Ä‘á»§ nguá»“n lá»±c tĂ i chĂ­nh".to_string(),
                        "B. Äáº·t ngang táº§m vá»›i phĂ¡t triá»ƒn kinh táº¿, gáº¯n liá»n vá»›i báº£o Ä‘áº£m tiáº¿n bá»™ vĂ  cĂ´ng báº±ng xĂ£ há»™i".to_string(),
                        "C. Chá»‰ táº­p trung há»— trá»£ Ä‘á»‘i tÆ°á»£ng yáº¿u tháº¿ vĂ  há»™ nghĂ¨o".to_string(),
                        "D. LĂ  nhiá»‡m vá»¥ thá»© yáº¿u sau quá»‘c phĂ²ng vĂ  an ninh".to_string(),
                    ],
                    correct_answer: "B".to_string(),
                },
                QuestionDoc {
                    q_id: 3,
                    content: "Nghá»‹ quyáº¿t sá»‘ 44-NQ/TW xĂ¡c Ä‘á»‹nh quan Ä‘iá»ƒm cá»‘t lĂµi nĂ o vá» Chiáº¿n lÆ°á»£c báº£o vá»‡ Tá»• quá»‘c trong tĂ¬nh hĂ¬nh má»›i?".to_string(),
                    options: vec![
                        "A. Chá»‰ tÄƒng cÆ°á»ng sá»©c máº¡nh quĂ¢n sá»± Ä‘Æ¡n thuáº§n".to_string(),
                        "B. Báº£o vá»‡ Tá»• quá»‘c tá»« sá»›m, tá»« xa, giá»¯ nÆ°á»›c tá»« khi nÆ°á»›c chÆ°a nguy".to_string(),
                        "C. Chá» Ä‘á»£i diá»…n biáº¿n quá»‘c táº¿ Ä‘á»ƒ cĂ³ Ä‘á»‘i sĂ¡ch cá»¥c bá»™".to_string(),
                        "D. Dá»±a vĂ o sá»± trá»£ giĂºp cá»§a cĂ¡c liĂªn minh quĂ¢n sá»± bĂªn ngoĂ i".to_string(),
                    ],
                    correct_answer: "B".to_string(),
                },
                QuestionDoc {
                    q_id: 4,
                    content: "Nghá»‹ quyáº¿t sá»‘ 45-NQ/TW nháº¥n máº¡nh vai trĂ² cá»§a Ä‘á»™i ngÅ© trĂ­ thá»©c trong giai Ä‘oáº¡n má»›i lĂ  gĂ¬?".to_string(),
                    options: vec![
                        "A. Lá»±c lÆ°á»£ng lao Ä‘á»™ng sĂ¡ng táº¡o Ä‘áº·c biá»‡t quan trá»ng trong tiáº¿n trĂ¬nh phĂ¡t triá»ƒn Ä‘áº¥t nÆ°á»›c".to_string(),
                        "B. Lá»±c lÆ°á»£ng phá»¥ trá»£ cho khá»‘i cĂ´ng nhĂ¢n vĂ  nĂ´ng dĂ¢n".to_string(),
                        "C. Äá»™i ngÅ© chá»‰ phá»¥c vá»¥ nghiĂªn cá»©u lĂ½ thuyáº¿t hĂ n lĂ¢m".to_string(),
                        "D. ThĂ nh pháº§n táº­p trung chá»§ yáº¿u á»Ÿ khu vá»±c tÆ° nhĂ¢n".to_string(),
                    ],
                    correct_answer: "A".to_string(),
                },
                QuestionDoc {
                    q_id: 5,
                    content: "Má»¥c tiĂªu Ä‘áº¿n nÄƒm 2030 vá» phĂ¡t triá»ƒn Ä‘á»™i ngÅ© trĂ­ thá»©c theo Nghá»‹ quyáº¿t 45-NQ/TW lĂ  gĂ¬?".to_string(),
                    options: vec![
                        "A. Äáº¡t trĂ¬nh Ä‘á»™ tiĂªn tiáº¿n cá»§a khu vá»±c vĂ  tháº¿ giá»›i á»Ÿ má»™t sá»‘ lÄ©nh vá»±c trá»ng Ä‘iá»ƒm".to_string(),
                        "B. Gáº¥p Ä‘Ă´i sá»‘ lÆ°á»£ng tiáº¿n sÄ© trong cĂ¡c cÆ¡ quan nhĂ  nÆ°á»›c".to_string(),
                        "C. ÄÆ°a toĂ n bá»™ trĂ­ thá»©c Ä‘i tu nghiá»‡p táº¡i nÆ°á»›c ngoĂ i".to_string(),
                        "D. Phá»• cáº­p báº±ng Ä‘áº¡i há»c cho 90% dĂ¢n sá»‘".to_string(),
                    ],
                    correct_answer: "A".to_string(),
                },
            ],
        };
        // Chá»‰ seed náº¿u chÆ°a cĂ³ Ä‘á» thi nĂ o
        if store.exams.is_empty() {
            store.exams.push(sample_exam.clone());
            if let Some(ref db) = mongo_db {
                let _ = db.collection::<ExamDoc>("exams").insert_one(sample_exam, None).await;
            }
        }

        // Seed 4 bĂ i giáº£ng máº«u cĂ³ video xem Ä‘Æ°á»£c tháº­t náº¿u chÆ°a cĂ³
        if store.batches.is_empty() {
            store.batches.push(BatchDoc {
                id: "batch_1".to_string(),
                name: "Äá»£t 1".to_string(),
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
                    title: "PhĂ¡t huy truyá»n thá»‘ng, sá»©c máº¡nh Ä‘áº¡i Ä‘oĂ n káº¿t toĂ n dĂ¢n tá»™c".to_string(),
                    code: "CHUYĂN Äá»€ 01".to_string(),
                    resolution_number: "Nghá»‹ quyáº¿t sá»‘ 43-NQ/TW".to_string(),
                    lecturer: "BĂ¡o cĂ¡o viĂªn Äáº£ng á»§y XĂ£ Thuáº­n Háº¡nh".to_string(),
                    duration_minutes: 25,
                    description: "Ná»™i dung cá»‘t lĂµi vá» tiáº¿p tá»¥c phĂ¡t huy truyá»n thá»‘ng, sá»©c máº¡nh Ä‘áº¡i Ä‘oĂ n káº¿t toĂ n dĂ¢n tá»™c.".to_string(),
                    video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4".to_string(),
                    key_points: vec![
                        "Äáº¡i Ä‘oĂ n káº¿t toĂ n dĂ¢n tá»™c lĂ  truyá»n thá»‘ng quĂ½ bĂ¡u, nguá»“n sá»©c máº¡nh to lá»›n.".to_string(),
                        "PhĂ¡t huy dĂ¢n chá»§ xĂ£ há»™i chá»§ nghÄ©a: DĂ¢n biáº¿t, dĂ¢n bĂ n, dĂ¢n lĂ m, dĂ¢n kiá»ƒm tra, dĂ¢n giĂ¡m sĂ¡t, dĂ¢n thá»¥ hÆ°á»Ÿng.".to_string(),
                    ],
                },
                LectureDoc {
                    batch_id: Some("batch_1".to_string()),
                    id: "bai-giang-02".to_string(),
                    order: 2,
                    title: "Äá»•i má»›i, nĂ¢ng cao cháº¥t lÆ°á»£ng chĂ­nh sĂ¡ch xĂ£ há»™i trong tĂ¬nh hĂ¬nh má»›i".to_string(),
                    code: "CHUYĂN Äá»€ 02".to_string(),
                    resolution_number: "Nghá»‹ quyáº¿t sá»‘ 42-NQ/TW".to_string(),
                    lecturer: "BĂ¡o cĂ¡o viĂªn Äáº£ng á»§y XĂ£ Thuáº­n Háº¡nh".to_string(),
                    duration_minutes: 30,
                    description: "Äá»•i má»›i cÄƒn báº£n, toĂ n diá»‡n chĂ­nh sĂ¡ch xĂ£ há»™i láº¥y con ngÆ°á»i lĂ m trung tĂ¢m.".to_string(),
                    video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4".to_string(),
                    key_points: vec![
                        "ChĂ­nh sĂ¡ch xĂ£ há»™i Ä‘áº·t ngang táº§m vá»›i chĂ­nh sĂ¡ch kinh táº¿.".to_string(),
                        "XĂ¢y dá»±ng há»‡ thá»‘ng an sinh xĂ£ há»™i Ä‘a táº§ng, toĂ n diá»‡n, bao trĂ¹m.".to_string(),
                    ],
                },
                LectureDoc {
                    batch_id: Some("batch_1".to_string()),
                    id: "bai-giang-03".to_string(),
                    order: 3,
                    title: "Chiáº¿n lÆ°á»£c báº£o vá»‡ Tá»• quá»‘c tá»« sá»›m, tá»« xa trong tĂ¬nh hĂ¬nh má»›i".to_string(),
                    code: "CHUYĂN Äá»€ 03".to_string(),
                    resolution_number: "Nghá»‹ quyáº¿t sá»‘ 44-NQ/TW".to_string(),
                    lecturer: "BĂ¡o cĂ¡o viĂªn QuĂ¢n sá»± XĂ£ Thuáº­n Háº¡nh".to_string(),
                    duration_minutes: 35,
                    description: "Báº£o vá»‡ vá»¯ng cháº¯c Ä‘á»™c láº­p, chá»§ quyá»n, toĂ n váº¹n lĂ£nh thá»• tá»« khi nÆ°á»›c chÆ°a nguy.".to_string(),
                    video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4".to_string(),
                    key_points: vec![
                        "Giá»¯ nÆ°á»›c tá»« khi nÆ°á»›c chÆ°a nguy, tuyá»‡t Ä‘á»‘i khĂ´ng Ä‘á»ƒ bá»‹ Ä‘á»™ng, báº¥t ngá».".to_string(),
                        "XĂ¢y dá»±ng tháº¿ tráº­n lĂ²ng dĂ¢n vá»¯ng cháº¯c.".to_string(),
                    ],
                },
                LectureDoc {
                    batch_id: Some("batch_1".to_string()),
                    id: "bai-giang-04".to_string(),
                    order: 4,
                    title: "XĂ¢y dá»±ng vĂ  phĂ¡t huy vai trĂ² cá»§a Ä‘á»™i ngÅ© trĂ­ thá»©c Viá»‡t Nam".to_string(),
                    code: "CHUYĂN Äá»€ 04".to_string(),
                    resolution_number: "Nghá»‹ quyáº¿t sá»‘ 45-NQ/TW".to_string(),
                    lecturer: "BĂ¡o cĂ¡o viĂªn Äáº£ng á»§y XĂ£ Thuáº­n Háº¡nh".to_string(),
                    duration_minutes: 20,
                    description: "XĂ¢y dá»±ng Ä‘á»™i ngÅ© trĂ­ thá»©c vá»¯ng máº¡nh, thĂºc Ä‘áº©y chuyá»ƒn Ä‘á»•i sá»‘ vĂ  phĂ¡t triá»ƒn bá»n vá»¯ng.".to_string(),
                    video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4".to_string(),
                    key_points: vec![
                        "Äá»™i ngÅ© trĂ­ thá»©c lĂ  lá»±c lÆ°á»£ng lao Ä‘á»™ng sĂ¡ng táº¡o Ä‘áº·c biá»‡t quan trá»ng.".to_string(),
                        "Khuyáº¿n khĂ­ch Ä‘á»•i má»›i sĂ¡ng táº¡o vĂ  chuyá»ƒn Ä‘á»•i sá»‘.".to_string(),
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
                    full_name: "Quáº£n trá»‹ viĂªn Há»‡ thá»‘ng".to_string(),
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
                    full_name: "Äáº£ng viĂªn Máº«u".to_string(),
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

