# Student Resume AI

A monochrome, responsive student resume builder with four connected views:
1. Dashboard / Overview
2. AI Chatbot Interface
3. Student Information Management
4. AI Resume Generation

The project also includes Settings, notifications, profile dropdown and a demo logout flow. It opens directly on the Dashboard without login.

## Requirements
- Node.js 22 or later
- Internet connection for AI service
- AI API key from Google AI Studio

## Setup in VS Code
1. Extract the ZIP file.
2. Open the `Student-Resume-AI` folder in VS Code.
3. Open Terminal → New Terminal.
4. Run `npm install`.
5. Copy `.env.example` and rename the copy to `.env`.
6. Open `.env` and replace the placeholder with your AI API key:
   `GEMINI_API_KEY=your_actual_key`
7. Run `npm start`.
8. Open `http://localhost:3000` in your browser.

For automatic restart while editing, use `npm run dev`.

## AI model
The default is `gemini-3.5-flash-lite`, a lightweight model intended for low-latency tasks. If it is unavailable to your API project, choose an available Flash / Flash-Lite model in your AI provider console, update `GEMINI_MODEL` in `.env`, and restart the server. The browser interface uses provider-neutral wording; the provider SDK and API key stay on the server.

The official JavaScript SDK used here is `@google/genai`. The API key is read by the backend from `.env`; it is never placed in browser JavaScript.

## Features
- Direct dashboard access (no login).
- Sidebar navigation and clickable dashboard module cards.
- Search navigation.
- Profile dropdown and notification dropdown.
- Demo logout confirmation; it clears local profile and chat data and returns to Dashboard.
- Student profile photo upload (JPG, PNG, WEBP; max 2 MB).
- Repeating education, project and experience rows.
- Browser-local student data persistence.
- Streaming AI text chat and multimodal attachment input (JPG, PNG, WEBP, GIF, PDF, TXT; max 7 MB).
- AI resume wording generation.
- Classic, Modern and Minimal resume templates.
- Editable preview.
- Print / Save as PDF.
- Settings for display name, compact mode, reduced motion and API health check.

## Important notes
- This is a local academic/demo project, not a production multi-user service.
- Student data and chat history are stored in the current browser's localStorage. Avoid entering sensitive personal information.
- The uploaded profile photo is stored locally in the browser.
- Chat attachments are sent to the configured AI API when you send the message. Do not upload private documents or information you do not have permission to share.
- The demo Logout clears local student profile and chat history. It does not create or delete a real account.
- AI responses can be inaccurate. Students should check all facts before using or submitting a resume.
- Resume editing in the preview is for visual adjustments; the original student profile remains the saved source data. Refreshing the preview restores the generated view.
- Use the PDF button and select “Save as PDF” in the browser print dialog.

## Troubleshooting
### “AI API key is missing”
Check that `.env` exists in the project root, the key is correctly pasted, and the server was restarted.

### “Model not found” or model access error
Change `GEMINI_MODEL` to a model shown as available in your Google AI Studio account. Restart `npm start`.

### Port 3000 is already in use
Set a different port in `.env`, for example `PORT=3001`, then open `http://localhost:3001`.

### npm install errors
Check `node -v`. Use Node.js 22 or later, then try `npm install` again.

## Official references
- Google Gen AI JavaScript SDK: https://googleapis.github.io/js-genai/
- Google AI Studio: https://aistudio.google.com/


## Speed improvements in this version
- Chat replies stream into the conversation as text arrives, rather than waiting for the entire answer.
- The chat sends only the latest six short history turns to reduce prompt size.
- The default model is a lightweight Flash-Lite model; actual latency depends on network conditions, provider load, quotas, and prompt or attachment size. A 2–5 second response cannot be guaranteed.
- Large attachments and image/PDF analysis can take longer than short text questions.
