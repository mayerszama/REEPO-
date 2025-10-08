#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import fetch from "node-fetch";
import fs from "fs";
import path from "path";
import {
  ListToolsRequestSchema,
  ListToolsResultSchema,
  CallToolRequestSchema,
  CallToolResultSchema,
} from "@modelcontextprotocol/sdk/types.js";

const baseUrl = process.env.N8N_BASE_URL;
const token = process.env.N8N_API_TOKEN;
if (!baseUrl || !token) {
  console.error("N8N_BASE_URL and N8N_API_TOKEN are required");
  process.exit(1);
}

const server = new Server({ name: "n8n-mcp", version: "0.1.0" }, { capabilities: { tools: {} } });

// Логирование в домашнюю папку пользователя
const logFile = path.join(process.env.HOME || process.env.USERPROFILE || '/tmp', 'mcp-n8n.log');
try { 
  fs.appendFileSync(logFile, `[start] ${new Date().toISOString()}\n`); 
} catch (e) {
  console.error('Log error:', e.message);
}

async function n8nRequest(path, init = {}) {
  const res = await fetch(`${baseUrl}/api/v1${path}`, {
    ...init,
    headers: {
      "X-N8N-API-KEY": token,
      "Content-Type": "application/json",
      ...(init.headers || {})
    }
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}

// Реестр tools в соответствии с MCP 0.6
const toolRegistry = new Map();

function registerTool(name, description, inputSchema, handler) {
  toolRegistry.set(name, { name, description, inputSchema, handler });
}

// handlers tools/list
server.setRequestHandler(ListToolsRequestSchema, async (_req) => {
  try { 
    fs.appendFileSync(logFile, `[list] count=${toolRegistry.size} ${new Date().toISOString()}\n`); 
  } catch (e) {
    console.error('Log error:', e.message);
  }
  const tools = Array.from(toolRegistry.values()).map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
  }));
  return ListToolsResultSchema.parse({ tools });
});

// handlers tools/call
server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args } = req.params;
  const tool = toolRegistry.get(name);
  if (!tool) {
    return CallToolResultSchema.parse({
      content: [{ type: "text", text: `Tool not found: ${name}` }],
      isError: true,
    });
  }
  const resultText = await tool.handler(args || {});
  return CallToolResultSchema.parse({
    content: [{ type: "text", text: typeof resultText === "string" ? resultText : JSON.stringify(resultText) }],
  });
});

// Регистрация наших трех инструментов
registerTool(
  "createWorkflow",
  "Создать воркфлоу n8n",
  {
    type: "object",
    required: ["name", "nodes", "connections"],
    properties: {
      name: { type: "string" },
      nodes: { type: "array" },
      connections: { type: "object" },
      active: { type: "boolean" },
    },
  },
  async (args) => {
    const wf = await n8nRequest("/workflows", { method: "POST", body: JSON.stringify(args) });
    return { id: wf.id };
  }
);

registerTool(
  "updateWorkflow",
  "Обновить воркфлоу n8n",
  {
    type: "object",
    required: ["id", "patch"],
    properties: {
      id: { type: "number" },
      patch: { type: "object" },
    },
  },
  async ({ id, patch }) => {
    const wf = await n8nRequest(`/workflows/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
    return { updated: wf.id };
  }
);

registerTool(
  "executeTest",
  "Запустить тестовое исполнение воркфлоу",
  {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "number" },
      payload: { type: "object" },
    },
  },
  async ({ id, payload }) => {
    const res = await n8nRequest(`/workflows/${id}/run`, { method: "POST", body: JSON.stringify(payload || {}) });
    return res;
  }
);

// Простой ping tool для проверки подключения MCP
registerTool(
  "ping",
  "Проверка доступности MCP сервера",
  {
    type: "object",
    properties: {}
  },
  async () => {
    return { ok: true, ts: new Date().toISOString() };
  }
);

server.connect(new StdioServerTransport());






