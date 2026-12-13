"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const HOST = "127.0.0.1";
const PORT = Number(process.env.PORT) || 3005;
const ROOT_DIR = __dirname;
const MELODII_DIR = path.join(ROOT_DIR, "Melodii");
const INDEX_FILE = path.join(ROOT_DIR, "index.html");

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
 * Serve the main HTML page.
 * @param {http.ServerResponse} res
 */
function handleIndex(res) {
  fs.readFile(INDEX_FILE, (err, data) => {
    if (err) {
      sendError(res, 500, "Nu s-a putut citi fișierul index.html.");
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
 * Return the list of .mp3 files found inside the Melodii folder.
 * @param {http.ServerResponse} res
 */
function handleListMelodii(res) {
  try {
    fs.mkdirSync(MELODII_DIR, { recursive: true });
    const entries = fs.readdirSync(MELODII_DIR, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".mp3"))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, "ro", { numeric: true, sensitivity: "base" }));

    const tracks = files.map((filename, idx) => ({
      number: idx + 1,
      label: "Melodia Nr. " + (idx + 1),
      filename,
      url: "/Melodii/" + encodeURIComponent(filename),
    }));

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

const server = http.createServer((req, res) => {
  const method = req.method || "GET";
  if (method !== "GET" && method !== "HEAD") {
    sendError(res, 405, "Metodă nepermisă.");
    return;
  }

  const rawUrl = req.url || "/";
  const pathname = rawUrl.split("?")[0];

  if (pathname === "/" || pathname === "/index.html") {
    handleIndex(res);
    return;
  }

  if (pathname === "/api/melodii") {
    handleListMelodii(res);
    return;
  }

  if (pathname.startsWith("/Melodii/")) {
    const encodedFilename = pathname.slice("/Melodii/".length);
    handleStreamMp3(req, res, encodedFilename);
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
  console.log(`Serbare de Crăciun pornită la: http://${HOST}:${PORT}`);
  console.log(`Folder melodii: ${MELODII_DIR}`);
  console.log("Apasă Ctrl+C pentru a opri serverul.");
});
