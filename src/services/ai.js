import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn('WARNING: GEMINI_API_KEY is not defined in the environment. AI quiz generation will fail unless set in shell.');
}

// Initialize the Gemini API client
const ai = new GoogleGenAI({ apiKey });

// Define the response schema for Gemini to guarantee structured JSON outputs
const quizResponseSchema = {
  type: "OBJECT",
  properties: {
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          question: { type: "STRING" },
          options: {
            type: "OBJECT",
            properties: {
              A: { type: "STRING" },
              B: { type: "STRING" },
              C: { type: "STRING" },
              D: { type: "STRING" }
            },
            required: ["A", "B", "C", "D"]
          },
          correctAnswer: { type: "STRING", enum: ["A", "B", "C", "D"] },
          explanation: { type: "STRING" }
        },
        required: ["question", "options", "correctAnswer", "explanation"]
      }
    }
  },
  required: ["questions"]
};

/**
 * Generates a 5-question multiple-choice quiz using Gemini 2.5 Flash.
 * 
 * @param {string} topic - The topic of the quiz.
 * @param {string} difficulty - The difficulty level (easy, medium, hard).
 * @param {string|null} context - Optional RAG context fetched from Wikipedia.
 * @returns {Promise<Array>} List of generated questions.
 */
export async function generateQuizQuestions(topic, difficulty, context = null) {
  if (!process.env.GEMINI_API_KEY && !apiKey) {
    throw new Error('Gemini API key is not configured. Please set GEMINI_API_KEY in your .env file.');
  }

  const systemInstruction = `You are a professional educational content generator.
Your task is to generate a high-quality, multiple-choice quiz of exactly 5 questions based on the topic provided.
The difficulty of the quiz must be strictly tuned to: "${difficulty}".

${context ? `Use the following verified background context from Wikipedia to make the questions factually accurate and informative:\n${context}` : ''}

Guidelines:
1. Create exactly 5 distinct multiple-choice questions.
2. Each question must have exactly 4 options labeled A, B, C, and D.
3. Only one option must be correct.
4. For each question, provide a detailed and engaging explanation clarifying why the correct answer is correct and why other options are incorrect.
5. The language should be educational, clear, and age-appropriate for the specified difficulty level:
   - "easy": Basic understanding, direct concepts.
   - "medium": Conceptual application, key details.
   - "hard": In-depth analysis, edge cases, advanced applications.
6. Return the result strictly in JSON matching the specified schema.`;

  const prompt = `Generate a 5-question multiple-choice quiz about "${topic}" with difficulty level "${difficulty}".`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: quizResponseSchema,
        temperature: 0.7,
      }
    });

    if (!response.text) {
      throw new Error('Empty response received from Gemini API.');
    }

    const quizData = JSON.parse(response.text);
    if (!quizData.questions || !Array.isArray(quizData.questions) || quizData.questions.length === 0) {
      throw new Error('Invalid quiz format received from AI model.');
    }

    return quizData.questions;

  } catch (error) {
    console.error('Error generating quiz questions:', error);
    throw error;
  }
}
