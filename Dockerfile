# -------- Base image with Node 20 on Debian (Bookworm) --------
  FROM node:20-bookworm-slim AS base

  # Avoid tzdata prompts etc
  ENV DEBIAN_FRONTEND=noninteractive
  
  # Install runtime tools:
  # - libreoffice (soffice) for PDF<->DOCX conversions
  # - poppler-utils (pdftoppm) for raster fallback
  # - fonts (DejaVu) to avoid tofu
  # - ghostscript occasionally helps with PDFs
  RUN apt-get update && apt-get install -y --no-install-recommends \
      libreoffice-writer libreoffice-draw libreoffice-core \
      poppler-utils \
      fonts-dejavu \
      ghostscript \
      ca-certificates \
    && rm -rf /var/lib/apt/lists/*
  
  # Create app directory
  WORKDIR /app
  
  # Only copy manifests first (better layer caching)
  COPY package*.json ./
  
  # Install prod deps (if you use `"type":"module"` it’s fine)
  RUN npm ci --omit=dev
  
  # Copy the rest of the app
  COPY . .
  
  # Environment
  ENV NODE_ENV=production \
      PORT=8080
  
  # Cloud Run listens on 0.0.0.0:$PORT
  EXPOSE 8080
  
  # Use Node’s built-in init to handle PID 1 signals
  CMD ["node", "server.js"]