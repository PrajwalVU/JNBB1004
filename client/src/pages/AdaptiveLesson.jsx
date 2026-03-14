import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaVolumeUp, FaImage } from 'react-icons/fa';
import './AdaptiveLesson.css';

const WORDS_PER_MINUTE = 180;

function chunkText(text, chunksCount) {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length || chunksCount <= 1) {
    return [text];
  }
  const size = Math.ceil(words.length / chunksCount);
  const chunks = [];
  for (let i = 0; i < words.length; i += size) {
    chunks.push(words.slice(i, i + size).join(' '));
  }
  return chunks;
}

function useDisorderTheme(disorder) {
  switch (disorder.toLowerCase()) {
    case 'dyslexia':
      return 'theme-dyslexia';
    case 'adhd':
      return 'theme-adhd';
    case 'autism':
      return 'theme-autism';
    default:
      return 'theme-default';
  }
}

function AdaptiveLesson() {
  const { disorder: disorderParam } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state || {};
  const disorder = state.disorder || (disorderParam || 'Dyslexia').toString();
  const originalText = state.originalText || '';
  const ai = state.ai || { simplified: '', summary: '', flashcards: [] };

  const [chunksCount, setChunksCount] = useState(3);
  const [activeChunk, setActiveChunk] = useState(0);

  const chunks = useMemo(
    () => chunkText(ai.simplified || originalText || '', chunksCount),
    [ai.simplified, originalText, chunksCount],
  );

  const currentText = chunks[activeChunk] || '';
  const wordCount = (ai.simplified || originalText || '').split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(1, Math.round(wordCount / WORDS_PER_MINUTE));

  const themeClass = useDisorderTheme(disorder);

  useEffect(() => {
    if (!originalText) {
      // If user refreshed, send them back home.
      navigate('/', { replace: true });
    }
  }, [originalText, navigate]);

  const handleSpeak = () => {
    if (!currentText) return;
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(currentText);
    utterance.rate = 0.95;
    synth.speak(utterance);
  };

  const handleFlashcards = () => {
    const flashCardsEl = document.getElementById('flashcards');
    if (flashCardsEl) {
      flashCardsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className={`lesson-root ${themeClass}`}>
      <header className="lesson-header">
        <button
          type="button"
          className="back-button"
          onClick={() => navigate('/')}
        >
          <FaArrowLeft />
          <span>Back to Home</span>
        </button>
        <div className="lesson-title-block">
          <h1>Adaptive lesson</h1>
          <p className="lesson-subtitle">
            Tailored experience for <strong>{disorder}</strong> learners.
          </p>
        </div>
        <div className="lesson-meta">
          <span className="read-time-label">Estimated reading time</span>
          <span className="read-time-value">{readMinutes} min</span>
        </div>
      </header>

      <main className="lesson-main">
        <section className="lesson-content-card">
          <div className="lesson-controls">
            <div className="chunk-slider">
              <label htmlFor="chunkRange">
                Content chunks: <strong>{chunksCount}</strong>
              </label>
              <input
                id="chunkRange"
                type="range"
                min={1}
                max={10}
                value={chunksCount}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setChunksCount(next);
                  setActiveChunk(0);
                }}
              />
            </div>
            <div className="chunk-buttons">
              {chunks.map((_, index) => (
                <button
                  key={index}
                  type="button"
                  className={
                    index === activeChunk ? 'chunk-btn active' : 'chunk-btn'
                  }
                  onClick={() => setActiveChunk(index)}
                >
                  {index + 1}
                </button>
              ))}
            </div>
            <div className="lesson-tools">
              <button
                type="button"
                className="tool-button"
                onClick={handleSpeak}
              >
                <FaVolumeUp />
                <span>Read aloud</span>
              </button>
              
            </div>
          </div>

          <div className="lesson-text-block">
            <div className="lesson-text-inner">
              <p>{currentText}</p>
            </div>
          </div>
        </section>

        <section className="lesson-summary-card">
          <h2>AI-generated summary</h2>
          <p>{ai.summary || 'Summary will appear here.'}</p>
        </section>

        <section id="flashcards" className="lesson-flashcards-card">
          <h2>Visual flashcards</h2>
          <p className="flashcards-note">
            Imagine each card as a simple slide or image that represents one key idea.
          </p>
          <div className="flashcards-grid">
            {(ai.flashcards || []).map((card, index) => (
              <article key={index} className="flashcard">
                <div className="flashcard-badge">{index + 1}</div>
                <h3>{card.title}</h3>
                <p>{card.content}</p>
              </article>
            ))}
            {(!ai.flashcards || ai.flashcards.length === 0) && (
              <p className="flashcards-empty">
                Flashcards will appear here once AI processing is enabled with a valid key.
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default AdaptiveLesson;

