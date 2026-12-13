"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { buildTracksFromFilenames } = require("./tracks");
const qrcode = require("./vendor/qrcode.js");

const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PORT) || 3005;
const ROOT_DIR = __dirname;
const MELODII_DIR = path.join(ROOT_DIR, "Melodii");
const INDEX_FILE = path.join(ROOT_DIR, "index.html");
const REMOTE_FILE = path.join(ROOT_DIR, "remote.html");

const VIRTUAL_ADAPTER_RE =
  /vEthernet|Hyper-V|WSL|VirtualBox|VMware|Docker|Tailscale|ZeroTier|Loopback|Bluetooth|WireGuard|OpenVPN/i;

const playerClients = new Set();
const remoteClients = new Set();

let lastPlayerState = {
  tracksCount: 0,
  selectedIndex: -1,
  selectedLabel: "Nicio melodie",
  selectedFilename: "",
  nextLabel: "",
  isPlaying: false,
  isPaused: false,
  audioBlocked: false,
};

/**
 * Send a plain text or JSON error response.
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {string} message
 */
function sendError(res, statusCode, message) {
  res.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(message);
}

/**
 * Send a JSON response.
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {unknown} data
 */
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}

/**
 * Serve an HTML file from disk.
 * @param {http.ServerResponse} res
 * @param {string} filePath
 * @param {string} errorMessage
 */
function handleHtmlFile(res, filePath, errorMessage) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      sendError(res, 500, errorMessage);
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(data);
  });
}

/**
 * Detect non-internal IPv4 LAN addresses, preferring physical Wi-Fi/Ethernet adapters.
 * @returns {Array<{ name: string, address: string, url: string }>}
 */
function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, list] of Object.entries(interfaces)) {
    if (!Array.isArray(list)) {
      continue;
    }
    for (const iface of list) {
      if (!iface || iface.family !== "IPv4" || iface.internal) {
        continue;
      }
      if (!iface.address || iface.address.startsWith("169.254.")) {
        continue;
      }
      const isVirtual = VIRTUAL_ADAPTER_RE.test(name);
      const isPrivate =
        iface.address.startsWith("192.168.") ||
        iface.address.startsWith("10.") ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(iface.address);
      const isWifiName = /wi-?fi|wlan|wireless/i.test(name);

      candidates.push({
        name,
        address: iface.address,
        url: `http://${iface.address}:${PORT}/telecomanda`,
        score:
          (isVirtual ? 100 : 0) +
          (isPrivate ? 0 : 10) +
          (isWifiName ? 0 : 2),
      });
    }
  }

  candidates.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
  return candidates.map(({ name, address, url }) => ({ name, address, url }));
}

/**
 * Broadcast an SSE event to a set of connected response streams.
 * @param {Set<http.ServerResponse>} clients
 * @param {string} eventName
 * @param {unknown} payload
 */
function broadcastSse(clients, eventName, payload) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients) {
    try {
      client.write(data);
    } catch (_err) {
      clients.delete(client);
    }
  }
}

function getPresencePayload() {
  return {
    playerConnected: playerClients.size > 0,
    remotesConnected: remoteClients.size,
  };
}

/**
 * Read and parse a bounded JSON request body.
 * @param {http.IncomingMessage} req
 * @param {number} maxBytes
 * @returns {Promise<any>}
 */
function readJsonBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    let settled = false;

    req.on("data", (chunk) => {
      if (settled) {
        return;
      }
      size += chunk.length;
      if (size > maxBytes) {
        settled = true;
        const err = new Error("Payload too large");
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (settled) {
        return;
      }
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_err) {
        const err = new Error("Invalid JSON");
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on("error", () => {
      if (settled) {
        return;
      }
      settled = true;
      const err = new Error("Request error");
      err.statusCode = 400;
      reject(err);
    });
  });
}

setInterval(() => {
  for (const client of playerClients) {
    try {
      client.write(": ping\n\n");
    } catch (_err) {
      playerClients.delete(client);
    }
  }
  for (const client of remoteClients) {
    try {
      client.write(": ping\n\n");
    } catch (_err) {
      remoteClients.delete(client);
    }
  }
}, 15000).unref();

/**
 * Generate an offline SVG QR code for the requested HTTP/HTTPS URL.
 * @param {http.ServerResponse} res
 * @param {URL} parsedUrl
 */
function handleQr(res, parsedUrl) {
  const text = parsedUrl.searchParams.get("text") || "";
  if (!text || text.length > 300 || !/^https?:\/\//i.test(text)) {
    sendError(res, 400, "Parametrul text este invalid.");
    return;
  }

  try {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const svg = qr.createSvgTag({ cellSize: 6, margin: 4, scalable: true });
    res.writeHead(200, {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(svg);
  } catch (_err) {
    sendError(res, 500, "Nu s-a putut genera codul QR.");
  }
}

/**
 * Register a Server-Sent Events client for either the laptop player or phone remote.
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {URL} parsedUrl
 */
function handleSseEvents(req, res, parsedUrl) {
  const role = parsedUrl.searchParams.get("role");
  if (role !== "player" && role !== "remote") {
    sendError(res, 400, "Rol invalid.");
    return;
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-store",
    Connection: "keep-alive",
  });
  res.write("\n");

  const targetSet = role === "player" ? playerClients : remoteClients;
  targetSet.add(res);

  const presence = getPresencePayload();
  res.write(
    `event: state\ndata: ${JSON.stringify({ ...lastPlayerState, ...presence })}\n\n`
  );
  broadcastSse(playerClients, "presence", presence);
  broadcastSse(remoteClients, "presence", presence);

  req.on("close", () => {
    targetSet.delete(res);
    const updatedPresence = getPresencePayload();
    broadcastSse(playerClients, "presence", updatedPresence);
    broadcastSse(remoteClients, "presence", updatedPresence);
  });
}

/**
 * Return the list of .mp3 files found inside the Melodii folder.
 * @param {http.ServerResponse} res
 */
function handleListMelodii(res) {
  try {
    fs.mkdirSync(MELODII_DIR, { recursive: true });
    const entries = fs.readdirSync(MELODII_DIR, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".mp3"))
      .map((entry) => entry.name);

    const tracks = buildTracksFromFilenames(
      files,
      (filename) => "/Melodii/" + encodeURIComponent(filename)
    );

    const payload = JSON.stringify({ tracks });
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(payload);
  } catch (err) {
    sendError(res, 500, "Eroare la citirea folderului Melodii.");
  }
}

/**
 * Stream an MP3 file from Melodii with Range support and strict path checks.
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {string} encodedFilename
 */
function handleStreamMp3(req, res, encodedFilename) {
  let filename;
  try {
    filename = decodeURIComponent(encodedFilename);
  } catch (_err) {
    sendError(res, 400, "Nume de fișier invalid.");
    return;
  }

  if (
    !filename ||
    filename.includes("/") ||
    filename.includes("\\") ||
    filename.includes("..") ||
    !filename.toLowerCase().endsWith(".mp3")
  ) {
    sendError(res, 403, "Acces interzis.");
    return;
  }

  const filePath = path.resolve(MELODII_DIR, filename);
  if (!filePath.startsWith(MELODII_DIR + path.sep)) {
    sendError(res, 403, "Acces interzis.");
    return;
  }

  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      sendError(res, 404, "Melodia nu a fost găsită.");
      return;
    }

    const totalSize = stats.size;
    const rangeHeader = req.headers.range;

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match) {
        res.writeHead(416, { "Content-Range": `bytes */${totalSize}` });
        res.end();
        return;
      }

      const startStr = match[1];
      const endStr = match[2];
      let start;
      let end;

      if (startStr === "" && endStr !== "") {
        const suffixLength = Number(endStr);
        start = Math.max(0, totalSize - suffixLength);
        end = totalSize - 1;
      } else {
        start = startStr === "" ? 0 : Number(startStr);
        end = endStr === "" ? totalSize - 1 : Number(endStr);
      }

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 0 ||
        end < start ||
        start >= totalSize
      ) {
        res.writeHead(416, { "Content-Range": `bytes */${totalSize}` });
        res.end();
        return;
      }

      if (end >= totalSize) {
        end = totalSize - 1;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${totalSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunkSize,
        "Content-Type": "audio/mpeg",
      });
      const stream = fs.createReadStream(filePath, { start, end });
      stream.on("error", () => {
        if (!res.headersSent) {
          sendError(res, 500, "Eroare la citirea fișierului audio.");
        } else {
          res.destroy();
        }
      });
      stream.pipe(res);
      return;
    }

    res.writeHead(200, {
      "Accept-Ranges": "bytes",
      "Content-Length": totalSize,
      "Content-Type": "audio/mpeg",
    });
    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!res.headersSent) {
        sendError(res, 500, "Eroare la citirea fișierului audio.");
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const method = req.method || "GET";
  if (method !== "GET" && method !== "HEAD" && method !== "POST") {
    sendError(res, 405, "Metodă nepermisă.");
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  } catch (_err) {
    sendError(res, 400, "URL invalid.");
    return;
  }

  const pathname = parsedUrl.pathname;

  if (method === "GET" || method === "HEAD") {
    if (pathname === "/" || pathname === "/index.html") {
      handleHtmlFile(res, INDEX_FILE, "Nu s-a putut citi fișierul index.html.");
      return;
    }

    if (pathname === "/telecomanda" || pathname === "/remote.html") {
      handleHtmlFile(res, REMOTE_FILE, "Nu s-a putut citi fișierul remote.html.");
      return;
    }

    if (pathname === "/api/melodii") {
      handleListMelodii(res);
      return;
    }

    if (pathname === "/api/remote-info") {
      sendJson(res, 200, {
        port: PORT,
        addresses: getLanAddresses(),
        ...getPresencePayload(),
      });
      return;
    }

    if (pathname === "/api/qr") {
      handleQr(res, parsedUrl);
      return;
    }

    if (pathname === "/api/remote/events") {
      handleSseEvents(req, res, parsedUrl);
      return;
    }

    if (pathname === "/api/remote/state") {
      sendJson(res, 200, {
        ...lastPlayerState,
        ...getPresencePayload(),
      });
      return;
    }

    if (pathname.startsWith("/Melodii/")) {
      const encodedFilename = pathname.slice("/Melodii/".length);
      handleStreamMp3(req, res, encodedFilename);
      return;
    }

    sendError(res, 404, "Pagina nu a fost găsită.");
    return;
  }

  if (method === "POST" && pathname === "/api/remote/state") {
    try {
      const body = await readJsonBody(req, 8192);
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        sendError(res, 400, "Date invalide.");
        return;
      }
      lastPlayerState = {
        tracksCount: Number(body.tracksCount) || 0,
        selectedIndex:
          typeof body.selectedIndex === "number" ? body.selectedIndex : -1,
        selectedLabel:
          typeof body.selectedLabel === "string"
            ? body.selectedLabel.slice(0, 200)
            : "Nicio melodie",
        selectedFilename:
          typeof body.selectedFilename === "string"
            ? body.selectedFilename.slice(0, 260)
            : "",
        nextLabel:
          typeof body.nextLabel === "string" ? body.nextLabel.slice(0, 200) : "",
        isPlaying: Boolean(body.isPlaying),
        isPaused: Boolean(body.isPaused),
        audioBlocked: Boolean(body.audioBlocked),
      };
      const payload = { ...lastPlayerState, ...getPresencePayload() };
      broadcastSse(remoteClients, "state", payload);
      sendJson(res, 200, { ok: true });
    } catch (err) {
      sendError(res, err.statusCode || 400, err.message || "Eroare la procesare.");
    }
    return;
  }

  if (method === "POST" && pathname === "/api/remote/command") {
    try {
      const body = await readJsonBody(req, 2048);
      const action = body && body.action;
      if (
        action !== "play_pause" &&
        action !== "stop" &&
        action !== "prev" &&
        action !== "next"
      ) {
        sendError(res, 400, "Comandă invalidă.");
        return;
      }
      broadcastSse(playerClients, "command", { action, ts: Date.now() });
      sendJson(res, 200, { ok: true, delivered: playerClients.size });
    } catch (err) {
      sendError(res, err.statusCode || 400, err.message || "Eroare la procesare.");
    }
    return;
  }

  sendError(res, 404, "Pagina nu a fost găsită.");
});

server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE") {
    console.error(
      `Eroare: Portul ${PORT} este deja folosit de altă aplicație. Închide aplicația respectivă sau pornește cu alt port (ex: PORT=3006 node server.js).`
    );
  } else {
    console.error("Eroare la pornirea serverului:", err ? err.message : err);
  }
  process.exit(1);
});

fs.mkdirSync(MELODII_DIR, { recursive: true });

server.listen(PORT, HOST, () => {
  console.log(`Serbare de Crăciun pornită pe laptop: http://127.0.0.1:${PORT}`);
  const lanAddresses = getLanAddresses();
  if (lanAddresses.length > 0) {
    console.log("Telecomandă telefon (aceeași rețea Wi-Fi / Hotspot):");
    for (const item of lanAddresses) {
      console.log(`  - ${item.url} (${item.name})`);
    }
  } else {
    console.log(
      "Telecomandă telefon: nu s-a detectat încă o adresă IP locală (conectează laptopul la Wi-Fi sau Hotspot)."
    );
  }
  console.log(`Folder melodii: ${MELODII_DIR}`);
  console.log("Apasă Ctrl+C pentru a opri serverul.");
});
