# AuraQuiz AI - Knowledge Quiz Builder

AuraQuiz AI is a modular, Retrieval-Augmented Generation (RAG) powered quiz generator. It automatically builds 5-question multiple-choice quizzes based on any topic provided by the user.

Designed as a modern single-page web application (SPA) with a Node.js/Express backend and an SQLite persistence database, the app leverages Google Gemini to create structurally sound, factually accurate educational assessments.

---

## 🚀 Key Features

* **Topic-Based Generation**: Type any topic (e.g., "Photosynthesis", "Neural Networks", "Ancient Rome") to get a tailored 5-question quiz.
* **Retrieval-Augmented Generation (RAG)**: Automatically searches Wikipedia for the latest summaries on the topic and injects it as context to verify factual accuracy.
* **Cheating Prevention**: Correct answers and explanations are stripped from the question payloads sent to the client, preventing inspection via browser developer tools. Grading occurs securely on the server.
* **Score & Explanations Feedback**: Provides a circular progress indicator displaying the user's score, side-by-side correct answer reviews, and comprehensive AI-generated explanations of *why* choices are correct or incorrect.
* **Attempt Persistence**: Saves all attempts in a local SQLite database, allowing users to review their detailed scorecard history at any time.
* **Premium Dark Mode UI**: A responsive, dark-mode styling built with Vanilla HTML/CSS/JS, featuring glassmorphism cards, micro-animations, loading trackers, and slide-in question panels.

---

## 🏗️ System Architecture

```text
┌────────────────────────────────────────────────────────┐
│                   Frontend Client SPA                  │
│               (HTML5, Vanilla CSS3, JS)                │
└───────────┬────────────────────────────▲───────────────┘
            │ 1. POST /api/quizzes       │ 4. Client-safe questions
            │    (Topic, RAG opt)        │    (Answers/explanations stripped)
            │                            │
            │ 5. POST /api/submit        │ 6. Calculated score
            │    (Answers choice)        │    (Explanations included)
┌───────────▼────────────────────────────┴───────────────┐
│                      Express API                       │
│                     (Node.js v22)                      │
└───────────┬────────────────────────────▲───────────────┘
            │                            │
            ├─(if RAG enabled)───────────┼─► Wikipedia REST API
            │ 2. Fetch context           │   (Live Search & Extracts)
            │                            │
            ├─(Structured prompt)────────┼─► Google Gemini API
            │ 3. Generate content        │   (gemini-2.5-flash JSON Schema)
            │                            │
            ├─(Read/Write operations)────┼─► SQLite DB (quiz_builder.db)
            │                            │   (Quizzes & Attempts tables)
```

### Technical Decisions & Tradeoffs

1. **Vanilla HTML/CSS/JS vs. Frontend Frameworks (React/Vue)**:
   * *Decision*: Used pure web standards for the frontend, combined with a single-page-app (SPA) state-switching router.
   * *Tradeoff*: Avoids compilation/build overhead and package bloat while satisfying the premium design requirements. It ensures fast page load speeds and simple distribution.
2. **Gemini 2.5 Flash with JSON Schema Enforcer**:
   * *Decision*: Configured `gemini-2.5-flash` with response schema enforcement (`responseMimeType: "application/json"`) using the modern `@google/genai` SDK.
   * *Tradeoff*: Structured outputs ensure that the LLM output is parsed by the backend without formatting errors, avoiding incomplete properties or incorrect counts.
3. **Wikipedia RAG Integration**:
   * *Decision*: Implemented a two-step retrieval pipeline (search matching title -> fetch summary extract) to supply verified facts about the topic.
   * *Tradeoff*: Minimizes hallucinated information in questions, though it introduces a minor delay (~1.5s) during loading. A detailed visual loading indicator was built to maintain a good user experience.
4. **SQLite Persistence**:
   * *Decision*: Standard SQLite relational database wrapped in promises (`sqlite` + `sqlite3` packages).
   * *Tradeoff*: Zero installation setup since it compiles to a local `.db` file, while providing structured relation tracking and database indexing (e.g., JOIN queries for history reviews).

---

## 🛠️ Installation & Setup

### Prerequisites
* **Node.js**: v22.0.0 or higher
* **Google Gemini API Key**: Get a key from [Google AI Studio](https://aistudio.google.com/)

### Steps

1. **Clone the Repository** and navigate to the project directory:
   ```bash
   cd Entrata
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Create a `.env` file in the root directory (or copy `.env.example`):
   ```bash
   PORT=3000
   GEMINI_API_KEY=your_actual_gemini_key_here
   DB_FILE=quiz_builder.db
   ```

4. **Start the Server**:
   ```bash
   npm start
   ```
   For development auto-reloads:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your web browser.

---

## 🧪 Testing

The repository includes integration tests validating the database migrations, read/write helper operations, and the Wikipedia retrieval crawler.

To run the automated tests:
```bash
npm test
```
The test suite utilizes Node's native runner and finishes in under 3 seconds.
