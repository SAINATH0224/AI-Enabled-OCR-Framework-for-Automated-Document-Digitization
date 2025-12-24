import React, { useState } from "react";
import { useRouter } from 'next/router';

export default function Home() {
  const [files, setFiles] = useState<File[]>([]);
  const [mode, setMode] = useState<""|"create"|"append">("");
  const [appendExcel, setAppendExcel] = useState<File|null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<"idle"|"uploading"|"extracting"|"structuring"|"completed">("idle");
  const [error, setError] = useState("");
  const router = useRouter();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    setProgress(0);
    setStatus("idle");
    setFiles(Array.from(e.target.files || []));
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!files.length) return;
    if (!mode) return;
    if (mode === "append" && !appendExcel) return;
    setLoading(true);
    setError("");
    setProgress(0);
    setStatus("uploading");
    const formData = new FormData();
    files.forEach(file => formData.append("file", file));
    formData.append("mode", mode);
    if (mode === "append" && appendExcel) {
      formData.append("appendExcel", appendExcel);
    }
    try {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/upload");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          setProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
      xhr.onloadstart = () => setStatus("uploading");
      xhr.onload = () => {
        setProgress(100);
        setStatus("extracting");
        setLoading(false);
        if (xhr.status === 200) {
          const data = JSON.parse(xhr.responseText);
          setTimeout(() => {
            setStatus("structuring");
            setTimeout(() => {
              setStatus("completed");
              setTimeout(() => {
                const url = `/success?id=${encodeURIComponent(data.id)}${data.mode ? `&mode=${encodeURIComponent(data.mode)}` : ""}${data.filename ? `&filename=${encodeURIComponent(data.filename)}` : ""}`;
                router.push(url);
              }, 1000);
            }, 1000);
          }, 0); // No artificial delay for extracting, just wait for backend
        } else {
          setError("Failed to process file(s).");
        }
      };
      xhr.onerror = () => {
        setLoading(false);
        setError("Failed to process file(s).");
      };
      xhr.send(formData);
      setStatus("uploading");
    } catch (err) {
      setLoading(false);
      setError("Failed to process file(s).");
    }
  };

  const statusLabel =
    status === "uploading" ? `Uploading... (${progress}%)` :
    status === "extracting" ? "Extracting..." :
    status === "structuring" ? "Structuring..." :
    status === "completed" ? "Completed!" :
    "Upload and Extract";

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100">
      <div className="bg-white max-w-lg w-full p-8 rounded-2xl shadow-lg text-center">
        <h1 className="text-3xl font-bold text-red-700 mb-2">Upload Your Invoices / Images / PDFs</h1>
        <p className="text-red-400 mb-6 font-medium">Extract data quickly and easily from your files</p>
        <form onSubmit={handleUpload} className="flex flex-col gap-6 mb-4">
          <input
            type="file"
            multiple
            accept=".pdf,image/*"
            required
            aria-required="true"
            aria-label="Upload your invoices, images, or PDF files"
            onChange={handleFileChange}
            className="p-3 border-2 border-red-300 rounded-lg"
          />
          <div className="text-left">
            <label className="block text-sm font-semibold text-gray-700 mb-2">Choose action</label>
            <div className="flex items-center gap-3">
              <label className={`cursor-pointer select-none border rounded-lg px-3 py-2 text-sm font-medium transition ${mode === 'create' ? 'bg-red-600 text-white border-red-600' : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200'}`}>
                <input
                  type="radio"
                  name="mode"
                  value="create"
                  className="mr-2 align-middle"
                  checked={mode === "create"}
                  onChange={() => setMode("create")}
                />
                Create new file
              </label>
              <label className={`cursor-pointer select-none border rounded-lg px-3 py-2 text-sm font-medium transition ${mode === 'append' ? 'bg-red-600 text-white border-red-600' : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200'}`}>
                <input
                  type="radio"
                  name="mode"
                  value="append"
                  className="mr-2 align-middle"
                  checked={mode === "append"}
                  onChange={() => setMode("append")}
                />
                Append to existing
              </label>
            </div>
          </div>
          {mode === "append" && (
            <div className="text-left">
              <label className="block text-sm font-semibold text-gray-700 mb-2">Choose existing Excel to append</label>
              <input
                type="file"
                accept=".xlsx,.xlsm"
                onChange={(e) => setAppendExcel((e.target.files && e.target.files[0]) || null)}
                className="p-3 border-2 border-red-300 rounded-lg w-full"
              />
            </div>
          )}
          {files.length > 0 && (
            <div className="mb-2 text-left">
              <h2 className="font-semibold mb-1 text-gray-700">Selected Files:</h2>
              <ul className="mb-2 max-h-40 overflow-y-auto">
                {files.map((file, idx) => (
                  <li key={idx} className="flex items-center gap-2 mb-1">
                    {file.type.startsWith("image/") && (
                      <img
                        src={URL.createObjectURL(file)}
                        alt={file.name}
                        className="w-12 h-12 object-cover rounded shadow border border-gray-200"
                        style={{ minWidth: 48 }}
                        onLoad={e => URL.revokeObjectURL((e.target as HTMLImageElement).src)}
                      />
                    )}
                    <span className="truncate text-gray-800 text-sm">{file.name}</span>
                    <span className="ml-auto text-xs text-gray-400">{(file.size / 1024).toFixed(1)} KB</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(loading || status !== "idle") && (
            <div className="w-full bg-gray-200 rounded-full h-3 mb-2">
              <div
                className="bg-red-500 h-3 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              ></div>
              <div className="text-xs text-gray-700 mt-1 font-semibold text-left pl-1">{statusLabel}</div>
            </div>
          )}
          <button
            type="submit"
            disabled={files.length === 0 || loading || !mode || (mode === "append" && !appendExcel)}
            className={`${(files.length === 0 || loading || !mode || (mode === 'append' && !appendExcel)) ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : 'bg-red-700 text-white hover:bg-red-900'} py-3 rounded-lg font-bold transition`}
          >
            {status === "idle" ? "Upload and Extract" : statusLabel}
          </button>
        </form>
        <p className="text-gray-400 text-sm mb-4">
          Supported formats: PDF, JPEG, PNG, and more.<br />
          Maximum file size: 10MB per file.<br />
          You can select multiple files.<br />
          Your files are processed securely and confidentially.
        </p>
        {error && <div className="text-red-600 mb-2">{error}</div>}
      </div>
    </main>
  );
} 