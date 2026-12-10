# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS assets
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY vite.config.ts tsconfig.json ./
COPY resources resources
RUN npm run build

FROM rust:1.100-slim-bookworm AS build
WORKDIR /src
COPY Cargo.toml Cargo.lock build.rs ./
COPY src src
COPY database database
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target \
    cargo build --release && cp target/release/clask /clask

FROM debian:bookworm-slim
# The framework's HTTP client (used to publish to Reverb) refuses to build without system CA roots, even for http://.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN useradd --system --uid 10001 --home-dir /app clask
WORKDIR /app
COPY --from=build /clask /app/clask
COPY resources/views resources/views
COPY --from=assets /src/public/build public/build
COPY public/favicon.ico public/favicon.ico
RUN mkdir -p storage/app storage/logs && chown -R clask storage
USER clask
ENV SERVER_HOST=0.0.0.0 SERVER_PORT=8000
EXPOSE 8000 8080
ENTRYPOINT ["/app/clask"]
