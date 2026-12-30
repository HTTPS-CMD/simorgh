FROM python:3.13-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never \
    DJANGO_SETTINGS_MODULE=config.settings.prod MEDIA_ROOT=/data/media PATH=/app/.venv/bin:$PATH
WORKDIR /app
# A server that cannot reach pypi.org names a mirror here. The hashes of uv.lock are checked either way.
ARG PIP_INDEX_URL=https://pypi.org/simple
COPY pyproject.toml uv.lock ./
RUN pip install --no-cache-dir --root-user-action ignore -i "$PIP_INDEX_URL" uv \
 && uv export --quiet --frozen --no-dev --no-emit-project -o /tmp/requirements.txt \
 && uv venv --quiet && uv pip install --no-cache --require-hashes --default-index "$PIP_INDEX_URL" -r /tmp/requirements.txt \
 && pip uninstall --yes --quiet --root-user-action ignore uv && rm /tmp/requirements.txt
COPY . .
# Group 101 is the nginx group of the nginx image: uploaded files are 0640 and Nginx has to read them.
RUN groupadd -o -g 101 web && useradd -u 1000 -g web -M app && mkdir -p /data/media && chown -R app:web /data
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["python", "-c", "import urllib.request as u; u.urlopen(u.Request('http://127.0.0.1:8000/api/health/', headers={'Host': 'backend'}), timeout=4)"]
CMD ["sh", "-c", "exec gunicorn config.wsgi --bind 0.0.0.0:8000 --workers ${WEB_WORKERS:-3} --threads 4 --timeout 60 --access-logfile -"]
