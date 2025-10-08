import { Express, Request, Response } from "express";

export function registerRoutes(app: Express) {
  // Проверка MCP сервера
  app.get("/mcp/ping", (req: Request, res: Response) => {
    res.json({ ok: true, tools: ["listFiles", "getFile", "searchCode", "stream"] });
  });

  // Streamable HTTP (для n8n)
  app.post("/mcp/stream", (req: Request, res: Response) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");

    // Сообщаем клиенту, что соединение установлено
    res.write(JSON.stringify({ event: "connected", ts: Date.now() }) + "\n");

    const body = req.body || {};

    switch (body.command) {
      case "listFiles":
        res.write(JSON.stringify({
          event: "result",
          data: ["src/index.ts", "src/routes.ts", "package.json"]
        }) + "\n");
        break;

      case "getFile":
        res.write(JSON.stringify({
          event: "result",
          data: { file: body.path, content: "// file content here" }
        }) + "\n");
        break;

      case "searchCode":
        res.write(JSON.stringify({
          event: "result",
          data: [{ file: "src/index.ts", line: 10, match: "express()" }]
        }) + "\n");
        break;

      default:
        res.write(JSON.stringify({ event: "error", message: "Unknown command" }) + "\n");
    }

    // Завершаем поток
    res.end(JSON.stringify({ event: "done" }) + "\n");
  });
}

