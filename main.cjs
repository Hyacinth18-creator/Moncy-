const { app, BrowserWindow, dialog } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

let server;

function sendText(response, status, message) {
  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(message);
}

function startStaticServer(root) {
  return http.createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      sendText(response, 405, "Method not allowed");
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    } catch {
      sendText(response, 400, "Invalid request path");
      return;
    }
    if (pathname === "/") pathname = "/index.html";

    const filePath = path.resolve(root, `.${pathname}`);
    if (!filePath.startsWith(`${root}${path.sep}`)) {
      sendText(response, 403, "Forbidden");
      return;
    }

    const contentTypes = {
      ".css": "text/css; charset=utf-8",
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8"
    };
    const contentType = contentTypes[path.extname(filePath)];
    if (!contentType) {
      sendText(response, 404, "Not found");
      return;
    }

    fs.stat(filePath, (statError, stats) => {
      if (statError || !stats.isFile()) {
        sendText(response, 404, "Not found");
        return;
      }

      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Length": stats.size,
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff"
      });
      if (request.method === "HEAD") {
        response.end();
        return;
      }

      const file = fs.createReadStream(filePath);
      file.on("error", () => {
        if (!response.headersSent) sendText(response, 500, "Unable to read application file");
        else response.destroy();
      });
      file.pipe(response);
    });
  });
}

function createWindow(url) {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#10191b",
    title: "Neon Coast",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, target) => {
    if (!target.startsWith(url)) event.preventDefault();
  });
  window.loadURL(url);
}

app.whenReady().then(() => {
  const root = app.getAppPath();
  server = startStaticServer(root);
  server.once("error", (error) => {
    dialog.showErrorBox("Neon Coast could not start", error.message);
    app.quit();
  });
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    createWindow(`http://127.0.0.1:${address.port}/`);
  });
}).catch((error) => {
  dialog.showErrorBox("Neon Coast could not start", error.message);
  app.quit();
});

app.on("before-quit", () => server?.close());
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
