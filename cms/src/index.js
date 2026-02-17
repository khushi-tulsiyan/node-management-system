require("dotenv").config();

const path = require("path");
const http = require("http");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const axios = require("axios");
const FormData = require("form-data");
const { Server } = require("socket.io");
const { initDb, run, all, get } = require("./db");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

const PORT = Number(process.env.PORT || 4000);
const upload = multer({ storage: multer.memoryStorage() });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "cms" });
});

app.post("/nodes/register", async (req, res) => {
  try {
    const { nodeId, ip, port } = req.body;
    if (!nodeId || !ip || !port) {
      res.status(400).json({ error: "nodeId, ip and port are required" });
      return;
    }

    const now = new Date().toISOString();
    await run(
      `
      INSERT INTO nodes (node_id, ip, port, status, created_at, updated_at, last_seen_at)
      VALUES (?, ?, ?, 'connected', ?, ?, ?)
      ON CONFLICT(node_id) DO UPDATE SET
        ip=excluded.ip,
        port=excluded.port,
        status='connected',
        updated_at=excluded.updated_at,
        last_seen_at=excluded.last_seen_at
      `,
      [nodeId, ip, Number(port), now, now, now]
    );

    const node = await get("SELECT * FROM nodes WHERE node_id = ?", [nodeId]);
    io.emit("node_registered", node);
    res.status(201).json({ message: "Node registered", node });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/nodes/:nodeId/disconnect", async (req, res) => {
  try {
    const { nodeId } = req.params;
    const now = new Date().toISOString();
    const result = await run(
      "UPDATE nodes SET status='disconnected', updated_at=? WHERE node_id=?",
      [now, nodeId]
    );

    if (result.changes === 0) {
      res.status(404).json({ error: `Node ${nodeId} not found` });
      return;
    }

    const node = await get("SELECT * FROM nodes WHERE node_id = ?", [nodeId]);
    io.emit("node_disconnected", node);
    res.json({ message: "Node marked disconnected", node });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/nodes", async (_req, res) => {
  try {
    const rows = await all(
      `
      SELECT
        n.node_id AS nodeId,
        n.ip,
        n.port,
        n.status,
        n.last_seen_at AS lastSeenAt,
        n.updated_at AS updatedAt,
        ul.filename AS lastUploadFile,
        ul.status AS lastUploadStatus,
        ul.message AS lastUploadMessage,
        ul.uploaded_at AS lastUploadAt
      FROM nodes n
      LEFT JOIN upload_logs ul
        ON ul.id = (
          SELECT id
          FROM upload_logs x
          WHERE x.node_id = n.node_id
          ORDER BY x.uploaded_at DESC, x.id DESC
          LIMIT 1
        )
      ORDER BY n.node_id ASC
      `
    );
    res.json({ nodes: rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "multipart/form-data with file is required" });
      return;
    }

    const connectedNodes = await all(
      "SELECT node_id, ip, port FROM nodes WHERE status='connected'"
    );

    if (connectedNodes.length === 0) {
      res.status(400).json({ error: "No connected nodes available" });
      return;
    }

    const results = await Promise.all(
      connectedNodes.map(async (node) => {
        const now = new Date().toISOString();
        const form = new FormData();
        form.append("file", req.file.buffer, req.file.originalname);
        form.append("fromCms", "true");

        try {
          const uploadRes = await axios.post(
            `http://${node.ip}:${node.port}/upload`,
            form,
            {
              headers: form.getHeaders(),
              timeout: 10000
            }
          );

          const message = uploadRes.data?.message || "File uploaded";
          await run(
            "INSERT INTO upload_logs (node_id, filename, status, message, uploaded_at) VALUES (?, ?, 'success', ?, ?)",
            [node.node_id, req.file.originalname, message, now]
          );

          const payload = {
            nodeId: node.node_id,
            filename: req.file.originalname,
            status: "success",
            message,
            uploadedAt: now
          };
          io.emit("upload_result", payload);
          return payload;
        } catch (error) {
          const message =
            error.response?.data?.error ||
            error.message ||
            "Upload failed at node";
          await run(
            "INSERT INTO upload_logs (node_id, filename, status, message, uploaded_at) VALUES (?, ?, 'failed', ?, ?)",
            [node.node_id, req.file.originalname, message, now]
          );
          const payload = {
            nodeId: node.node_id,
            filename: req.file.originalname,
            status: "failed",
            message,
            uploadedAt: now
          };
          io.emit("upload_result", payload);
          return payload;
        }
      })
    );

    res.json({
      message: "Upload propagated to connected nodes",
      filename: req.file.originalname,
      results
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("*", (req, res) => {
  if (req.path.startsWith("/nodes") || req.path.startsWith("/upload")) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

async function start() {
  await initDb();
  server.listen(PORT, () => {
    console.log(`CMS listening on http://localhost:${PORT}`);
  });
}

start().catch((error) => {
  console.error("Failed to start CMS:", error);
  process.exit(1);
});
