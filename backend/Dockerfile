FROM python:3.11-slim

# Thiết lập biến môi trường tối ưu cho Python
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ENVIRONMENT=production

WORKDIR /app

# Cài đặt gcc và các công cụ biên dịch nhị phân
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Biên dịch mã nguồn nhị phân bằng Cython chống dịch ngược
RUN python setup_cython.py build_ext --inplace || true

# Xóa các file .c sinh ra để tối ưu dung lượng image
RUN find . -name "*.c" -delete

EXPOSE 8000

# Chạy Uvicorn 100% Async
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
