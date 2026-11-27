# Stage 1: Build isolated virtual environment
FROM python:3.12-slim AS builder

WORKDIR /build

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Stage 2: Lean non-root FastAPI runtime
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"

RUN groupadd --gid 10001 vectradoc && \
    useradd --uid 10001 --gid vectradoc --shell /usr/sbin/nologin --create-home vectradoc

WORKDIR /app

COPY --from=builder /opt/venv /opt/venv
COPY backend/vectradoc_api ./vectradoc_api

RUN chown -R vectradoc:vectradoc /app

USER vectradoc

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2)" || exit 1

CMD ["uvicorn", "vectradoc_api.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]
