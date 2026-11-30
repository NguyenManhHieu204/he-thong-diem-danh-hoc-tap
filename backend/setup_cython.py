"""
Cython Build Script: Biên dịch mã nguồn Backend Python thành file nhị phân (.so trên Linux / .pyd trên Windows)
Giúp chống dịch ngược mã nguồn, bảo vệ các thuật toán bảo mật (Argon2id, EdDSA, HMAC-SHA256)
khi triển khai lên máy chủ Render.com theo yêu cầu SRS Mục 4.

Cách chạy:
    python setup_cython.py build_ext --inplace
"""

from setuptools import setup, Extension
import sys

try:
    from Cython.Build import cythonize
    has_cython = True
except ImportError:
    has_cython = False

modules_to_compile = [
    "app/security.py",
    "app/database.py",
    "app/routes/exams.py",
    "app/routes/auth.py",
]

if has_cython:
    extensions = [
        Extension(
            name=mod.replace("/", ".").replace(".py", ""),
            sources=[mod]
        )
        for mod in modules_to_compile
    ]
    setup(
        name="HocTapNghiQuyetBackend",
        ext_modules=cythonize(
            extensions,
            compiler_directives={
                "language_level": "3",
                "always_allow_keywords": True
            }
        )
    )
else:
    print("[WARNING] Thư viện Cython chưa được cài đặt. Chạy 'pip install Cython' trước khi biên dịch nhị phân.")
