/**
 * AuraQuiz AI - Frontend Client Logic
 */

document.addEventListener('DOMContentLoaded', () => {
  // --- Application State ---
  let state = {
    currentView: 'create', // create, loading, quiz, results, history
    activeQuizId: null,
    activeQuizData: null,  // { topic, difficulty, questions, ragContextUsed }
    currentQuestionIndex: 0,
    userAnswers: [],       // Array of 5 strings (A, B, C, or D)
    timerInterval: null,
    secondsElapsed: 0,
  };

  // --- DOM Elements ---
  const views = {
    create: document.getElementById('view-create'),
    loading: document.getElementById('view-loading'),
    quiz: document.getElementById('view-quiz'),
    results: document.getElementById('view-results'),
    history: document.getElementById('view-history')
  };

  const navBtns = {
    create: document.getElementById('nav-create-btn'),
    history: document.getElementById('nav-history-btn')
  };

  // Forms and inputs
  const genForm = document.getElementById('quiz-generation-form');
  const topicInput = document.getElementById('quiz-topic');
  const clearTopicBtn = document.getElementById('clear-topic-btn');
  const diffSelect = document.getElementById('quiz-difficulty');
  const ragCheckbox = document.getElementById('quiz-use-rag');

  // Loading Screen steps
  const loadingTitle = document.getElementById('loading-title');
  const loadingSteps = {
    rag: document.getElementById('step-rag'),
    ai: document.getElementById('step-ai'),
    db: document.getElementById('step-db')
  };

  // Quiz Runner elements
  const runnerTopic = document.getElementById('quiz-runner-topic');
  const runnerDifficulty = document.getElementById('quiz-runner-difficulty');
  const currentQNum = document.getElementById('current-q-num');
  const timeElapsedText = document.getElementById('quiz-time-elapsed');
  const progressBar = document.getElementById('quiz-progress-bar');
  const questionContainer = document.getElementById('quiz-question-container');
  const quizNextBtn = document.getElementById('quiz-next-btn');
  const quizCancelBtn = document.getElementById('quiz-cancel-btn');

  // Results elements
  const scoreText = document.getElementById('score-text');
  const scoreRingFill = document.getElementById('score-ring-fill');
  const resultsHeadline = document.getElementById('results-headline');
  const resultsSubtext = document.getElementById('results-subtext');
  const resultsTopic = document.getElementById('results-topic');
  const resultsDifficulty = document.getElementById('results-difficulty');
  const resultsReviewContainer = document.getElementById('results-review-container');
  const resultsRestartBtn = document.getElementById('results-restart-btn');

  // History elements
  const historyLoading = document.getElementById('history-loading');
  const historyEmpty = document.getElementById('history-empty');
  const historyListWrapper = document.getElementById('history-list-wrapper');
  const historyTbody = document.getElementById('history-tbody');
  const historyStartFirstBtn = document.getElementById('history-start-first-btn');

  // --- API Base Path ---
  const API_BASE = '/api';

  // --- View Controller Router ---
  function switchView(viewName) {
    state.currentView = viewName;

    // Toggle active classes on sections
    Object.keys(views).forEach(name => {
      if (name === viewName) {
        views[name].classList.add('active');
      } else {
        views[name].classList.remove('active');
      }
    });

    // Toggle active nav buttons
    if (viewName === 'create') {
      navBtns.create.classList.add('active');
      navBtns.history.classList.remove('active');
    } else if (viewName === 'history') {
      navBtns.create.classList.remove('active');
      navBtns.history.classList.add('active');
      loadHistory();
    } else {
      // Clear navigation highlights for internal execution states
      navBtns.create.classList.remove('active');
      navBtns.history.classList.remove('active');
    }

    // Scroll to top on transition
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- Event Listeners ---

  // Nav clicks
  navBtns.create.addEventListener('click', () => {
    if (state.currentView === 'quiz' && !confirm('Are you sure you want to quit the active quiz? Progress will be lost.')) {
      return;
    }
    stopTimer();
    switchView('create');
  });

  navBtns.history.addEventListener('click', () => {
    if (state.currentView === 'quiz' && !confirm('Are you sure you want to quit the active quiz? Progress will be lost.')) {
      return;
    }
    stopTimer();
    switchView('history');
  });

  // Topic clear input button logic
  topicInput.addEventListener('input', () => {
    if (topicInput.value.length > 0) {
      clearTopicBtn.classList.remove('hidden');
    } else {
      clearTopicBtn.classList.add('hidden');
    }
  });

  clearTopicBtn.addEventListener('click', () => {
    topicInput.value = '';
    clearTopicBtn.classList.add('hidden');
    topicInput.focus();
  });

  // Start Form generation submission
  genForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const topic = topicInput.value.trim();
    const difficulty = diffSelect.value;
    const useRag = ragCheckbox.checked;

    if (!topic) return;

    // Transition to loading view and run step indicators
    switchView('loading');
    resetLoadingSteps(useRag);

    try {
      // Step 1: Start Search
      setLoadingStep('rag', 'active');
      
      // We will perform API request. The backend fetches wikipedia search as part of it.
      const response = await fetch(`${API_BASE}/quizzes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, difficulty, use_rag: useRag })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Server error generating quiz.');
      }

      setLoadingStep('rag', 'completed');
      setLoadingStep('ai', 'active');

      const quizData = await response.json();

      setLoadingStep('ai', 'completed');
      setLoadingStep('db', 'active');

      // Small artificial delay to show state changes beautifully
      await delay(500);

      setLoadingStep('db', 'completed');
      await delay(300);

      // Start the quiz runner
      startQuiz(quizData);

    } catch (err) {
      alert(`Quiz Generation Failed: ${err.message}`);
      switchView('create');
    }
  });

  // Quit / Cancel active quiz
  quizCancelBtn.addEventListener('click', () => {
    if (confirm('Quit quiz? Current progress will be deleted.')) {
      stopTimer();
      switchView('create');
    }
  });

  // Next Question or Submit action
  quizNextBtn.addEventListener('click', () => {
    const selectedChoice = state.userAnswers[state.currentQuestionIndex];
    if (!selectedChoice) return; // Guard

    if (state.currentQuestionIndex < 4) {
      // Move to next question
      state.currentQuestionIndex++;
      renderQuestion();
    } else {
      // Submit the quiz responses
      submitQuiz();
    }
  });

  // Review screen restarts
  resultsRestartBtn.addEventListener('click', () => {
    switchView('create');
  });

  // History button to prompt first generation
  historyStartFirstBtn.addEventListener('click', () => {
    switchView('create');
  });

  // --- Loading Screen Animations Helpers ---
  function resetLoadingSteps(useRag) {
    loadingTitle.innerText = "Generating Your Quiz...";
    
    if (useRag) {
      loadingSteps.rag.classList.remove('hidden');
      loadingSteps.rag.className = 'step-item';
    } else {
      loadingSteps.rag.classList.add('hidden');
    }
    
    loadingSteps.ai.className = 'step-item';
    loadingSteps.db.className = 'step-item';
  }

  function setLoadingStep(stepKey, status) {
    const stepEl = loadingSteps[stepKey];
    if (!stepEl) return;

    if (status === 'active') {
      stepEl.className = 'step-item active';
    } else if (status === 'completed') {
      stepEl.className = 'step-item completed';
    }
  }

  // --- Quiz Runner Subroutine ---
  function startQuiz(quizData) {
    state.activeQuizId = quizData.quizId;
    state.activeQuizData = quizData;
    state.currentQuestionIndex = 0;
    state.userAnswers = Array(quizData.questions.length).fill(null);
    state.secondsElapsed = 0;

    // Metadata
    runnerTopic.innerText = quizData.topic;
    runnerDifficulty.innerText = quizData.difficulty;

    // Render first question
    renderQuestion();

    // Reset and Start timer
    stopTimer();
    timeElapsedText.innerText = "00:00";
    state.timerInterval = setInterval(() => {
      state.secondsElapsed++;
      const mins = String(Math.floor(state.secondsElapsed / 60)).padStart(2, '0');
      const secs = String(state.secondsElapsed % 60).padStart(2, '0');
      timeElapsedText.innerText = `${mins}:${secs}`;
    }, 1000);

    switchView('quiz');
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function renderQuestion() {
    const questions = state.activeQuizData.questions;
    const currentQ = questions[state.currentQuestionIndex];
    
    // Update progress elements
    currentQNum.innerText = state.currentQuestionIndex + 1;
    const fillPercent = ((state.currentQuestionIndex + 1) / questions.length) * 100;
    progressBar.style.width = `${fillPercent}%`;

    // Configure the question container HTML
    questionContainer.innerHTML = `
      <h2 class="question-text">${escapeHtml(currentQ.question)}</h2>
      <div class="options-grid">
        ${Object.entries(currentQ.options).map(([letter, text]) => {
          const isSelected = state.userAnswers[state.currentQuestionIndex] === letter;
          return `
            <button class="option-btn ${isSelected ? 'selected' : ''}" data-choice="${letter}">
              <span class="option-letter">${letter}</span>
              <span class="option-content">${escapeHtml(text)}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    // Setup action listener on choice buttons
    const choiceButtons = questionContainer.querySelectorAll('.option-btn');
    choiceButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        // Clear previous selections
        choiceButtons.forEach(b => b.classList.remove('selected'));
        
        // Select this one
        btn.classList.add('selected');
        const choice = btn.getAttribute('data-choice');
        state.userAnswers[state.currentQuestionIndex] = choice;

        // Enable Next button
        quizNextBtn.removeAttribute('disabled');
      });
    });

    // Update Action Button Text
    if (state.currentQuestionIndex === questions.length - 1) {
      quizNextBtn.querySelector('span').innerText = 'Submit Quiz';
    } else {
      quizNextBtn.querySelector('span').innerText = 'Next Question';
    }

    // Disable Next button initially if no selection exists for this question
    if (state.userAnswers[state.currentQuestionIndex] === null) {
      quizNextBtn.setAttribute('disabled', 'true');
    } else {
      quizNextBtn.removeAttribute('disabled');
    }
  }

  // --- Submission Subroutine ---
  async function submitQuiz() {
    stopTimer();
    switchView('loading');
    loadingTitle.innerText = "Scoring Your Attempt...";
    loadingSteps.rag.classList.add('hidden');
    loadingSteps.ai.className = 'step-item active';
    loadingSteps.ai.querySelector('.step-text').innerText = "Analyzing submissions against key sheets...";
    loadingSteps.db.className = 'step-item';

    try {
      const response = await fetch(`${API_BASE}/quizzes/${state.activeQuizId}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: state.userAnswers })
      });

      if (!response.ok) {
        throw new Error('Failed to process submission.');
      }

      setLoadingStep('ai', 'completed');
      setLoadingStep('db', 'active');
      loadingSteps.db.querySelector('.step-text').innerText = "Logging results database file...";

      const resultsData = await response.json();

      await delay(500);
      setLoadingStep('db', 'completed');
      await delay(200);

      // Render Results Page
      renderResults(resultsData);

    } catch (err) {
      alert(`Submission failed: ${err.message}`);
      switchView('create');
    }
  }

  // --- Results Rendering Subroutine ---
  function renderResults(resultsData) {
    const { score, totalQuestions, topic, difficulty, results } = resultsData;

    // Text metrics
    scoreText.innerText = `${score}/${totalQuestions}`;
    resultsTopic.innerText = topic;
    resultsDifficulty.innerText = difficulty;

    // Scoring text headline logic
    if (score === 5) {
      resultsHeadline.innerText = "Flawless Victory!";
      resultsSubtext.innerText = "Excellent! You got a perfect score. You've fully mastered this topic context.";
    } else if (score >= 3) {
      resultsHeadline.innerText = "Great Job!";
      resultsSubtext.innerText = "Nice work! You passed the quiz. Review the incorrect answers below to brush up on details.";
    } else {
      resultsHeadline.innerText = "Keep Learning!";
      resultsSubtext.innerText = "Don't worry, testing is part of learning. Review the details below and generate another quiz to try again!";
    }

    // Animate Ring gauge
    // Perimeter = 2 * PI * r = 2 * 3.14159 * 45 = 282.74
    const perimeter = 282.74;
    const offset = perimeter - (score / totalQuestions) * perimeter;
    scoreRingFill.style.strokeDashoffset = offset;

    // Render Question Feedback breakdown
    resultsReviewContainer.innerHTML = results.map((result, idx) => {
      const isCorrect = result.isCorrect;
      
      return `
        <div class="review-card ${isCorrect ? 'correct-attempt' : 'incorrect-attempt'}">
          <div class="review-header">
            <span class="review-num">Question ${idx + 1}</span>
            <span class="review-status-badge ${isCorrect ? 'status-correct' : 'status-incorrect'}">
              ${isCorrect ? `
                <svg class="btn-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                Correct
              ` : `
                <svg class="btn-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                Incorrect
              `}
            </span>
          </div>

          <h4 class="review-question-text">${escapeHtml(result.question)}</h4>

          <div class="review-options">
            ${Object.entries(result.options).map(([letter, text]) => {
              const isUserSelection = result.userAnswer === letter;
              const isCorrectAnswer = result.correctAnswer === letter;
              
              let stateClass = '';
              if (isCorrectAnswer) {
                stateClass = 'is-correct';
              } else if (isUserSelection && !isCorrectAnswer) {
                stateClass = 'selected-wrong';
              }

              return `
                <div class="review-opt-item ${stateClass}">
                  <span class="review-opt-letter">${letter}</span>
                  <span class="review-opt-content">${escapeHtml(text)}</span>
                </div>
              `;
            }).join('')}
          </div>

          <div class="review-explanation">
            <div class="explanation-title">
              <svg class="btn-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              AI Explanation
            </div>
            <div class="explanation-content">${escapeHtml(result.explanation)}</div>
          </div>
        </div>
      `;
    }).join('');

    switchView('results');
  }

  // --- History Tab Subroutine ---
  async function loadHistory() {
    historyLoading.classList.remove('hidden');
    historyEmpty.classList.add('hidden');
    historyListWrapper.classList.add('hidden');
    historyTbody.innerHTML = '';

    try {
      const response = await fetch(`${API_BASE}/history`);
      if (!response.ok) {
        throw new Error('Failed to load history list.');
      }

      const historyData = await response.json();
      historyLoading.classList.add('hidden');

      if (historyData.length === 0) {
        historyEmpty.classList.remove('hidden');
      } else {
        historyListWrapper.classList.remove('hidden');
        historyTbody.innerHTML = historyData.map(attempt => {
          const date = new Date(attempt.createdAt);
          const formattedDate = date.toLocaleDateString(undefined, { 
            month: 'short', 
            day: 'numeric', 
            year: 'numeric' 
          }) + ' at ' + date.toLocaleTimeString(undefined, { 
            hour: '2-digit', 
            minute: '2-digit' 
          });

          let badgeClass = 'score-mid';
          if (attempt.score === attempt.totalQuestions) {
            badgeClass = 'score-high';
          } else if (attempt.score < 3) {
            badgeClass = 'score-low';
          }

          return `
            <tr>
              <td><strong>${escapeHtml(attempt.topic)}</strong></td>
              <td><span class="meta-badge diff-badge" style="font-size:0.75rem">${attempt.difficulty}</span></td>
              <td>
                <span class="history-score-badge ${badgeClass}">
                  ${attempt.score}/${attempt.totalQuestions}
                </span>
              </td>
              <td class="date-text">${formattedDate}</td>
              <td>
                <button class="btn btn-secondary btn-small review-attempt-btn" data-attempt-id="${attempt.attemptId}">
                  Review Review
                </button>
              </td>
            </tr>
          `;
        }).join('');

        // Wire up review buttons
        const reviewButtons = historyTbody.querySelectorAll('.review-attempt-btn');
        reviewButtons.forEach(btn => {
          btn.addEventListener('click', async () => {
            const attemptId = btn.getAttribute('data-attempt-id');
            await loadAttemptDetails(attemptId);
          });
        });
      }

    } catch (err) {
      historyLoading.classList.add('hidden');
      historyEmpty.classList.remove('hidden');
      historyEmpty.querySelector('p').innerText = `Error loading history: ${err.message}`;
    }
  }

  async function loadAttemptDetails(attemptId) {
    switchView('loading');
    loadingTitle.innerText = "Loading Attempt Record...";
    loadingSteps.rag.classList.add('hidden');
    loadingSteps.ai.className = 'step-item active';
    loadingSteps.ai.querySelector('.step-text').innerText = "Retrieving database logs...";
    loadingSteps.db.className = 'step-item';

    try {
      const response = await fetch(`${API_BASE}/attempts/${attemptId}`);
      if (!response.ok) {
        throw new Error('Failed to retrieve attempt records.');
      }

      const attemptDetails = await response.json();
      
      setLoadingStep('ai', 'completed');
      setLoadingStep('db', 'active');
      await delay(200);
      setLoadingStep('db', 'completed');
      
      renderResults({
        score: attemptDetails.score,
        totalQuestions: attemptDetails.totalQuestions,
        topic: attemptDetails.topic,
        difficulty: attemptDetails.difficulty,
        results: attemptDetails.results
      });

    } catch (err) {
      alert(`Could not load record: ${err.message}`);
      switchView('history');
    }
  }

  // --- General Helpers ---
  function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function escapeHtml(str) {
    if (typeof str !== 'string') return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
});
