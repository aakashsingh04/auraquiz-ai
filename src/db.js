import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import dotenv from 'dotenv';

dotenv.config();

let dbConnection = null;

/**
 * Initializes and retrieves the database connection.
 * Runs migrations if they haven't been run yet.
 */
export async function getDb() {
  if (dbConnection) {
    return dbConnection;
  }

  const dbFile = process.env.DB_FILE || 'quiz_builder.db';
  dbConnection = await open({
    filename: dbFile,
    driver: sqlite3.Database
  });

  // Enable foreign key support in SQLite
  await dbConnection.get('PRAGMA foreign_keys = ON');

  // Create tables if they do not exist
  await dbConnection.exec(`
    CREATE TABLE IF NOT EXISTS quizzes (
      id TEXT PRIMARY KEY,
      topic TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      rag_context TEXT,
      questions TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY,
      quiz_id TEXT NOT NULL,
      score INTEGER NOT NULL,
      total_questions INTEGER NOT NULL,
      answers TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
    );
  `);

  return dbConnection;
}

/**
 * Saves a generated quiz to the database.
 */
export async function saveQuiz({ id, topic, difficulty, ragContext, questions }) {
  const db = await getDb();
  await db.run(
    `INSERT INTO quizzes (id, topic, difficulty, rag_context, questions)
     VALUES (?, ?, ?, ?, ?)`,
    [id, topic, difficulty, ragContext, JSON.stringify(questions)]
  );
}

/**
 * Retrieves a quiz by its unique ID.
 */
export async function getQuiz(id) {
  const db = await getDb();
  const quiz = await db.get('SELECT * FROM quizzes WHERE id = ?', [id]);
  if (!quiz) return null;

  return {
    id: quiz.id,
    topic: quiz.topic,
    difficulty: quiz.difficulty,
    ragContext: quiz.rag_context,
    questions: JSON.parse(quiz.questions),
    createdAt: quiz.created_at
  };
}

/**
 * Saves a quiz submission attempt.
 */
export async function saveAttempt({ id, quizId, score, totalQuestions, answers }) {
  const db = await getDb();
  await db.run(
    `INSERT INTO quiz_attempts (id, quiz_id, score, total_questions, answers)
     VALUES (?, ?, ?, ?, ?)`,
    [id, quizId, score, totalQuestions, JSON.stringify(answers)]
  );
}

/**
 * Retrieves the quiz attempt details along with the original quiz info.
 */
export async function getAttempt(id) {
  const db = await getDb();
  const attempt = await db.get(
    `SELECT a.*, q.topic, q.difficulty, q.questions, q.rag_context
     FROM quiz_attempts a
     JOIN quizzes q ON a.quiz_id = q.id
     WHERE a.id = ?`,
    [id]
  );
  if (!attempt) return null;

  return {
    id: attempt.id,
    quizId: attempt.quiz_id,
    score: attempt.score,
    totalQuestions: attempt.total_questions,
    answers: JSON.parse(attempt.answers),
    createdAt: attempt.created_at,
    quiz: {
      topic: attempt.topic,
      difficulty: attempt.difficulty,
      ragContext: attempt.rag_context,
      questions: JSON.parse(attempt.questions)
    }
  };
}

/**
 * Retrieves all quiz attempts sorted by the most recent.
 */
export async function getHistory() {
  const db = await getDb();
  const rows = await db.all(
    `SELECT a.id as attempt_id, a.score, a.total_questions, a.created_at,
            q.id as quiz_id, q.topic, q.difficulty
     FROM quiz_attempts a
     JOIN quizzes q ON a.quiz_id = q.id
     ORDER BY a.created_at DESC`
  );

  return rows.map(row => ({
    attemptId: row.attempt_id,
    quizId: row.quiz_id,
    topic: row.topic,
    difficulty: row.difficulty,
    score: row.score,
    totalQuestions: row.total_questions,
    createdAt: row.created_at
  }));
}
