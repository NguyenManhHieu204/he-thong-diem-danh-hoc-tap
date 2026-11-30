import logging
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from typing import Optional, Dict, Any, List
from datetime import datetime
from bson import ObjectId
import asyncio

from app.config import settings

logger = logging.getLogger("uvicorn.error")

class Database:
    client: Optional[AsyncIOMotorClient] = None
    db: Optional[AsyncIOMotorDatabase] = None
    is_mock: bool = False

db_wrapper = Database()

# In-Memory Fallback Store for offline local testing when MongoDB Atlas is not yet provisioned
class MockAsyncCollection:
    def __init__(self, name: str):
        self.name = name
        self.docs: List[Dict[str, Any]] = []

    async def create_index(self, keys, **kwargs):
        return f"mock_index_{self.name}"

    async def find_one(self, filter: Dict[str, Any], projection: Optional[Dict[str, Any]] = None):
        for doc in self.docs:
            match = True
            for k, v in filter.items():
                if k == "_id":
                    if str(doc.get("_id")) != str(v):
                        match = False
                        break
                elif doc.get(k) != v:
                    match = False
                    break
            if match:
                res = doc.copy()
                if projection:
                    # filter fields
                    for pk, pv in projection.items():
                        if pv == 0 and pk in res:
                            del res[pk]
                return res
        return None

    async def insert_one(self, doc: Dict[str, Any]):
        new_doc = doc.copy()
        if "_id" not in new_doc:
            new_doc["_id"] = ObjectId()
        self.docs.append(new_doc)
        class InsertResult:
            inserted_id = new_doc["_id"]
        return InsertResult()

    async def update_one(self, filter: Dict[str, Any], update: Dict[str, Any], upsert: bool = False):
        found = False
        for doc in self.docs:
            match = True
            for k, v in filter.items():
                if k == "_id":
                    if str(doc.get("_id")) != str(v):
                        match = False
                        break
                elif doc.get(k) != v:
                    match = False
                    break
            if match:
                found = True
                if "$set" in update:
                    doc.update(update["$set"])
                class UpdateResult:
                    modified_count = 1
                return UpdateResult()
        if not found and upsert:
            new_doc = filter.copy()
            if "$set" in update:
                new_doc.update(update["$set"])
            if "_id" not in new_doc:
                new_doc["_id"] = ObjectId()
            self.docs.append(new_doc)
            class UpsertResult:
                modified_count = 1
            return UpsertResult()
        class EmptyUpdateResult:
            modified_count = 0
        return EmptyUpdateResult()

    def find(self, filter: Optional[Dict[str, Any]] = None, projection: Optional[Dict[str, Any]] = None):
        filter = filter or {}
        results = []
        for doc in self.docs:
            match = True
            for k, v in filter.items():
                if k == "_id":
                    if str(doc.get("_id")) != str(v):
                        match = False
                        break
                elif doc.get(k) != v:
                    match = False
                    break
            if match:
                res = doc.copy()
                if projection:
                    for pk, pv in projection.items():
                        if pv == 0 and pk in res:
                            del res[pk]
                results.append(res)

        class AsyncCursor:
            def __init__(self, data):
                self.data = data
            def __aiter__(self):
                self._iter = iter(self.data)
                return self
            async def __anext__(self):
                try:
                    return next(self._iter)
                except StopIteration:
                    raise StopAsyncIteration
            async def to_list(self, length: Optional[int] = None):
                if length is not None:
                    return self.data[:length]
                return self.data
            def sort(self, *args, **kwargs):
                return self

        return AsyncCursor(results)

    async def count_documents(self, filter: Dict[str, Any] = None):
        filter = filter or {}
        count = 0
        for doc in self.docs:
            match = True
            for k, v in filter.items():
                if doc.get(k) != v:
                    match = False
                    break
            if match:
                count += 1
        return count


class MockAsyncDatabase:
    def __init__(self):
        self.collections = {
            "users": MockAsyncCollection("users"),
            "exams": MockAsyncCollection("exams"),
            "submissions": MockAsyncCollection("submissions"),
            "attendances": MockAsyncCollection("attendances"),
            "exam_sessions": MockAsyncCollection("exam_sessions"),
        }

    def __getitem__(self, name: str):
        if name not in self.collections:
            self.collections[name] = MockAsyncCollection(name)
        return self.collections[name]


async def init_db():
    """Khởi tạo kết nối MongoDB Atlas với Connection Pool maxPoolSize=100 và đánh chỉ mục tối ưu."""
    try:
        logger.info(f"Đang kết nối MongoDB: {settings.MONGODB_URI.split('@')[-1]}")
        client = AsyncIOMotorClient(
            settings.MONGODB_URI,
            maxPoolSize=settings.MAX_POOL_SIZE, # 100 theo SRS
            minPoolSize=settings.MIN_POOL_SIZE,
            serverSelectionTimeoutMS=2500,
            connectTimeoutMS=3000
        )
        # Kiểm tra kết nối nhanh
        await client.admin.command('ping')
        db_wrapper.client = client
        db_wrapper.db = client[settings.DATABASE_NAME]
        db_wrapper.is_mock = False
        logger.info("Kết nối MongoDB Atlas thành công!")
    except Exception as e:
        logger.warning(f"Không thể kết nối MongoDB Atlas ({e}). Kích hoạt In-Memory Driver cho môi trường Offline/Dev!")
        db_wrapper.db = MockAsyncDatabase()
        db_wrapper.is_mock = True

    # Tạo Indexes bắt buộc theo SRS
    try:
        users_col = db_wrapper.db["users"]
        # Đánh Index Unique cho số điện thoại
        await users_col.create_index([("phone", 1)], unique=True)
        
        submissions_col = db_wrapper.db["submissions"]
        # Đánh Compound Index cho user_id và exam_id để truy vấn nhanh < 50ms & chống nộp lặp
        await submissions_col.create_index([("user_id", 1), ("exam_id", 1)], unique=True)

        attendances_col = db_wrapper.db["attendances"]
        await attendances_col.create_index([("user_id", 1), ("date_str", 1)])
        
        logger.info("Hoàn tất tạo MongoDB Indexes theo đặc tả SRS!")
    except Exception as e:
        logger.error(f"Lỗi khi khởi tạo Indexes: {e}")

async def close_db():
    if db_wrapper.client:
        db_wrapper.client.close()
        logger.info("Đã đóng kết nối MongoDB.")

def get_database():
    if db_wrapper.db is None:
        db_wrapper.db = MockAsyncDatabase()
        db_wrapper.is_mock = True
    return db_wrapper.db
