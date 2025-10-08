import express from "express";
import { registerRoutes } from "./routes.js";

const app = express();
app.use(express.json({ limit: "10mb" }));

registerRoutes(app);

const PORT = parseInt(process.env.MCP_PORT || "5123");
app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ MCP Server running at http://0.0.0.0:${PORT}`);
});
