import express from 'express';
import crypto from 'crypto';
import { saveQuiz, getQuiz, saveAttempt, getAttempt, getHistory } from '../db.js';
import { retrieveWikipediaContext } from '../services/retrieval.js';
import { generateQuizQuestions } from '../services/ai.js';

const router = express.Router();

/**
 * POST /api/quizzes
 * Generates a new quiz on a given topic.
 * Request Body: { topic, difficulty, use_rag }
 */
router.post('/quizzes', async (req, res) => {
  const { topic, difficulty, use_rag } = req.body;

  if (!topic || topic.trim() === '') {
    return res.status(400).json({ error: 'Topic is required.' });
  }

  const quizDifficulty = difficulty || 'medium';
  if (!['easy', 'medium', 'hard'].includes(quizDifficulty)) {
    return res.status(400).json({ error: 'Difficulty must be easy, medium, or hard.' });
  }

  const useRag = use_rag !== false; // Default to true

  try {
    let context = null;
    if (useRag) {
      console.log(`Fetching Wikipedia context for topic: "${topic}"...`);
      context = await retrieveWikipediaContext(topic);
    }

    console.log(`Generating quiz questions for topic: "${topic}" (${quizDifficulty})...`);
    const questions = await generateQuizQuestions(topic, quizDifficulty, context);

    const quizId = crypto.randomUUID();

    // Save full quiz (including answers) to database
    await saveQuiz({
      id: quizId,
      topic,
      difficulty: quizDifficulty,
      ragContext: context,
      questions
    });

    // Strip answers and explanations before sending questions to the client (prevents client-side cheating)
    const clientQuestions = questions.map((q, idx) => ({
      index: idx,
      question: q.question,
      options: q.options
    }));

    return res.status(201).json({
      quizId,
      topic,
      difficulty: quizDifficulty,
      questions: clientQuestions,
      ragContextUsed: !!context
    });

  } catch (error) {
    console.error('Failed to create quiz:', error);
    return res.status(500).json({
      error: 'Failed to generate quiz. Please check your Gemini API key configuration and try again.',
      details: error.message
    });
  }
});

/**
 * POST /api/quizzes/:id/submit
 * Submits answers for a quiz, scores them, and returns feedback.
 * Request Body: { answers: ['A', 'B', 'C', 'D', 'A'] }
 */
router.post('/quizzes/:id/submit', async (req, res) => {
  const quizId = req.params.id;
  const { answers } = req.body;

  if (!answers || !Array.isArray(answers)) {
    return res.status(400).json({ error: 'Answers must be an array of choices (e.g. ["A", "B", ...]).' });
  }

  try {
    const quiz = await getQuiz(quizId);
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found.' });
    }

    if (answers.length !== quiz.questions.length) {
      return res.status(400).json({
        error: `Submission must contain exactly ${quiz.questions.length} answers. Received ${answers.length}.`
      });
    }

    // Evaluate answers
    let score = 0;
    const questionsWithFeedback = quiz.questions.map((q, idx) => {
      const userAnswer = answers[idx] ? answers[idx].toUpperCase() : '';
      const isCorrect = q.correctAnswer.toUpperCase() === userAnswer;
      if (isCorrect) {
        score++;
      }

      return {
        question: q.question,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        userAnswer,
        isCorrect
      };
    });

    const attemptId = crypto.randomUUID();

    // Persist attempt in DB
    await saveAttempt({
      id: attemptId,
      quizId,
      score,
      totalQuestions: quiz.questions.length,
      answers
    });

    return res.status(200).json({
      attemptId,
      quizId,
      score,
      totalQuestions: quiz.questions.length,
      topic: quiz.topic,
      difficulty: quiz.difficulty,
      results: questionsWithFeedback
    });

  } catch (error) {
    console.error('Failed to submit quiz attempt:', error);
    return res.status(500).json({ error: 'Server error processing quiz submission.' });
  }
});

/**
 * GET /api/history
 * Returns the history of past quiz attempts.
 */
router.get('/history', async (req, res) => {
  try {
    const history = await getHistory();
    return res.status(200).json(history);
  } catch (error) {
    console.error('Failed to retrieve history:', error);
    return res.status(500).json({ error: 'Server error retrieving quiz history.' });
  }
});

/**
 * GET /api/attempts/:id
 * Retrieves detailed feedback of a specific past attempt.
 */
router.get('/attempts/:id', async (req, res) => {
  const attemptId = req.params.id;

  try {
    const attempt = await getAttempt(attemptId);
    if (!attempt) {
      return res.status(404).json({ error: 'Past attempt not found.' });
    }

    // Map answers into questions with evaluation
    const questionsWithFeedback = attempt.quiz.questions.map((q, idx) => {
      const userAnswer = attempt.answers[idx] ? attempt.answers[idx].toUpperCase() : '';
      const isCorrect = q.correctAnswer.toUpperCase() === userAnswer;

      return {
        question: q.question,
        options: q.options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        userAnswer,
        isCorrect
      };
    });

    return res.status(200).json({
      attemptId: attempt.id,
      quizId: attempt.quizId,
      score: attempt.score,
      totalQuestions: attempt.totalQuestions,
      topic: attempt.quiz.topic,
      difficulty: attempt.quiz.difficulty,
      createdAt: attempt.createdAt,
      results: questionsWithFeedback
    });

  } catch (error) {
    console.error('Failed to retrieve specific attempt:', error);
    return res.status(500).json({ error: 'Server error retrieving attempt details.' });
  }
});

export default router;
