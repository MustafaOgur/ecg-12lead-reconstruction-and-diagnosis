FROM python:3.11-slim

WORKDIR /app

# Sistem bağımlılıkları (scipy için)
RUN apt-get update && apt-get install -y \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Python bağımlılıkları
COPY requirements.txt .
RUN pip install --no-cache-dir --timeout=300 -r requirements.txt

# Uygulama dosyaları
COPY config.json .
COPY app.py .
COPY models/ ./models/

EXPOSE 8000

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
