from slowapi import Limiter
from slowapi.util import get_remote_address

# Rate Limiter tối đa 5 lượt gọi API nộp bài / 1 IP / 1 phút theo SRS
limiter = Limiter(
    key_func=get_remote_address,
    default_limits=["120/minute"],
    headers_enabled=True
)
