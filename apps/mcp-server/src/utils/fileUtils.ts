import fs from "fs/promises";
import path from "path";

export async function listFiles(baseDir: string): Promise<string[]> {
  const walk = async (dir: string): Promise<string[]> => {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files = await Promise.all(entries.map(e => {
      const fullPath = path.join(dir, e.name);
      return e.isDirectory() ? walk(fullPath) : fullPath;
    }));
    return files.flat();
  };
  return walk(baseDir);
}

export async function getFile(filePath: string): Promise<string> {
  return fs.readFile(filePath, "utf-8");
}

export async function searchCode(baseDir: string, query: string): Promise<{ file: string, line: number, text: string }[]> {
  const files = await listFiles(baseDir);
  const results: { file: string, line: number, text: string }[] = [];
  for (const f of files) {
    if (!f.endsWith(".ts") && !f.endsWith(".js")) continue;
    const lines = (await fs.readFile(f, "utf-8")).split("\n");
    lines.forEach((line, idx) => {
      if (line.includes(query)) results.push({ file: f, line: idx + 1, text: line.trim() });
    });
  }
  return results;
}
