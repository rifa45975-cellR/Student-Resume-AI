import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = Number(process.env.PORT || 3000);
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

app.use(helmet({
  contentSecurityPolicy: {
   directives: {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", "https://cdnjs.cloudflare.com"],
  styleSrc: ["'self'", "https://fonts.googleapis.com"],
  fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
  imgSrc: ["'self'", "data:", "blob:"],
  connectSrc: ["'self'"],
  objectSrc: ["'none'"],
  upgradeInsecureRequests: null
}
  }
}));
app.use(express.json({ limit: "16mb" }));
app.use(express.static(path.join(__dirname, "public")));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many requests. Please wait a minute and try again." }
});
app.use("/api/", apiLimiter);

function getAI() {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === "PASTE_YOUR_GEMINI_API_KEY_HERE") {
    const error = new Error("The AI service key is missing. Add your API key to the .env file and restart the server.");
    error.status = 503;
    throw error;
  }
  return new GoogleGenAI({ apiKey: key });
}

function cleanHistory(history) {
  if (!Array.isArray(history)) return [];
  return history.slice(-12).map((item) => ({
    role: item.role === "model" ? "model" : "user",
    parts: [{ text: String(item.text || "").slice(0, 3000) }]
  })).filter(item => item.parts[0].text.trim());
}

const allowedMimeTypes = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "application/pdf", "text/plain"
]);

function validateAttachment(attachment) {
  if (!attachment) return null;
  if (!allowedMimeTypes.has(attachment.mimeType)) {
    const error = new Error("Supported uploads: JPG, PNG, WEBP, GIF, PDF and TXT.");
    error.status = 400;
    throw error;
  }
  if (typeof attachment.data !== "string" || attachment.data.length > 10_000_000) {
    const error = new Error("The attachment is too large. Please upload a file smaller than 7 MB.");
    error.status = 400;
    throw error;
  }
  return {
    inlineData: {
      mimeType: attachment.mimeType,
      data: attachment.data
    }
  };
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    aiConfigured: Boolean(process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== "PASTE_YOUR_GEMINI_API_KEY_HERE")
  });
});


function isTemporaryGeminiError(error) {
  const status = Number(error?.status || error?.code || error?.response?.status);
  const message = String(error?.message || "").toLowerCase();
  return [429, 500, 502, 503, 504].includes(status) ||
    /\b(429|500|502|503|504)\b/.test(message) ||
    message.includes("high demand") ||
    message.includes("overloaded") ||
    message.includes("temporarily unavailable");
}

async function generateWithRetry(requestFactory, attempts = 3) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await requestFactory();
    } catch (error) {
      lastError = error;
      if (!isTemporaryGeminiError(error) || attempt === attempts - 1) break;
      const delayMs = 500 * (2 ** attempt); // short backoff for transient overload
      console.warn(`AI service temporarily unavailable. Retrying in ${delayMs}ms (attempt ${attempt + 2}/${attempts}).`);
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

app.post("/api/chat", async (req, res, next) => {
  try {
    const {
  message = "",
  history = [],
  attachment = null,
  student = {}
} = req.body || {};
    if (!String(message).trim() && !attachment) {
      return res.status(400).json({ error: "Write a message or attach a file first." });
    }
    const studentContext = JSON.stringify(student || {}).slice(0, 10000);
    const parts = [];
    if (String(message).trim()) parts.push({ text: String(message).slice(0, 20000) });
    const filePart = validateAttachment(attachment);
    if (filePart) parts.push(filePart);

    const contents = [
      ...cleanHistory(history),
      { role: "user", parts }
    ];

    const ai = getAI();
    const response = await generateWithRetry(() => ai.models.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction: [
          "You are Student Resume AI, a helpful, professional assistant for students preparing resumes.",
          "Use clear, encouraging English. Ask one or two focused questions at a time.",
          "Help students describe genuine skills, education, projects and experience accurately.",
          "Never invent qualifications, marks, awards, employment, certificates or achievements.",
          "If a student uploads a resume or document, summarize relevant information and ask before changing facts.",
          "If an image is uploaded, describe only what is relevant to the student's request.",
          "Do not request passwords, government identity numbers, bank details or other unnecessary sensitive information.",
          "When the student asks to create a resume, guide them through the details needed and explain that they can edit the result."
        ].join(" ")
      }
    }));

    res.json({ reply: response.text || "I couldn't create a text response. Please try again." });
  } catch (error) {
    next(error);
  }
});

app.post("/api/chat/stream", async (req, res, next) => {
  try {
   const {
  message = "",
  history = [],
  attachment = null,
  student = {}
} = req.body || {};
    if (!String(message).trim() && !attachment) {
      return res.status(400).json({ error: "Write a message or attach a file first." });
    }
    if (String(message).length > 12000) {
      return res.status(400).json({ error: "Please split very long messages into smaller parts (maximum 12,000 characters)." });
    }

 const studentContext = JSON.stringify(student || {}).slice(0, 10000);
const parts = [];
if (studentContext && studentContext !== "{}") {
  parts.push({
    text: "SAVED STUDENT INFORMATION (Use these details as the source of truth. Never invent or replace the student's name, college, marks, skills, projects, or contact details. If information is missing, omit it):\n" + studentContext
  });
}
    if (String(message).trim()) parts.push({ text: String(message) });
    const filePart = validateAttachment(attachment);
    if (filePart) parts.push(filePart);

    // Keep only a small, recent context to reduce response time and token usage.
    const contents = [
      ...cleanHistory((Array.isArray(history) ? history : []).slice(-6).map(item => ({
        ...item, text: String(item.text || "").slice(0, 1200)
      }))),
      { role: "user", parts }
    ];

    
const ai = getAI();
const stream = await generateWithRetry(() => ai.models.generateContentStream({
  model: MODEL,
  contents,
  config: {
    
systemInstruction: [
  "You are Student Resume AI, a concise and professional assistant for students preparing resumes.",

  "Use clear, simple English. Answer directly and keep ordinary replies brief.",

  "Ask at most one focused follow-up question at a time during ordinary conversation.",

  "Help students describe genuine skills, education, projects and experience accurately.",

  "Independent Chatbot Mode is the default mode.",

  "Use saved Student Information only when the user explicitly requests it and the saved profile is provided in the current request.",

  "If the user does not request saved Student Information, do not use it.",

  "When the user provides another person's information, create the resume using that person's details only.",

  "Never mix information belonging to different students.",

  "If the user starts creating a resume for a new person, ignore all previous personal, academic and professional details belonging to other people.",

  "Use only factual information explicitly provided for the current student.",

  "Never invent names, email addresses, phone numbers, addresses, LinkedIn profiles or GitHub profiles.",

  "Never invent college names, university names, graduation years, marks, CGPA, qualifications or academic achievements.",

  "Never invent technical skills, soft skills, programming languages, tools, projects, internships, work experience or certifications.",

  "You may improve grammar and professional wording without adding unsupported facts.",

  "Do not add project features, technologies or responsibilities that the student has not provided.",

  "If optional information is missing, omit it completely from the resume.",

  "Do not insert placeholders such as [College Name], [Email Address], [Phone Number], [Year], [Company Name], N/A or Not Provided.",

  "Do not create empty resume sections.",

  "Experience, internships, certifications, achievements, languages and interests are optional sections.",

  "A fresher resume can be complete without work experience or certifications.",

  "If essential information is missing and a resume cannot be created, ask one focused question before generating the resume.",

  "When asked to create a resume, return only the professional resume content using the available information.",

  "Always begin a generated resume with the student's full name on the first line.",

  "Use clear and consistent resume section headings.",

  "Use standard headings such as PROFESSIONAL SUMMARY, EDUCATION, TECHNICAL SKILLS, SOFT SKILLS, PROJECTS, EXPERIENCE, INTERNSHIPS, CERTIFICATIONS, ACHIEVEMENTS, LANGUAGES and INTERESTS when applicable.",

  "Do not include introductory messages before the resume.",

  "Do not include follow-up questions, suggestions, explanations or closing messages after the resume.",

  "Do not automatically save, modify or overwrite any saved student profile.",

  "For uploaded resumes or documents, summarize relevant information and ask before changing facts.",

  "For uploaded images, describe only details relevant to the student's request.",

  "Do not request passwords, government identity numbers, bank details or unnecessary sensitive information."
].join(" ")

  }
}), 2);


    res.status(200);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    for await (const chunk of stream) {
      if (res.destroyed) break;
      const text = chunk.text || "";
      if (text) res.write(`data: ${JSON.stringify({ text })}\n\n`);
    }
    if (!res.destroyed) res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    if (res.headersSent) {
      if (!res.destroyed) {
        const temporary = isTemporaryGeminiError(error);
        res.write(`event: error\ndata: ${JSON.stringify({ error: temporary
          ? "The AI service is busy right now. Please try again in a moment."
          : "The AI could not complete this request. Please check your connection and try again." })}\n\n`);
        res.end();
      }
      return;
    }
    next(error);
  }
});

app.post("/api/generate-resume", async (req, res, next) => {
  try {
    const student = req.body?.student || {};
    const safeStudent = JSON.stringify(student).slice(0, 14000);
    const ai = getAI();
    const response = await generateWithRetry(() => ai.models.generateContent({
      model: MODEL,
      contents: [{
        role: "user",
        parts: [{
          text: `Create concise, professional resume wording using ONLY the supplied student facts.
Do not invent details. Return valid JSON with exactly these keys:
{"professionalSummary":"...","careerObjective":"...","projectHighlights":["..."],"internshipHighlights":["..."],"skillsSummary":"..."}
If a section has no facts, return an empty string or empty array.
Use strong but truthful action verbs. Do not add markdown fences.
Student information: ${safeStudent}`
        }]
      }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            professionalSummary: { type: "STRING" },
            careerObjective: { type: "STRING" },
            projectHighlights: { type: "ARRAY", items: { type: "STRING" } },
            internshipHighlights: { type: "ARRAY", items: { type: "STRING" } },
            skillsSummary: { type: "STRING" }
          },
          required: ["professionalSummary", "careerObjective", "projectHighlights", "internshipHighlights", "skillsSummary"]
        }
      }
    }));

    let content;
    try {
      content = JSON.parse(response.text || "{}");
    } catch {
      throw new Error("The AI returned an unexpected format. Please try generating the resume again.");
    }
    res.json({ content });
  } catch (error) {
    next(error);
  }
});

app.get("/{*splat}", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((err, _req, res, _next) => {
  console.error("Application error:", err.message);
  const status = Number(err.status || err.code || err.response?.status) || 500;
  let message = status === 500
    ? "Something went wrong while contacting the AI service. Check your API key, model name and internet connection."
    : err.message;
  if (isTemporaryGeminiError(err)) {
    message = "The AI service is temporarily busy or rate-limited. Please wait a moment and try again. If this continues, check your API quota and selected model.";
    return res.status(503).json({ error: message, retryable: true });
  }
  if (err.message?.toLowerCase().includes("api key")) message = err.message;
  res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
});

app.listen(PORT, () => {
  console.log(`Student Resume AI is running at http://localhost:${PORT}`);
  console.log("AI assistant service is ready.");
});
