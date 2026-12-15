FROM ghcr.io/astral-sh/uv:python3.13-bookworm-slim

WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_NO_DEV=1 PATH="/app/.venv/bin:$PATH"

# Dependencies first: this layer is rebuilt only when the lock file changes.
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-install-project

COPY alembic.ini ./
COPY migrations ./migrations
COPY src ./src
RUN uv sync --locked

RUN useradd --create-home fraudlens && mkdir -p /data/audio && chown fraudlens /data/audio
USER fraudlens
ENV FRAUDLENS_STORAGE_DIR=/data/audio

EXPOSE 8000
CMD ["uvicorn", "fraudlens.bootstrap.asgi:app", "--host", "0.0.0.0", "--port", "8000"]
