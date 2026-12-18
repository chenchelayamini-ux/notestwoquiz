# Note2Quiz AI — Turn Your Notes Into Knowledge

An AI-powered educational SaaS web application that transforms nested study folders (`PDF`, `DOCX`, `PPTX`, `TXT`) into validated interactive quizzes, grounded AI explanations, performance analytics, Smart Revision drills, and cited **Ask Your Notes** Q&A.

## Setup

1. **Configure Gemini API Key**
   Open `server/.env` and set your Google Gemini API key:
   ```env
   PORT=5000
   GEMINI_API_KEY=your_actual_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   ```
2. **Install Dependencies**
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
3. **Run in Development**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:5000`
4. **Run Automated Tests**
   ```bash
   npm test
   ```
