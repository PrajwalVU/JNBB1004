import { useEffect, useRef, useState } from 'react';
import { FaComments, FaPaperPlane, FaTimes } from 'react-icons/fa';
import './ChatbotWidget.css';

function ChatbotWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Hi, I am your FocusLearn study companion. Ask me anything about your topic or how to stay focused.',
    },
  ]);
  const [loading, setLoading] = useState(false);
  const viewportRef = useRef(null);

  useEffect(() => {
    if (!viewportRef.current) return;
    viewportRef.current.scrollTop = viewportRef.current.scrollHeight;
  }, [messages, open]);

  const handleSend = async () => {
    if (!input.trim()) return;
    const userMessage = { role: 'user', content: input.trim() };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);
    try {
      const res = await fetch('http://localhost:5000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages }),
      });
      const data = await res.json();
      const replyText =
        data.reply ||
        'I am having trouble connecting to the AI service right now. Please try again later.';
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: replyText,
        },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            'Something went wrong while contacting the AI. Check that the server is running and your key is set.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  return (
    <>
      <button
        type="button"
        className="chatbot-toggle"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? <FaTimes /> : <FaComments />}
      </button>

      {open && (
        <div className="chatbot-panel">
          <header className="chatbot-header">
            <div>
              <h3>FocusLearn Assistant</h3>
              <p>Here to keep you on track.</p>
            </div>
            <button
              type="button"
              className="chatbot-close"
              onClick={() => setOpen(false)}
            >
              <FaTimes />
            </button>
          </header>

          <div className="chatbot-messages" ref={viewportRef}>
            {messages.map((m, index) => (
              <div
                key={index}
                className={
                  m.role === 'user'
                    ? 'chat-message chat-message-user'
                    : 'chat-message chat-message-assistant'
                }
              >
                <p>{m.content}</p>
              </div>
            ))}
            {loading && (
              <div className="chat-message chat-message-assistant">
                <p>Thinking…</p>
              </div>
            )}
          </div>

          <footer className="chatbot-input-row">
            <textarea
              rows={2}
              placeholder="Ask a question or say how you feel…"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              type="button"
              className="chatbot-send"
              onClick={handleSend}
              disabled={loading}
            >
              <FaPaperPlane />
            </button>
          </footer>
        </div>
      )}
    </>
  );
}

export default ChatbotWidget;

