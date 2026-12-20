
import express from "express";
import { randomUUID } from "crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const app = express();
app.use(express.json({ limit: "100kb" }));

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.BRIDGE_API_KEY;
const tasks = [];

function authorized(req, res, next) {
  if (!API_KEY || req.headers.authorization !== `Bearer ${API_KEY}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

app.get("/", (req, res) => {
  res.json({ status: "online", message: "AI Bridge is running!" });
});

// Existing REST task board
app.post("/api/tasks", authorized, (req, res) => {
  const { title, description, assignedTo } = req.body;
  if (!title || typeof title !== "string") {
    return res.status(400).json({ error: "Task title required" });
  }

  const task = {
    id: randomUUID(),
    title,
    description: description || "",
    assignedTo: assignedTo || "any",
    status: "pending",
    result: "",
    createdAt: new Date().toISOString()
  };

  tasks.push(task);
  res.status(201).json(task);
});

app.get("/api/tasks", authorized, (req, res) => {
  res.json(tasks);
});

app.patch("/api/tasks/:id", authorized, (req, res) => {
  const task = tasks.find(t => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: "Task not found" });

  const { status, result } = req.body;
  if (status !== undefined) {
    if (!["pending", "in_progress", "completed"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }
    task.status = status;
  }
  if (result !== undefined) task.result = String(result);
  res.json(task);
});

// MCP server
function createMcpServer() {
  const server = new McpServer({
    name: "ai-bridge",
    version: "1.0.0"
  });

  server.registerTool(
    "create_task",
    {
      description: "Create a task on the shared AI Bridge board",
      inputSchema: {
        title: z.string(),
        description: z.string().optional(),
        assignedTo: z.string().optional()
      }
    },
    async ({ title, description = "", assignedTo = "any" }) => {
      const task = {
        id: randomUUID(),
        title,
        description,
        assignedTo,
        status: "pending",
        result: "",
        createdAt: new Date().toISOString()
      };
      tasks.push(task);
      return { content: [{ type: "text", text: JSON.stringify(task) }] };
    }
  );

  server.registerTool(
    "list_tasks",
    {
      description: "List all tasks on the shared AI Bridge board",
      inputSchema: {}
    },
    async () => ({
      content: [{ type: "text", text: JSON.stringify(tasks) }]
    })
  );

  server.registerTool(
    "update_task",
    {
      description: "Update a task status or result using its ID",
      inputSchema: {
        id: z.string(),
        status: z.enum(["pending", "in_progress", "completed"]).optional(),
        result: z.string().optional()
      }
    },
    async ({ id, status, result }) => {
      const task = tasks.find(t => t.id === id);
      if (!task) {
        return { content: [{ type: "text", text: "Task not found" }], isError: true };
      }
      if (status !== undefined) task.status = status;
      if (result !== undefined) task.result = result;
      return { content: [{ type: "text", text: JSON.stringify(task) }] };
    }
  );

  return server;
}

app.all("/mcp", authorized, async (req, res) => {
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined
  });

  res.on("close", () => {
    transport.close();
    server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error("MCP error:", error);
    if (!res.headersSent) res.status(500).end("MCP error");
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`AI Bridge running on port ${PORT}`);
});
