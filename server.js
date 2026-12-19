import express from "express";

const app = express();
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    status: "online",
    message: "AI Bridge is running!"
  });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`AI Bridge running on port ${PORT}`);
});
import express from "express";
import { randomUUID } from "crypto";

const app = express();
app.use(express.json({ limit: "100kb" }));

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.BRIDGE_API_KEY;

const tasks = [];

app.get("/", (req, res) => {
  res.json({ status: "online", message: "AI Bridge is running!" });
});

// Secure API access
app.use("/api", (req, res, next) => {
  const token = req.headers.authorization;

  if (!API_KEY || token !== `Bearer ${API_KEY}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  next();
});

// Create a task
app.post("/api/tasks", (req, res) => {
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

// Read all tasks
app.get("/api/tasks", (req, res) => {
  res.json(tasks);
});

// Update task status and result
app.patch("/api/tasks/:id", (req, res) => {
  const task = tasks.find(t => t.id === req.params.id);

  if (!task) {
    return res.status(404).json({ error: "Task not found" });
  }

  const { status, result } = req.body;

  if (status !== undefined) {
    const allowed = ["pending", "in_progress", "completed"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }
    task.status = status;
  }

  if (result !== undefined) {
    task.result = String(result);
  }

  res.json(task);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`AI Bridge running on port ${PORT}`);
});
