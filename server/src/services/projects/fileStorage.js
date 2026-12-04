const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { Readable } = require("node:stream");
const { HttpError } = require("../../middleware/errors");

const UPLOAD_ROOT = path.resolve(__dirname, "../../../uploads/projects");
const MAX_TOTAL_BYTES = 20 * 1024 * 1024; // 20 MB total per multipart upload
const MAX_FILE_BYTES = 10 * 1024 * 1024;  // 10 MB per file
const MAX_FILES = 5;

const ALLOWED_EXTENSIONS = new Set([".pdf", ".doc", ".docx", ".ppt", ".pptx", ".zip", ".png", ".jpg", ".jpeg", ".txt", ".md"]);
const ALLOWED_MIME_PREFIXES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.",
  "application/vnd.ms-powerpoint",
  "application/zip",
  "application/x-zip-compressed",
  "application/octet-stream",
  "image/png",
  "image/jpeg",
  "text/plain",
  "text/markdown",
];

function hasValidMagic(ext, buffer) {
  if (!buffer || buffer.length === 0) return false;
  if (ext === ".pdf") return buffer.subarray(0, 4).toString("ascii") === "%PDF";
  if ([".docx", ".pptx", ".zip"].includes(ext)) return buffer[0] === 0x50 && buffer[1] === 0x4b; // PK
  if ([".doc", ".ppt"].includes(ext)) return buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  if (ext === ".png") return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  if ([".jpg", ".jpeg"].includes(ext)) return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  return true; // .txt, .md
}

function classifyCategory(ext, fieldName) {
  if (fieldName === "presentation" || [".ppt", ".pptx"].includes(ext)) return "presentation";
  if ([".pdf", ".doc", ".docx", ".txt", ".md"].includes(ext)) return "documentation";
  return "supporting";
}

function safeDisplayName(name) {
  return String(name || "file")
    .replace(/[\r\n\0/\\]/g, "_")
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .slice(0, 160) || "submission_file";
}

async function readMultipartSubmission(req) {
  const contentType = req.headers["content-type"] || "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new HttpError(415, "Upload must use multipart/form-data");
  }

  let received = 0;
  const chunks = [];
  await new Promise((resolve, reject) => {
    req.on("data", (chunk) => {
      received += chunk.length;
      if (received > MAX_TOTAL_BYTES) {
        req.destroy();
        reject(new HttpError(413, "Submission files exceed the 20 MB total upload limit"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", resolve);
    req.on("error", () => reject(new HttpError(400, "Upload stream failed")));
  });

  const body = Buffer.concat(chunks);
  let formData;
  try {
    const request = new Request("http://localhost/upload", {
      method: "POST",
      headers: { "content-type": contentType },
      body: Readable.toWeb(Readable.from(body)),
      duplex: "half",
    });
    formData = await request.formData();
  } catch {
    throw new HttpError(400, "Malformed multipart upload payload");
  }

  const fields = {};
  const files = [];
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") {
      fields[key] = value;
      continue;
    }
    if (!value || typeof value.arrayBuffer !== "function") continue;
    if (files.length >= MAX_FILES) {
      throw new HttpError(400, `Maximum ${MAX_FILES} files allowed per submission`);
    }
    const ext = path.extname(value.name || "").toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new HttpError(400, `Unsupported file type "${ext || "unknown"}". Allowed: PDF, DOC/DOCX, PPT/PPTX, ZIP, PNG, JPG, TXT, MD.`);
    }
    const mime = (value.type || "application/octet-stream").toLowerCase();
    if (!ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix))) {
      throw new HttpError(400, `Unsupported MIME type: ${mime}`);
    }
    const buffer = Buffer.from(await value.arrayBuffer());
    if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
      throw new HttpError(400, `Each file must be between 1 byte and 10 MB`);
    }
    if (!hasValidMagic(ext, buffer)) {
      throw new HttpError(400, `File "${safeDisplayName(value.name)}" failed binary header verification`);
    }
    files.push({
      fileId: crypto.randomUUID(),
      originalName: safeDisplayName(value.name),
      storedName: `${crypto.randomUUID()}${ext}`,
      mimeType: mime,
      size: buffer.length,
      category: classifyCategory(ext, key),
      buffer,
    });
  }

  return { fields, files };
}

async function persistUploadedFiles(files) {
  if (!files.length) return [];
  await fs.promises.mkdir(UPLOAD_ROOT, { recursive: true });
  const saved = [];
  for (const file of files) {
    const target = path.resolve(UPLOAD_ROOT, file.storedName);
    if (!target.startsWith(UPLOAD_ROOT + path.sep)) {
      throw new HttpError(400, "Invalid upload path");
    }
    await fs.promises.writeFile(target, file.buffer);
    const { buffer, ...metadata } = file;
    saved.push(metadata);
  }
  return saved;
}

async function removeUploadedFiles(files) {
  for (const file of files || []) {
    if (!file?.storedName) continue;
    const target = path.resolve(UPLOAD_ROOT, file.storedName);
    if (target.startsWith(UPLOAD_ROOT + path.sep)) {
      await fs.promises.unlink(target).catch(() => {});
    }
  }
}

function resolveStoredFile(storedName) {
  const target = path.resolve(UPLOAD_ROOT, path.basename(String(storedName || "")));
  if (!target.startsWith(UPLOAD_ROOT + path.sep)) {
    throw new HttpError(400, "Invalid file path");
  }
  return target;
}

module.exports = {
  UPLOAD_ROOT,
  readMultipartSubmission,
  persistUploadedFiles,
  removeUploadedFiles,
  resolveStoredFile,
  safeDisplayName,
};
