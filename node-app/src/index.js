require("dotenv").config();

const fs = require("fs");
const path = require("path");
const express = require("express");
const multer = require("multer");
const axios = require("axios");

const app = express();
const upload = multer({ storage: multer.memoryStorage() });

const NODE_ID = process.env.NODE_ID || `node-${Math.random().toString(36).slice(2, 8)}`;
const NODE_HOST = process.env.NODE_HOST || "127.0.0.1";
const NODE_PORT = Number(process.env.NODE_PORT || 5001);
const CMS_URL = process.env.CMS_URL || "http://127.0.0.1:4000";

const uploadDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, nodeId: NODE_ID });
});

app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: "file is required" });
      return;
    }

    const fileName = `${Date.now()}-${req.file.originalname}`;
    const filePath = path.join(uploadDir, fileName);
    fs.writeFileSync(filePath, req.file.buffer);

    res.json({
      message: `Saved ${req.file.originalname} at ${filePath}`,
      nodeId: NODE_ID
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

async function registerNode() {
  await axios.post(`${CMS_URL}/nodes/register`, {
    nodeId: NODE_ID,
    ip: NODE_HOST,
    port: NODE_PORT
  });
  console.log(`Registered ${NODE_ID} to CMS ${CMS_URL}`);
}

async function disconnectNode() {
  try {
    await axios.post(`${CMS_URL}/nodes/${NODE_ID}/disconnect`);
    console.log(`Disconnected ${NODE_ID} from CMS`);
  } catch (error) {
    console.error(`Failed to disconnect ${NODE_ID}:`, error.message);
  }
}

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down ${NODE_ID}...`);
  await disconnectNode();
  process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

app.listen(NODE_PORT, async () => {
  console.log(`Node app ${NODE_ID} listening on http://${NODE_HOST}:${NODE_PORT}`);
  try {
    await registerNode();
  } catch (error) {
    console.error(`Node registration failed: ${error.message}`);
  }
});
