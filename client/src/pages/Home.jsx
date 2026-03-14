import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaFileUpload, FaMicrophone, FaPlus } from 'react-icons/fa';
import Tesseract from 'tesseract.js';
import './Home.css';

const DISORDERS = ['Dyslexia', 'ADHD', 'Autism'];

function Home() {
  const [text, setText] = useState('');
  const [disorder, setDisorder] = useState('Dyslexia');
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const apiBase = 'http://localhost:5000';

  const uploadFile = async (file, type) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const endpoint =
        type === 'pdf'
          ? '/api/upload/pdf'
          : type === 'image'
          ? '/api/upload/image'
          : '/api/upload/audio';
      const res = await fetch(`${apiBase}${endpoint}`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.detail || 'Upload failed');
      }
      const newText = (data.text || '').trim();
      setText((prev) => (prev ? `${prev}\n\n${newText}` : newText));
    } catch (e) {
      setError(e.message || 'Failed to read file');
    } finally {
      setUploading(false);
    }
  };

  const extractTextFromImage = async (file) => {
    setError('');
    setUploading(true);
    try {
      const { data: { text } } = await Tesseract.recognize(file, 'eng', {
        logger: (m) => {
          if (m.status === 'recognizing text') setUploading(true);
        },
      });
      const trimmed = (text || '').trim();
      setText((prev) => (prev ? `${prev}\n\n${trimmed}` : trimmed));
      if (!trimmed) setError('No text found in image. Try a clearer or higher-contrast image.');
    } catch (err) {
      setError(err.message || 'Image OCR failed. Try another image or paste text.');
    } finally {
      setUploading(false);
    }
  };

  const handlePlusFileSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type === 'application/pdf') {
      uploadFile(file, 'pdf');
    } else if (file.type.startsWith('image/')) {
      extractTextFromImage(file);
    } else if (file.type.startsWith('audio/') || file.name.match(/\.(mp3|wav|m4a|webm|ogg|flac)$/i)) {
      uploadFile(file, 'audio');
    } else if (file.type.startsWith('text/') || file.name.endsWith('.txt')) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result;
        if (typeof result === 'string') setText((prev) => (prev ? `${prev}\n\n${result}` : result));
      };
      reader.readAsText(file);
    } else {
      setError('Unsupported file type. Use PDF, image, audio, or text.');
    }
  };

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);

  const handleMicClick = async () => {
    setError('');
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Speech recognition not supported. Use Chrome or Edge, or upload an audio file (MP3, WAV) for transcription.');
      return;
    }
    if (isListening) {
      if (recognitionRef.current) recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch (err) {
      setError('Microphone access denied or unavailable. Please allow mic in browser settings, or upload an audio file (MP3, WAV) instead.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcripts = Array.from(event.results)
        .filter((r) => r.isFinal)
        .map((r) => r[0]?.transcript)
        .filter(Boolean);
      if (transcripts.length) {
        const newText = transcripts.join(' ');
        setText((prev) => (prev ? `${prev} ${newText}` : newText).trim());
      }
    };
    recognition.onerror = (e) => {
      if (e.error === 'not-allowed') {
        setError('Microphone blocked. Allow mic in browser settings, or click "Upload audio" and choose an MP3/WAV file.');
      } else if (e.error === 'network' || e.error === 'service-not-allowed') {
        setError('Speech service unavailable (often on HTTP or restricted networks). Use the "Upload audio" button with an MP3 or WAV file instead.');
      } else if (e.error !== 'aborted' && e.error !== 'no-speech') {
        setError('Speech recognition failed. Use the "Upload audio" button to upload an MP3 or WAV file for transcription.');
      }
      setIsListening(false);
    };
    recognition.onend = () => setIsListening(false);
    try {
      recognition.start();
      recognitionRef.current = recognition;
      setIsListening(true);
    } catch (err) {
      setError('Could not start microphone. Use upload for an audio file (MP3, WAV) instead.');
    }
  };

  const handleSubmit = async () => {
    if (!text.trim()) {
      setError('Please enter or upload some content first.');
      return;
    }
    setProcessing(true);
    setError('');
    try {
      const res = await fetch(`${apiBase}/api/process-text`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text, disorder }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to process text');
      }
      navigate(`/lesson/${encodeURIComponent(disorder.toLowerCase())}`, {
        state: {
          originalText: text,
          disorder,
          ai: data,
        },
      });
    } catch (e) {
      setError(e.message || 'Unexpected error while processing text');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="home-root">
      <header className="home-header">
        <div className="home-brand">FocusLearn</div>
        <nav className="home-nav">
          <a href="#about">About</a>
          <a href="#how">How it works</a>
          <a href="#support">Support</a>
        </nav>
      </header>

      <main className="home-main">
        <section id="about" className="home-hero">
          <div className="hero-text">
            <h1>Adaptive focus for every learner.</h1>
            <p>
              FocusLearn turns any text, PDF, image, or short audio note into
              an adaptive lesson tailored for learners with Dyslexia, ADHD,
              Autism, and similar profiles.
            </p>
          </div>
        </section>

        <section id="input" className="home-input-section">
          <div className="input-card">
            <div className="input-label-row">
              <span className="input-label">Study prompt</span>
              {uploading && <span className="input-status">Reading file…</span>}
              <span className="input-hint">PDF, image (OCR), audio (MP3/WAV), or text</span>
            </div>

            <div className="prompt-row">
              <textarea
                className="prompt-textarea"
                rows={6}
                placeholder="Paste or type your study material here..."
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <div className="prompt-actions">
                <label className="icon-button" title="Upload text, PDF, image, or audio">
                  <FaPlus />
                  <input
                    type="file"
                    accept=".txt,.pdf,image/*,audio/*,.mp3,.wav,.m4a,.webm,.ogg,.flac"
                    hidden
                    onChange={handlePlusFileSelect}
                  />
                </label>

                <label className="icon-button" title="Upload PDF or document">
                  <FaFileUpload />
                  <input
                    type="file"
                    accept=".pdf,.txt,image/*,audio/*,.mp3,.wav,.m4a"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (file.type === 'application/pdf') uploadFile(file, 'pdf');
                      else if (file.type.startsWith('image/')) extractTextFromImage(file);
                      else if (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|webm|ogg|flac)$/i.test(file.name)) uploadFile(file, 'audio');
                      else if (file.type.startsWith('text/') || file.name.endsWith('.txt')) {
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') setText((prev) => (prev ? `${prev}\n\n${reader.result}` : reader.result));
                        };
                        reader.readAsText(file);
                      } else setError('Unsupported file type.');
                    }}
                  />
                </label>

                <label className="upload-audio-btn" title="Upload MP3/WAV – use when mic fails">
                  <span>Upload audio</span>
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.flac"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) uploadFile(file, 'audio');
                    }}
                  />
                </label>
                <button
                  type="button"
                  className={`icon-button mic-button ${isListening ? 'listening' : ''}`}
                  onClick={handleMicClick}
                  title={isListening ? 'Stop listening' : 'Speak (uses browser mic; if it fails, use Upload audio)'}
                >
                  <FaMicrophone />
                </button>
                {isListening && <span className="listening-label">Listening…</span>}
              </div>
            </div>

            <div className="options-row">
              <div className="disorder-options">
                <span className="options-label">Learner profile</span>
                <div className="chips">
                  {DISORDERS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={
                        d === disorder ? 'chip chip-active' : 'chip'
                      }
                      onClick={() => setDisorder(d)}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <div className="submit-wrapper">
                <button
                  type="button"
                  className="primary-button"
                  onClick={handleSubmit}
                  disabled={processing}
                >
                  {processing ? 'Adapting lesson…' : 'Generate adaptive lesson'}
                </button>
              </div>
            </div>

            {error && <div className="error-banner">{error}</div>}
          </div>
        </section>

        <section id="how" className="home-info-row">
          <div className="info-block">
            <h2>Disorder-aware layouts</h2>
            <p>
              FocusLearn adjusts typography, spacing, and pacing for each
              learner profile, helping reduce overload and improve focus.
            </p>
          </div>
          <div className="info-block">
            <h2>AI summaries & flashcards</h2>
            <p>
              Groq-powered AI transforms complex content into simplified
              explanations and visual flashcard-style chunks.
            </p>
          </div>
          <div className="info-block">
            <h2>Always-on study companion</h2>
            <p>
              A friendly chatbot stays in the corner of every page to guide
              learners, answer questions, and keep them on track.
            </p>
          </div>
        </section>
      </main>

      <footer id="support" className="home-footer">
        <div className="footer-col">
          <h3>FocusLearn</h3>
          <p>Adaptive study space for neurodiverse learners.</p>
        </div>
        <div className="footer-col">
          <h4>Explore</h4>
          <a href="#">FAQs</a>
          <a href="#">Help center</a>
          <a href="#">Accessibility</a>
        </div>
        <div className="footer-col">
          <h4>Connect</h4>
          <a href="#">X / Twitter</a>
          <a href="#">Instagram</a>
          <a href="#">LinkedIn</a>
        </div>
      </footer>
    </div>
  );
}

export default Home;

