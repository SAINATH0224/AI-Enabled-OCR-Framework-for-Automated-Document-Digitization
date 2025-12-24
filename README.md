# Invoice Automation App (Next.js + TypeScript + Tailwind CSS)

## Prerequisites
- Node.js (v18+ recommended)
- Google Cloud Vision API service account JSON

## Setup

1. **Clone the repo and install dependencies**
   ```sh
   npm install
   ```

2. **Google Vision API Credentials**
   - Place your service account JSON in the project root as `your-service-account.json`.
   - Set the path in `.env.local`:
     ```
     GOOGLE_APPLICATION_CREDENTIALS=your-service-account.json
     NEXT_PUBLIC_MAX_FILE_SIZE_MB=10
     ```

3. **Run the app**
   ```sh
   npm run dev
   ```
   - Visit [http://localhost:3000](http://localhost:3000)

## Features
- Upload invoice images or PDFs
- Extract text using Google Vision API
- Beautiful UI with Tailwind CSS
- All secrets and config in `.env.local` (never committed)

## Security
- `.env.local` and `your-service-account.json` are gitignored.
- Uploaded files are deleted after processing. 