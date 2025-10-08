FROM node:20
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY src ./src
RUN npm run build
ENV MCP_PORT=5123
CMD ["npm","run","start"]
