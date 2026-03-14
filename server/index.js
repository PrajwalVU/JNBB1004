import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import axios from 'axios';
import multer from 'multer';
import FormData from 'form-data';
import { PDFParse } from 'pdf-parse';
import fs from 'fs';
import path from 'path';

dotenv.config();
console.log('Loaded GROQ_API_KEY?', !!process.env.GROQ_API_KEY);

const app = express();
const PORT = process.env.PORT || 5000;

// Ensure uploads directory exists (multer does not create it)
const uploadsDir = path.join(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json({ limit: '10mb' }));

// Multer setup for file uploads (pdf, image, audio)
const upload = multer({
  dest: uploadsDir,
  limits: { fileSize: 25 * 1024 * 1024 },
});

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_WHISPER_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';

if (!GROQ_API_KEY) {
  console.warn('GROQ_API_KEY is not set. AI routes will return demo content.');
}

// Helper: call Groq chat API
async function callGroqChat(messages, model = 'llama-3.3-70b-versatile') {
  if (!GROQ_API_KEY) {
    return {
      simplified: 'Demo simplified version of the content.',
      summary: 'Demo AI summary of the main ideas.',
      flashcards: [
        { title: 'Key Idea 1', content: 'Short, simple explanation.' },
        { title: 'Key Idea 2', content: 'Another important point.' },
      ],
      reply: 'Demo chatbot reply. Set GROQ_API_KEY in the server .env to enable real AI.',
    };
  }

  const response = await axios.post(
    GROQ_CHAT_URL,
    {
      model,
      messages,
      temperature: 0.4,
    },
    {
      headers: {
        Authorization: `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json',
      },
    },
  );

  const content = response.data.choices?.[0]?.message?.content ?? '';
  return content;
}

// Extract JSON from AI response (handles markdown code blocks and extra text)
function parseAIJson(content) {
  if (!content || typeof content !== 'string') return null;
  let str = content.trim();
  // Strip markdown code blocks: ```json ... ``` or ``` ... ```
  const codeBlockMatch = str.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    str = codeBlockMatch[1].trim();
  }
  // If still no brace, try to find first { ... }
  const braceStart = str.indexOf('{');
  if (braceStart !== -1) {
    let depth = 0;
    let end = -1;
    for (let i = braceStart; i < str.length; i++) {
      if (str[i] === '{') depth++;
      if (str[i] === '}') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end !== -1) str = str.slice(braceStart, end + 1);
  }
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

// Convert uploaded PDF to text
app.post('/api/upload/pdf', upload.single('file'), async (req, res) => {
  let filePath = null;
  try {
    if (!req.file || !req.file.path) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    filePath = req.file.path;
    if (!fs.existsSync(filePath)) {
      return res.status(400).json({ error: 'Uploaded file not found. Try again.' });
    }
    const dataBuffer = fs.readFileSync(filePath);
    const parser = new PDFParse({ data: dataBuffer });
    const result = await parser.getText({ pageJoiner: '\n\n' });
    await parser.destroy();
    const text = typeof result === 'string' ? result : (result?.text ?? '');
    const trimmed = (text || '').trim().replace(/\r\n/g, '\n');
    if (!trimmed) {
      return res.json({
        text: 'This PDF has no extractable text (e.g. scanned pages). Take a screenshot of the page and upload it as an image to extract text with OCR, or paste the text manually.',
      });
    }
    res.json({ text: trimmed });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to extract text from PDF. Try uploading as an image or paste text manually.' });
  } finally {
    if (filePath && fs.existsSync(filePath)) fs.unlink(filePath, () => {});
  }
});

// Image upload: client uses Tesseract.js OCR in the browser. This route is a fallback if client sends image to server.
app.post('/api/upload/image', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    if (req.file.path && fs.existsSync(req.file.path)) fs.unlink(req.file.path, () => {});
    res.json({
      text: 'Use the + or document button and select an image; text will be extracted in your browser (OCR).',
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to process image' });
  }
});

app.post('/api/upload/audio', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    if (!GROQ_API_KEY) {
      fs.unlink(req.file.path, () => {});
      return res.json({
        text: 'Set GROQ_API_KEY in server .env to transcribe audio. Using placeholder.',
      });
    }
    const form = new FormData();
    form.append('file', fs.createReadStream(req.file.path), {
      filename: req.file.originalname || 'audio',
      contentType: req.file.mimetype || 'audio/mpeg',
    });
    form.append('model', 'whisper-large-v3-turbo');
    form.append('response_format', 'text');
    const response = await axios.post(GROQ_WHISPER_URL, form, {
      headers: {
        ...form.getHeaders(),
        Authorization: `Bearer ${GROQ_API_KEY}`,
      },
      maxBodyLength: 25 * 1024 * 1024,
    });
    const text = typeof response.data === 'string' ? response.data : (response.data?.text ?? '');
    fs.unlink(req.file.path, () => {});
    res.json({ text: text.trim() || 'No speech detected in audio.' });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) fs.unlink(req.file.path, () => {});
    console.error(err.response?.data || err);
    res.status(500).json({
      error: 'Failed to transcribe audio',
      detail: err.response?.data?.error?.message || err.message,
    });
  }
});

// Process learning text: simplify + summarize + flashcards
app.post('/api/process-text', async (req, res) => {
  try {
    const { text, disorder } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ error: 'Text is required' });
    }

    const systemPrompt = `
You are FocusLearn, an assistive tutor helping learners with disorders like Dyslexia, ADHD, and Autism.
Given study text and the learner's profile, you must:
- Simplify the text into short, clear sentences
- Highlight key ideas as flashcards
- Provide a short summary

Return JSON ONLY with this shape:
{
  "simplified": string,
  "summary": string,
  "flashcards": [{ "title": string, "content": string }]
}

Tailor the language and structure for the given disorder: ${disorder || 'general learner'}.
Use extremely simple language if needed.
`;

    const content = await callGroqChat([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: text },
    ]);

    const parsed = parseAIJson(content);
    const result = {
      simplified:
        parsed?.simplified && typeof parsed.simplified === 'string'
          ? parsed.simplified
          : (typeof content === 'string' ? content : '') || 'Simplified content could not be parsed.',
      summary:
        parsed?.summary && typeof parsed.summary === 'string'
          ? parsed.summary
          : 'Summary not available.',
      flashcards: Array.isArray(parsed?.flashcards)
          ? parsed.flashcards.filter(
              (c) => c && typeof c.title === 'string' && typeof c.content === 'string'
            )
          : [],
    };

    res.json(result);
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to process text with AI' });
  }
});

// Chatbot endpoint
app.post('/api/chat', async (req, res) => {
  try {
    const { messages, disorder } = req.body;
    const systemPrompt = `
You are FocusLearn's supportive study companion chatbot.
You help learners with Dyslexia, ADHD, Autism stay focused and understand material.
Be concise, encouraging, and concrete. Use bullet points and short sentences.
Current learner profile: ${disorder || 'general'}.
`;

    const chatMessages = [
      { role: 'system', content: systemPrompt },
      ...(messages || []),
    ];

    const reply = await callGroqChat(chatMessages);
    res.json({ reply: typeof reply === 'string' ? reply : JSON.stringify(reply) });
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.status(500).json({ error: 'Failed to get chatbot reply' });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'FocusLearn API' });
});

app.listen(PORT, () => {
  console.log(`FocusLearn server running on http://localhost:${PORT}`);
});

