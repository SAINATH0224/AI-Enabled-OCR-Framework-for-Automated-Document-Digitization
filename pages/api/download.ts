import type { NextApiRequest, NextApiResponse } from "next";
import fs from "fs";
import path from "path";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  const { id, type } = req.query;
  if (!id || !type || (type !== 'excel' && type !== 'xml')) {
    return res.status(400).json({ error: 'Invalid request' });
  }
  const ext = type === 'excel' ? 'xlsx' : 'xml';
  const filePath = path.join(process.cwd(), 'uploads', `${id}.${ext}`);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'File not found' });
  }
  res.setHeader('Content-Disposition', `attachment; filename=invoice.${ext}`);
  res.setHeader('Content-Type', type === 'excel' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/xml');
  const fileStream = fs.createReadStream(filePath);
  fileStream.pipe(res);
} 