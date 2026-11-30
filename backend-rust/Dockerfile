# Stage 1: Build & Run
FROM rust:latest
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && echo "fn main() {}" > src/main.rs && cargo build --release && rm -rf src
COPY src ./src
RUN touch src/main.rs && cargo build --release
ENV ENVIRONMENT=production
ENV PORT=8000
EXPOSE 8000
CMD ["/app/target/release/he-thong-diem-danh-backend"]
