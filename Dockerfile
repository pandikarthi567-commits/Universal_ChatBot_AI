FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    NLP_REQUIRE_SERVICE_TOKEN=1

RUN useradd --create-home --uid 1000 app
WORKDIR /app/python
COPY python/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY --chown=app:app python/main.py ./main.py
COPY --chown=app:app python/nlp ./nlp
COPY --chown=app:app python/analyzer ./analyzer
RUN mkdir -p /app/profiles /app/python/.nltk_data \
    && chown app:app /app/profiles /app/python/.nltk_data

USER app
RUN python -c "from nlp.nltk_setup import ensure_nltk_resources; missing = [name for name, ready in ensure_nltk_resources().items() if not ready]; assert not missing, missing"

EXPOSE 7860
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]
