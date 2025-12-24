import type { NextApiRequest, NextApiResponse } from "next";
import formidable from "formidable";
import fs from "fs";
import { v4 as uuidv4 } from "uuid";
import ExcelJS from "exceljs";
import { create } from "xmlbuilder2";
import fetch from "node-fetch";
import path from "path";
import pdfPoppler from "pdf-poppler";

export const config = {
  api: { bodyParser: false },
};

async function pdfToPng(pdfPath: string): Promise<string> {
  const outputDir = path.dirname(pdfPath);
  await pdfPoppler.convert(pdfPath, {
    format: "png",
    out_dir: outputDir,
    out_prefix: "page",
    page: 1,
  });
  const files = fs.readdirSync(outputDir).filter(f => f.endsWith(".png"));
  if (files.length === 0) throw new Error("PDF to image conversion failed");
  return path.join(outputDir, files[0]);
}

function sanitizeKeys(obj: any): any {
  if (Array.isArray(obj)) {
    return obj.map(sanitizeKeys);
  } else if (obj && typeof obj === 'object') {
    const newObj: any = {};
    for (const key of Object.keys(obj)) {
      // Replace spaces and invalid XML chars with underscores
      const safeKey = key.replace(/[^a-zA-Z0-9_\-]/g, '_');
      newObj[safeKey] = sanitizeKeys(obj[key]);
    }
    return newObj;
  }
  return obj;
}

async function callQwenWithImage(imagePath: string): Promise<any> {
  const apiKey = process.env.GEMINI_API_KEY!;
  const imageBuffer = fs.readFileSync(imagePath);
  const base64Image = imageBuffer.toString("base64");
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://your-site.com",
      "X-Title": "Invoice Automation App",
    },
    body: JSON.stringify({
      model: "qwen/qwen2.5-vl-32b-instruct:free",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `You are an expert at extracting structured data from financial documents (invoices, bills, receipts, bank statements, etc.).\nExtract all possible fields and values from the image and return a detailed JSON object.\n\nFor invoices/bills/receipts, include:\n- Invoice Number, Date, Vendor, Items (array of {Description, Quantity, Unit Price, Total}), Total Amount, Tax, Grand Total, Currency, Payment Method, etc.\n\nFor bank statements, include:\n- account_holder, account_number, bank_name, statement_period, opening_balance, closing_balance, and an array of transactions (each with date, description, amount, balance, type [credit/debit], etc.)\n\nExample output for a bank statement:\n{\n  "account_holder": "John Doe",\n  "account_number": "123456789",\n  "bank_name": "Sample Bank",\n  "statement_period": "2024-01-01 to 2024-01-31",\n  "opening_balance": 1000.00,\n  "closing_balance": 1500.00,\n  "transactions": [\n    {\n      "date": "2024-01-02",\n      "description": "ATM Withdrawal",\n      "amount": -200.00,\n      "balance": 800.00,\n      "type": "debit"\n    },\n    {\n      "date": "2024-01-10",\n      "description": "Salary Credit",\n      "amount": 700.00,\n      "balance": 1500.00,\n      "type": "credit"\n    }\n  ]\n}\n\nExample output for an invoice:\n{\n  "Invoice Number": "INV-12345",\n  "Date": "2024-06-01",\n  "Vendor": "ABC Pvt Ltd",\n  "Items": [\n    {\n      "Description": "Product A",\n      "Quantity": 2,\n      "Unit Price": 100,\n      "Total": 200\n    },\n    {\n      "Description": "Product B",\n      "Quantity": 1,\n      "Unit Price": 150,\n      "Total": 150\n    }\n  ],\n  "Total Amount": 350,\n  "Tax": 18,\n  "Grand Total": 368\n}\n\nReturn only the JSON.`
            },
            { type: "image_url", image_url: { url: `data:image/png;base64,${base64Image}` } }
          ]
        }
      ]
    })
  });
  const data = await response.json() as any;
  if (!data.choices || !data.choices[0] || !data.choices[0].message || !data.choices[0].message.content) {
    console.error("Qwen API error:", data);
    throw new Error("Qwen API did not return a valid response. Check your API key, model, and input.");
  }
  const content = data.choices[0].message.content;
  try {
    return JSON.parse(content);
  } catch {
    const match = content.match(/```json\n([\s\S]+?)```/);
    if (match) return JSON.parse(match[1]);
    throw new Error("Failed to parse Qwen response: " + content);
  }
}

function generateExcel(invoices: any[], filePath: string) {
  const workbook = new ExcelJS.Workbook();
  const ws = workbook.addWorksheet("Invoices");
  ws.addRow(["Invoice Number", "Date", "Vendor", "Description", "Quantity", "Unit Price", "Total", "Total Amount", "Tax", "Grand Total"]);
  invoices.forEach(invoiceData => {
    (invoiceData.Items || invoiceData.items || []).forEach((item: any, idx: number) => {
      ws.addRow([
        idx === 0 ? (invoiceData["Invoice Number"] || invoiceData.invoice_id) : '',
        idx === 0 ? (invoiceData["Date"] || invoiceData.date) : '',
        idx === 0 ? (invoiceData["Vendor"] || invoiceData.vendor) : '',
        item.Description || item.description,
        item.Quantity || item.quantity,
        item["Unit Price"] || item.price,
        item.Total || (item.quantity && item.price ? item.quantity * item.price : undefined),
        idx === 0 ? (invoiceData["Total Amount"] || invoiceData.total) : '',
        idx === 0 ? (invoiceData["Tax"] || invoiceData.tax) : '',
        idx === 0 ? (invoiceData["Grand Total"] || invoiceData["grand_total"]) : ''
      ]);
    });
  });
  return workbook.xlsx.writeFile(filePath);
}

function generateXML(invoices: any[], filePath: string) {
  const safeData = invoices.map(sanitizeKeys);
  const doc = create({
    invoices: { invoice: safeData }
  });
  fs.writeFileSync(filePath, doc.end({ prettyPrint: true }));
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).end();

  const form = formidable({ uploadDir: "./uploads", keepExtensions: true, multiples: true });
  form.parse(req, async (err, fields, files) => {
    if (err) return res.status(500).json({ error: "File upload error" });

    const filesArray = Array.isArray(files.file) ? files.file : [files.file];
    if (!filesArray.length || !filesArray[0] || !filesArray[0].filepath) return res.status(400).json({ error: "No file uploaded" });

    try {
      const mode = (Array.isArray(fields.mode) ? fields.mode[0] : fields.mode) as string | undefined;
      const isAppend = mode === "append";
      const appendExcelFile: any = isAppend ? (Array.isArray((files as any).appendExcel) ? (files as any).appendExcel[0] : (files as any).appendExcel) : undefined;
      if (isAppend && (!appendExcelFile || !appendExcelFile.filepath)) {
        return res.status(400).json({ error: "Append mode selected but no Excel provided" });
      }
      const allInvoices: any[] = [];
      for (const file of filesArray) {
        let imagePath = file.filepath;
        if (file.mimetype === "application/pdf") {
          imagePath = await pdfToPng(file.filepath);
        }
        const invoiceData = await callQwenWithImage(imagePath);
        fs.unlinkSync(file.filepath);
        if (imagePath !== file.filepath) fs.unlinkSync(imagePath);
        allInvoices.push(invoiceData);
      }
      const id = uuidv4();
      if (isAppend) {
        const sourcePath = appendExcelFile.filepath as string;
        const sourceName = appendExcelFile.originalFilename || path.basename(sourcePath);
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.readFile(sourcePath);
        const ws = workbook.worksheets[0] || workbook.addWorksheet("Invoices");
        if (ws.rowCount === 0) {
          ws.addRow(["Invoice Number", "Date", "Vendor", "Description", "Quantity", "Unit Price", "Total", "Total Amount", "Tax", "Grand Total"]);
        }
        allInvoices.forEach(invoiceData => {
          (invoiceData.Items || invoiceData.items || []).forEach((item: any, idx: number) => {
            ws.addRow([
              idx === 0 ? (invoiceData["Invoice Number"] || invoiceData.invoice_id) : '',
              idx === 0 ? (invoiceData["Date"] || invoiceData.date) : '',
              idx === 0 ? (invoiceData["Vendor"] || invoiceData.vendor) : '',
              item.Description || item.description,
              item.Quantity || item.quantity,
              item["Unit Price"] || item.price,
              item.Total || (item.quantity && item.price ? item.quantity * item.price : undefined),
              idx === 0 ? (invoiceData["Total Amount"] || invoiceData.total) : '',
              idx === 0 ? (invoiceData["Tax"] || invoiceData.tax) : '',
              idx === 0 ? (invoiceData["Grand Total"] || invoiceData["grand_total"]) : ''
            ]);
          });
        });
        const outPath = `./uploads/${id}.xlsx`;
        await workbook.xlsx.writeFile(outPath);
        try { fs.unlinkSync(sourcePath); } catch {}
        return res.status(200).json({ id, mode: "append", filename: sourceName });
      } else {
        const excelPath = `./uploads/${id}.xlsx`;
        const xmlPath = `./uploads/${id}.xml`;
        await generateExcel(allInvoices, excelPath);
        generateXML(allInvoices, xmlPath);
        return res.status(200).json({ id, mode: "create" });
      }
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: "Qwen or processing failed", details: e.message });
    }
  });
} 