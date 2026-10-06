FROM python:3.12-slim AS base

WORKDIR /app

ENV PYTHONUTF8=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && pip install --no-cache-dir -r requirements.txt

FROM base AS test

COPY requirements-dev.txt .
RUN pip install --no-cache-dir -r requirements-dev.txt

COPY . .
COPY --from=fixtures . /fixtures
ENV TEST_FIXTURES_DIR=/fixtures

RUN python -m pytest tests/unit && touch /unit-tests-passed

FROM base

COPY --from=test /unit-tests-passed /tmp/unit-tests-passed

COPY . .

RUN chmod +x docker-entrypoint.sh && useradd --uid 1000 --user-group --create-home --shell /usr/sbin/nologin app

EXPOSE 8000

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--root-path", "/backend", \
     "--proxy-headers", "--forwarded-allow-ips", "*", "--ws-max-size", "4194304", "--no-server-header"]
