# Используем готовый образ с ffmpeg и Node.js
FROM node:20-alpine

# Устанавливаем ffmpeg и Python
RUN apk add --no-cache ffmpeg python3 py3-pip fontconfig

# Устанавливаем только необходимые Python пакеты (без Whisper)
RUN pip3 install --no-cache-dir --break-system-packages numpy

WORKDIR /app

COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./
RUN npm ci || npm install

COPY tsconfig.json ./
COPY src ./src
COPY src/config/defaults.json ./src/config/defaults.json

ENV PORT=4123
ENV LOG_LEVEL=debug
ENV OPENAI_API_KEY=""
ENV OPENAI_BASE_URL="https://openrouter.ai/api/v1"
ENV FONT_FILE="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

RUN npm run build

EXPOSE 4123
CMD ["npm", "start"]
