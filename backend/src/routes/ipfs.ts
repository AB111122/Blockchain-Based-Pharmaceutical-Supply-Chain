import { Router } from "express";
import multer from "multer";
import { getIpfsStatus, readLocalIpfsObject, uploadBufferToIpfs } from "../services/ipfs";

export const ipfsRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
});

ipfsRouter.get("/status", (_req, res) => {
  res.json(getIpfsStatus());
});

ipfsRouter.post("/upload", upload.single("file"), async (req, res, next) => {
  try {
    if (req.file) {
      const result = await uploadBufferToIpfs(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
      );
      return res.status(201).json(result);
    }

    if (req.body && req.body.json) {
      const payload =
        typeof req.body.json === "string" ? req.body.json : JSON.stringify(req.body.json, null, 2);
      const filename = String(req.body.filename || "certificate-of-analysis.json");
      const result = await uploadBufferToIpfs(
        Buffer.from(payload, "utf8"),
        filename,
        "application/json",
      );
      return res.status(201).json(result);
    }

    return res.status(400).json({ error: "Provide a multipart 'file' or JSON 'json' payload" });
  } catch (err) {
    next(err);
  }
});

ipfsRouter.get("/:cid", (req, res) => {
  const obj = readLocalIpfsObject(req.params.cid);
  if (!obj) {
    return res.status(404).json({ error: "CID not found in local DEV MODE store" });
  }
  res.setHeader("Content-Type", obj.mimeType);
  res.setHeader("Content-Disposition", `inline; filename="${obj.filename}"`);
  res.send(obj.buffer);
});
