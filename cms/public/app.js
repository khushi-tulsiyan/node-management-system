const summary = document.getElementById("summary");
const rows = document.getElementById("nodeRows");
const eventsEl = document.getElementById("events");
const statTotal = document.getElementById("statTotal");
const statConnected = document.getElementById("statConnected");
const statDisconnected = document.getElementById("statDisconnected");
const topology = document.getElementById("topology");
const topologyNodes = document.getElementById("topologyNodes");
const topologyLinks = document.getElementById("topologyLinks");

function eventLine(text) {
  const li = document.createElement("li");
  li.textContent = `${new Date().toLocaleTimeString()} - ${text}`;
  eventsEl.prepend(li);
  while (eventsEl.childElementCount > 12) {
    eventsEl.removeChild(eventsEl.lastElementChild);
  }
}

function renderStats(nodes) {
  const connected = nodes.filter((n) => n.status === "connected").length;
  const disconnected = nodes.length - connected;
  statTotal.textContent = String(nodes.length);
  statConnected.textContent = String(connected);
  statDisconnected.textContent = String(disconnected);
  summary.textContent = `${nodes.length} registered node(s), ${connected} connected`;
}

function renderTopology(nodes) {
  topologyNodes.innerHTML = "";
  topologyLinks.innerHTML = "";

  if (!nodes.length) {
    return;
  }

  const rect = topology.getBoundingClientRect();
  const cx = rect.width / 2;
  const cy = rect.height / 2;
  const radius = Math.min(rect.width, rect.height) * 0.36;

  nodes.forEach((node, index) => {
    const angle = (Math.PI * 2 * index) / nodes.length - Math.PI / 2;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", String(cx));
    line.setAttribute("y1", String(cy));
    line.setAttribute("x2", String(x));
    line.setAttribute("y2", String(y));
    topologyLinks.appendChild(line);

    const dot = document.createElement("div");
    dot.className = "node-dot";
    dot.dataset.status = node.status;
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dot.title = `${node.nodeId} (${node.ip}:${node.port})`;
    dot.textContent = node.nodeId;
    topologyNodes.appendChild(dot);
  });
}

function renderNodes(nodes) {
  rows.innerHTML = "";
  renderStats(nodes);
  renderTopology(nodes);
  for (const node of nodes) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${node.nodeId}</td>
      <td>${node.ip}:${node.port}</td>
      <td class="${node.status}">${node.status}</td>
      <td>${node.lastUploadFile || "-"}</td>
      <td>${node.lastUploadStatus || "-"}</td>
      <td>${node.updatedAt || "-"}</td>
    `;
    rows.appendChild(tr);
  }
}

async function loadNodes() {
  const res = await fetch("/nodes");
  const data = await res.json();
  renderNodes(data.nodes || []);
}

const socket = io();
socket.on("node_registered", (node) => {
  eventLine(`Node connected: ${node.node_id}`);
  loadNodes();
});
socket.on("node_disconnected", (node) => {
  eventLine(`Node disconnected: ${node.node_id}`);
  loadNodes();
});
socket.on("upload_result", (entry) => {
  eventLine(
    `Upload ${entry.status} on ${entry.nodeId} for ${entry.filename}: ${entry.message}`
  );
  loadNodes();
});

loadNodes().catch(() => {
  summary.textContent = "Failed to load nodes";
});

window.addEventListener("resize", () => {
  loadNodes().catch(() => {
    summary.textContent = "Failed to load nodes";
  });
});
