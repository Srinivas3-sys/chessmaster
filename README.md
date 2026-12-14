# ChessMentor

**ChessMentor** is a 100% free, open-source, login-free chess learning platform inspired by the polish and layout of modern chess platforms. It combines an in-browser **Stockfish 19 WebAssembly** engine with bundled CC0 opening/puzzle datasets and a **Stockfish-grounded AI Coach** (Google Gemini free tier, local Ollama, or built-in engine explanations).

---

## Features

- **Play vs Computer (400–2500 Elo)**: 6 distinct bot personalities (*Milo 400* through *GM Orion 2500*), live increment clocks, premoves, legal-move dots, capture rings, check highlights, right-click arrows/highlights, pawn promotion modal, Web Audio sounds, and 5 board themes (*Classic Green, Brown, Blue, Gray, Walnut Wood*).
- **AI Chess Coach**:
  - **Progressive 3-step hints** (Idea → Piece square highlight → Exact move arrow + line).
  - **Real-time post-move verdicts** and plain-English coaching on plans, threats, tactics, king safety, and pawn structure.
  - **Grounded Q&A** (`"What's the threat?"`, `"What's the plan?"`, `"Why not Nf3?"`, `"Explain simpler"`): every answer is grounded on Stockfish `MultiPV = 3` lines + `chess.js` move validation so illegal moves are never suggested.
  - **Clickable move lines** that preview directly on the board with arrows.
- **Game Review**: Lichess-style Win% loss classification across all 10 categories (`Brilliant !!`, `Great !`, `Best ★`, `Excellent`, `Good`, `Book`, `Inaccuracy ?!`, `Mistake ?`, `Miss`, `Blunder ??`), accuracy scores, clickable evaluation area graph, coach speech bubble, destination-square badges, **Show Best Move**, **Retry**, and **Next Key Moment**.
- **Tactical Puzzles**: Bundled CC0-format tactical puzzles verified with `chess.js`, featuring **Rated** mode, timed **Puzzle Rush** (3 strikes), and **By Theme** filters with streak tracking.
- **Openings Repertoire**: Searchable ECO opening library with mini-board previews, move-by-move ideas, typical plans, clickable traps, **Guided Learn** mode, and **Memory Practice (SM-2 Spaced Repetition)**.
- **Lessons & Progress Dashboard**: Beginner & Intermediate interactive lessons with progress bars, plus Rating Progression, Accuracy Trend, Puzzle Stats, Openings Mastered, and Recommended Focus Areas.
- **Analysis Board & Free Game Import**: Unlimited Stockfish `MultiPV = 3` analysis, branching variation move tree, FEN/PGN import & export, and direct game import by username from the free public **Lichess** and **Chess.com** APIs.

---

## Tech Stack (100% Free & Open Source)

- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS
- **Chess Logic & UI**: `chess.js` + `react-chessboard`
- **Engine**: Stockfish 19 Lite Single-Threaded WebAssembly (`public/stockfish/stockfish.js` + `.wasm`) running in a Web Worker
- **Datasets**: Local CC0 ECO openings (`src/data/openings.json`), tactical puzzles (`src/data/puzzles.json`), and interactive lessons (`src/data/lessons.ts`)
- **Persistence**: Local `localStorage` (no accounts, no backend database, no paywalls)

---

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open the local URL printed by Vite (typically `http://localhost:5173`).

3. **Build for production**:
   ```bash
   npm run build
   ```

---

## Setting Up the Free AI Coach (Optional)

ChessMentor works **out of the box with zero API keys** via its built-in Stockfish-backed Engine Coach. To enable natural-language LLM coaching using either **Google Gemini (free tier)** or **local Ollama**:

### Option A: Google Gemini Free Tier
1. Visit [Google AI Studio](https://aistudio.google.com/apikey) and sign in with a Google account to create a free API key.
2. Copy `.env.example` to `.env` in the project root:
   ```bash
   cp .env.example .env
   ```
3. Paste your key into `.env`:
   ```env
   VITE_GEMINI_API_KEY=your_free_gemini_api_key_here
   ```
4. Restart `npm run dev`. Ensure **Coach Provider** in **Settings** is set to **Google Gemini Free Tier**.

### Option B: Local Ollama (100% Offline)
1. Install [Ollama](https://ollama.com) and pull a model (e.g., `ollama pull llama3.2`).
2. Start Ollama with browser CORS enabled (`OLLAMA_ORIGINS="*" ollama serve`).
3. In ChessMentor **Settings**, switch **Coach Provider** to **Local Ollama** and set your model name (default: `llama3.2`).
