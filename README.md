# Node Management System

This project contains:

- `cms`: Central Management Server (REST + SQLite + Socket.IO dashboard)
- `node-app`: Node service that registers with CMS and accepts uploads

## Features Implemented

### CMS (`cms`)

- Register/connect node: `POST /nodes/register`
- Disconnect node: `POST /nodes/:nodeId/disconnect`
- List node status: `GET /nodes`
- Upload file to all connected nodes: `POST /upload` (multipart form-data)
- Upload status logging per node in SQLite
- Real-time events via Socket.IO
- Simple dashboard at `/`

### Node App (`node-app`)

- Auto-registers with CMS on startup
- Exposes upload endpoint: `POST /upload`
- Saves uploaded files locally in `node-app/uploads`
- Sends disconnect update on graceful shutdown (Ctrl+C)

## Project Setup

### 1) Install dependencies

Run these commands in two terminals:

```bash
cd cms
npm install
```

```bash
cd node-app
npm install
```

### 2) Start CMS

```bash
cd cms
npm start
```

CMS runs at: `http://localhost:4000`

### 3) Start at least 2 Node instances

Terminal A:

```bash
cd node-app
$env:NODE_ID="node-1"; $env:NODE_PORT="5001"; $env:NODE_HOST="127.0.0.1"; $env:CMS_URL="http://127.0.0.1:4000"; npm start
```

Terminal B:

```bash
cd node-app
$env:NODE_ID="node-2"; $env:NODE_PORT="5002"; $env:NODE_HOST="127.0.0.1"; $env:CMS_URL="http://127.0.0.1:4000"; npm start
```

You can also run these on Linux/macOS:

```bash
NODE_ID=node-1 NODE_PORT=5001 NODE_HOST=127.0.0.1 CMS_URL=http://127.0.0.1:4000 npm start
```

## Sample cURL Commands

### Register node manually

```bash
curl -X POST http://127.0.0.1:4000/nodes/register \
  -H "Content-Type: application/json" \
  -d "{\"nodeId\":\"node-manual\",\"ip\":\"127.0.0.1\",\"port\":5010}"
```

### View all nodes

```bash
curl http://127.0.0.1:4000/nodes
```

### Upload file to all connected nodes

```bash
curl -X POST http://127.0.0.1:4000/upload \
  -F "file=@./sample.txt"
```

### Disconnect a node

```bash
curl -X POST http://127.0.0.1:4000/nodes/node-1/disconnect
```

## API Summary

### CMS Endpoints

- `GET /health`
- `POST /nodes/register`
- `POST /nodes/:nodeId/disconnect`
- `GET /nodes`
- `POST /upload`

### Node Endpoints

- `GET /health`
- `POST /upload`

## Data Storage

CMS SQLite DB file:

- `cms/data/cms.db`

Tables:

- `nodes`
- `upload_logs`

## Notes

- Dashboard is a lightweight HTML/JS UI served by CMS at `/`.
- This satisfies the core assignment flow: register nodes, propagate file to connected nodes, and track per-node status.
