import { useRouter } from 'next/router';

export default function Success() {
  const router = useRouter();
  const { id, mode, filename } = router.query;

  const handleDownload = (type: 'excel' | 'xml') => {
    if (!id) return;
    const fileId = Array.isArray(id) ? id[0] : id;
    window.location.href = `/api/download?id=${encodeURIComponent(fileId)}&type=${type}`;
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100">
      <div className="bg-white max-w-md w-full p-8 rounded-2xl shadow-lg text-center">
        <h1 className="text-3xl font-bold text-green-700 mb-2">Success!</h1>
        <p className="text-green-400 mb-6 font-medium">
          {mode === 'append' ? (
            <>Your data was appended to <span className="font-semibold">{Array.isArray(filename) ? filename[0] : filename}</span>.</>
          ) : (
            <>Your invoice has been processed.</>
          )}
        </p>
        <div className="flex flex-col gap-4">
          <button
            className="bg-blue-700 text-white py-3 rounded-lg font-bold hover:bg-blue-900 transition"
            onClick={() => handleDownload('excel')}
          >
            Download Excel
          </button>
          {mode !== 'append' && (
            <button
              className="bg-purple-700 text-white py-3 rounded-lg font-bold hover:bg-purple-900 transition"
              onClick={() => handleDownload('xml')}
            >
              Download XML
            </button>
          )}
        </div>
      </div>
    </main>
  );
} 