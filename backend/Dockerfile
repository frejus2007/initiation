FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
# Le seed est idempotent : il crée les tables manquantes et n'ajoute un défi
# que s'il est absent. Aucun compte administrateur n'est créé ici.
CMD ["sh", "-c", "python -m seed.challenges_seed && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
