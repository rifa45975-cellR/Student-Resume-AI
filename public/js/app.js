const STORAGE_KEY = "studentResumeAI.profile.v1";
const CHAT_KEY = "studentResumeAI.chat.v1";
const SETTINGS_KEY = "studentResumeAI.settings.v1";
const PROFILES_KEY = "studentResumeAI.profiles.v1";
const ACTIVE_PROFILE_KEY = "studentResumeAI.activeProfile.v1";

const state = {
  student: loadJSON(STORAGE_KEY, {}),
  profiles: loadJSON(PROFILES_KEY, []),
  activeProfileId: loadJSON(ACTIVE_PROFILE_KEY, null),
  chat: loadJSON(CHAT_KEY, []),
  photo: "",
  attachment: null,
  generated: null,
  editing: false,
  settings: loadJSON(SETTINGS_KEY, {
    name: "Student",
    compact: false,
    reduceMotion: false
  })
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { toast("Browser storage is full. Remove a large photo and try again."); return false; }
}


function migrateExistingStudent() {
  const migrationKey = "studentResumeAI.migration.v1";

  if (!Array.isArray(state.profiles)) {
    state.profiles = [];
  }

  if (
    !loadJSON(migrationKey, false) &&
    state.profiles.length === 0 &&
    state.student &&
    state.student.fullName
  ) {
    const profileId = crypto.randomUUID();

    const existingProfile = {
      id: profileId,
      details: JSON.parse(JSON.stringify(state.student)),
      createdAt: new Date().toISOString()
    };

    if (!saveJSON(PROFILES_KEY, [existingProfile])) {
      return;
    }

    state.profiles = [existingProfile];
    state.activeProfileId = profileId;

    saveJSON(ACTIVE_PROFILE_KEY, profileId);
  }

  saveJSON(migrationKey, true);

  const activeProfile = state.profiles.find(
    profile => profile.id === state.activeProfileId
  );

  if (activeProfile) {
    state.student = JSON.parse(
      JSON.stringify(activeProfile.details)
    );
  } else {
    state.activeProfileId = null;
    state.student = {};
  }

  state.photo = state.student.photo || "";

  saveJSON(ACTIVE_PROFILE_KEY, state.activeProfileId);
  saveJSON(STORAGE_KEY, state.student);
}

function toast(message) {
  const el = document.createElement("div");
  el.className = "toast"; el.textContent = message;
  $("#toastRegion").append(el);
  setTimeout(() => el.remove(), 3600);
}
function navigate(page) {
  const allowed = ["dashboard", "chatbot", "student", "resume", "settings"];
  if (!allowed.includes(page)) page = "dashboard";
  $$(".page-view").forEach(el => el.classList.toggle("active", el.id === `page-${page}`));
  $$(".nav-link[data-page]").forEach(el => el.classList.toggle("active", el.dataset.page === page));
  history.replaceState(null, "", `#${page}`);
  $("#sidebar").classList.remove("open");
  closeMenus();
  if (page === "student") populateForm();
  if (page === "resume") renderResume();
  if (page === "settings") populateSettings();
  window.scrollTo({ top: 0, behavior: state.settings.reduceMotion ? "auto" : "smooth" });
}
function closeMenus() {
  $("#profileMenu").classList.add("hidden");
  $("#notificationMenu").classList.add("hidden");
  $("#profileBtn").setAttribute("aria-expanded", "false");
}
function setProfileName(name) {
  const clean = (name || "Student").trim().slice(0, 40) || "Student";
  state.settings.name = clean;
  $("#topProfileName").textContent = clean;
  $("#menuProfileName").textContent = clean;
  $("#topAvatar").textContent = clean.charAt(0).toUpperCase();
  $("#menuAvatar").textContent = clean.charAt(0).toUpperCase();
}
function readForm() {
  const form = $("#studentForm");
  const data = Object.fromEntries(new FormData(form).entries());
  data.education = collectRows("education");
  data.projects = collectRows("projects");
  data.experience = collectRows("experience");
  data.photo = state.photo || "";
  return data;
}
function collectRows(section) {
  return $$("#" + section + "List .repeat-item").map(item => {
    const result = {};
    $$("[data-key]", item).forEach(input => result[input.dataset.key] = input.value.trim());
    return result;
  }).filter(row => Object.values(row).some(Boolean));
}

function saveStudent(showMessage = true) {
  const details = readForm();

  if (!details.fullName || !details.fullName.trim()) {
    if (showMessage) {
      toast("Please enter the student's full name.");
    }
    return false;
  }

  const profileId = state.activeProfileId || crypto.randomUUID();

  const existingIndex = state.profiles.findIndex(
    profile => profile.id === profileId
  );

  const updatedProfiles = [...state.profiles];

  const profile = {
    id: profileId,
    details: details,
    createdAt: existingIndex >= 0
      ? state.profiles[existingIndex].createdAt
      : new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  if (existingIndex >= 0) {
    updatedProfiles[existingIndex] = profile;
  } else {
    updatedProfiles.push(profile);
  }

  if (!saveJSON(PROFILES_KEY, updatedProfiles)) {
    return false;
  }

  state.profiles = updatedProfiles;
  state.activeProfileId = profileId;
  state.student = details;

  saveJSON(ACTIVE_PROFILE_KEY, profileId);
  saveJSON(STORAGE_KEY, details);

  updateProgress();
updateChecklist();
renderStudentProfiles();

$("#saveState").textContent = "● Saved locally";

  if (showMessage) {
    toast("Student profile saved successfully.");
  }

  return true;
}

function fillForm(form, data) {
  Object.entries(data || {}).forEach(([key, value]) => {
    const field = form.elements.namedItem(key);
    if (field && typeof value === "string") field.value = value;
  });
}
function addRepeatRow(section, values = {}) {
  const config = {
    education: [
      ["degree", "Degree / qualification", "BCA"],
      ["institution", "College / university", "College name"],
      ["year", "Year", "2024–2027"],
      ["grade", "CGPA / percentage", "8.5 CGPA"]
    ],
    projects: [
      ["title", "Project title", "Project name"],
      ["description", "Description", "What did you build?"],
      ["tools", "Tools / technologies", "Python, HTML, CSS"],
      ["link", "Project link (optional)", "https://"]
    ],
    experience: [
      ["role", "Role / position", "Intern / trainee"],
      ["organization", "Organization", "Company name"],
      ["duration", "Duration", "1 month"],
      ["description", "Responsibilities", "What did you do?"]
    ]
  };
  const host = $(`#${section}List`);
  const item = document.createElement("div");
  item.className = "repeat-item";
  const fields = config[section].map(([key, label, placeholder]) =>
    `<label class="field">${label}<input data-key="${key}" placeholder="${placeholder.replaceAll('"', "&quot;")}"></label>`
  ).join("");
  item.innerHTML = `<button type="button" class="remove-row" aria-label="Remove row">×</button><div class="field-grid">${fields}</div>`;
  host.append(item);
  Object.entries(values).forEach(([key, value]) => {
    const input = $(`[data-key="${key}"]`, item);
    if (input) input.value = value || "";
  });
  $(".remove-row", item).addEventListener("click", () => { item.remove(); saveStudent(false); renderResume(); });
}






function resetStudentChat() {
  state.chat = [];
  state.chatResume = null;
  state.attachment = null;

  saveJSON(CHAT_KEY, state.chat);

  renderChatHistory();

  const chatInput = $("#chatInput");

  if (chatInput) {
    chatInput.value = "";
  }

  const downloadBtn = $("#chatDownloadPdfBtn");

  if (downloadBtn) {
    downloadBtn.hidden = true;
    downloadBtn.disabled = true;
  }
}

function deleteStudentProfile() {
  const profile = state.profiles.find(
    item => item.id === state.activeProfileId
  );

  if (!profile) {
    toast("Please select a student to delete.");
    return;
  }

  const confirmed = confirm(
    "Delete " + profile.details.fullName +
    "'s profile? This action cannot be undone."
  );

  if (!confirmed) return;

  const remainingProfiles = state.profiles.filter(
    item => item.id !== profile.id
  );

  if (!saveJSON(PROFILES_KEY, remainingProfiles)) {
    return;
  }

  state.profiles = remainingProfiles;
  state.activeProfileId = null;
  state.student = {};
  state.photo = "";
  state.generated = null;
  state.editing = false;

  saveJSON(ACTIVE_PROFILE_KEY, null);
  saveJSON(STORAGE_KEY, {});

  populateForm();
  renderStudentProfiles();
  updateProgress();
  renderResume();

  $("#saveState").textContent = "● No student selected";

  toast("Student profile deleted successfully.");
}

function editStudentProfile() {
  const profile = state.profiles.find(
    item => item.id === state.activeProfileId
  );

  if (!profile) {
    toast("Please select a student to edit.");
    return;
  }

  $("#saveState").textContent = "● Editing profile";

  const nameInput = $("#studentForm [name='fullName']");

  if (nameInput) {
    nameInput.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });

    nameInput.focus();
  }

  toast("Editing " + profile.details.fullName +
    ". Save student details after making changes.");
}

function selectStudentProfile(profileId) {
  const profile = state.profiles.find(
    item => item.id === profileId
  );

  if (!profile) {
    renderStudentProfiles();
    return;
  }

  if (profileId === state.activeProfileId) return;

  if (!confirm("Switch student? Any unsaved changes will be discarded.")) {
    renderStudentProfiles();
    return;
  }

  const details = JSON.parse(JSON.stringify(profile.details));

  if (!saveJSON(STORAGE_KEY, details)) {
    renderStudentProfiles();
    return;
  }

  saveJSON(ACTIVE_PROFILE_KEY, profileId);

  state.activeProfileId = profileId;
  state.student = details;
  state.photo = details.photo || "";
  state.generated = null;
  state.editing = false;

  populateForm();
  renderStudentProfiles();
  updateProgress();
  renderResume();

  $("#saveState").textContent = "● Saved locally";

  toast("Selected student: " + details.fullName);
}

function addNewStudent() {
  if (!confirm("Start a new student profile? Make sure you have saved any changes to the current student.")) {
    return;
  }

  state.activeProfileId = null;
  state.student = {};
  state.photo = "";
  state.generated = null;
  state.editing = false;

  saveJSON(ACTIVE_PROFILE_KEY, null);
  saveJSON(STORAGE_KEY, {});

  populateForm();
  renderStudentProfiles();
  updateProgress();
  renderResume();

  $("#saveState").textContent = "● Not saved";

  const nameInput = $("#studentForm [name='fullName']");

  if (nameInput) {
    nameInput.focus();
  }

  toast("New student profile ready. Enter student details.");
}

function renderStudentProfiles() {
  const select = $("#studentProfileSelect");
  const info = $("#activeStudentInfo");

  if (!select || !info) return;

  select.innerHTML = "";

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Select a student";
  select.appendChild(placeholder);

  state.profiles.forEach(profile => {
    const option = document.createElement("option");

    option.value = profile.id;
    option.textContent =
      profile.details.fullName || "Unnamed Student";

    select.appendChild(option);
  });

  select.value = state.activeProfileId || "";

  const activeProfile = state.profiles.find(
    profile => profile.id === state.activeProfileId
  );

  info.textContent = activeProfile
    ? "Selected Student: " + activeProfile.details.fullName
    : "No saved student selected.";

  $("#editStudentBtn").disabled = !activeProfile;
  $("#deleteStudentBtn").disabled = !activeProfile;
}

function populateForm() {
  const form = $("#studentForm");
  form.reset();
  fillForm(form, state.student);
  state.photo = state.student.photo || "";
  renderPhoto();
  ["education", "projects", "experience"].forEach(section => {
    $(`#${section}List`).innerHTML = "";
    const rows = state.student[section] || [];
    (rows.length ? rows : [{}]).forEach(row => addRepeatRow(section, row));
  });
  updateChecklist();
}
function renderPhoto() {
  const host = $("#photoPreview");
  host.innerHTML = "";
  if (state.photo) {
    const img = document.createElement("img"); img.src = state.photo; img.alt = "Profile photo preview"; host.append(img);
  } else {
    const span = document.createElement("span"); span.textContent = "♙"; host.append(span);
  }
}
function updateChecklist() {
  const s = state.student;
  const checks = [
    ["fullName", "Full name", !!s.fullName],
    ["email", "Email address", !!s.email],
    ["education", "Education", !!(s.education || []).length],
    ["technicalSkills", "Skills", !!(s.technicalSkills || s.softSkills)],
    ["projects", "Projects", !!(s.projects || []).length],
    ["experience", "Experience", !!(s.experience || []).length]
  ];
  $("#profileChecklist").innerHTML = checks.map(([, label, done]) =>
    `<div class="check-item ${done ? "done" : ""}"><span>${done ? "✓" : "○"}</span>${label}</div>`
  ).join("");
}

 
function updateProgress() {
  const s = state.student;

  const fields = [
    s.fullName,
    s.email,
    (s.education || []).length,
    s.technicalSkills || s.softSkills,
    (s.projects || []).length,
    (s.experience || []).length
  ];

  const count = fields.filter(v =>
    Array.isArray(v) ? v.length : Boolean(v)
  ).length;

  const percent = Math.round(
    count / fields.length * 100
  );

  const progressPercent = $("#progressPercent");
  const progressBar = $("#progressBar");
  const progressText = $("#progressText");

  if (progressPercent) {
    progressPercent.textContent = `${percent}%`;
  }

  if (progressBar) {
    progressBar.style.width = `${percent}%`;
  }

  if (progressText) {
    progressText.textContent = percent === 100
      ? "Great work. Your profile has all key sections."
      : "Complete more sections to strengthen your resume.";
  }
}

function appendChat(role, text, attachmentName = "") {
  const messages = $("#chatMessages");
  const row = document.createElement("div"); row.className = `message ${role}`;
  const avatar = document.createElement("div"); avatar.className = "message-avatar"; avatar.textContent = role === "user" ? (state.settings.name[0] || "S").toUpperCase() : "AI";;
  const bubble = document.createElement("div"); bubble.className = "bubble";
  const body = document.createTextNode(text + (attachmentName ? `\n📎 ${attachmentName}` : ""));
  const time = document.createElement("time"); time.textContent = role === "user" ? "You" : "AI assistant";
  bubble.append(body, time); row.append(avatar, bubble); messages.append(row);
  messages.scrollTop = messages.scrollHeight;
  return { row, bubble, body };
}
function renderChatHistory() {
  $("#chatMessages").innerHTML = "";
  if (!state.chat.length) {
    appendChat("assistant", "Hello! Welcome. I'm your AI Resume Assistant. I can help you prepare a professional resume. What would you like to work on first?");
  } else state.chat.forEach(item => appendChat(item.role === "user" ? "user" : "assistant", item.text, item.attachmentName));
}

function isCompleteResume(text) {
  if (!text || typeof text !== "string") {
    return false;
  }

  const content = text
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .toLowerCase()
    .trim();

  const hasEducation =
    /\b(education|academic qualifications|academic background)\b/.test(content);

  const hasSkills =
    /\b(skills|technical skills|core competencies)\b/.test(content);

  const hasAdditionalSection =
    /\b(projects?|experience|internships?|summary|objective|profile|certifications?|achievements|contact|email|phone)\b/.test(content);

 
return content.length >= 80 &&
       hasEducation &&
       hasSkills &&
       hasAdditionalSection;

}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
async function sendChat(event) {
  event?.preventDefault();
  const input = $("#chatInput");
  const message = input.value.trim();
  if (!message && !state.attachment) return;
  if (message.length > 12000) {
    toast("Please split very long requests into smaller messages (maximum 12,000 characters).");
    return;
  }
  const attachment = state.attachment;
  const attachmentName = attachment?.name || "";
  appendChat("user", message || "Please review this attachment.", attachmentName);
  state.chat.push({ role: "user", text: message || "Please review this attachment.", attachmentName });
  // Store only a compact recent conversation so future requests stay responsive.
  state.chat = state.chat.slice(-12);
  saveJSON(CHAT_KEY, state.chat);
  input.value = ""; $("#attachmentPreview").classList.add("hidden");
  state.attachment = null; $("#chatFile").value = "";
  const send = $("#sendBtn"); send.disabled = true; send.textContent = "…";
  const live = appendChat("assistant", "");
  live.bubble.classList.add("streaming");
  live.body.textContent = "Preparing your answer…";
  try {
    let encoded = null;
    if (attachment) encoded = { name: attachment.name, mimeType: attachment.type, data: await fileToBase64(attachment) };
    const history = state.chat.slice(0, -1).slice(-6).map(item => ({
      role: item.role === "assistant" ? "model" : "user", text: String(item.text || "").slice(0, 1200)
    }));
    
const ignoreSavedProfile =
  /\b(do not|don't|dont|never|without|ignore|avoid|not)\b.*\b(student information|student profile|saved profile|saved details)\b/i.test(message);

const useSavedProfile =
  !ignoreSavedProfile &&
  /\b(use|using|based on|from)\b.*\b(student information|student profile|saved profile|saved details)\b/i.test(message);

const response = await fetch("/api/chat/stream", {
  method: "POST",
  headers: {
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    message,
    history,
    attachment: encoded,
    student: useSavedProfile ? state.student : {}
  })
});

    if (!response.ok) {
      const result = await response.json().catch(() => ({}));
      throw new Error(result.error || "The AI request failed.");
    }
    if (!response.body) throw new Error("Streaming is not supported by this browser. Please refresh and try again.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let fullReply = "";
    let firstChunk = true;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() || "";
      for (const frame of frames) {
        if (frame.startsWith("event: error")) {
          const dataLine = frame.split("\n").find(line => line.startsWith("data: "));
          const detail = dataLine ? JSON.parse(dataLine.slice(6)) : {};
          throw new Error(detail.error || "The AI request failed.");
        }
        const dataLine = frame.split("\n").find(line => line.startsWith("data: "));
        if (!dataLine) continue;
        const raw = dataLine.slice(6);
        if (raw === "[DONE]") continue;
        const packet = JSON.parse(raw);
        if (packet.text) {
          if (firstChunk) { live.body.textContent = ""; firstChunk = false; }
          fullReply += packet.text;
          live.body.textContent = fullReply;
          $("#chatMessages").scrollTop = $("#chatMessages").scrollHeight;
        }
      }
    }
    live.bubble.classList.remove("streaming");
    if (!fullReply.trim()) throw new Error("The assistant returned an empty response. Please try again.");
   
if (isCompleteResume(fullReply)) {
  state.chatResume = fullReply;

  const downloadBtn = $("#chatDownloadPdfBtn");

  downloadBtn.hidden = false;
  downloadBtn.disabled = false;
  downloadBtn.textContent = "Download Resume PDF ↓";

} else {
  state.chatResume = null;

  const downloadBtn = $("#chatDownloadPdfBtn");

  downloadBtn.hidden = true;
  downloadBtn.disabled = true;
}

    state.chat.push({ role: "assistant", text: fullReply });
    state.chat = state.chat.slice(-12);
    saveJSON(CHAT_KEY, state.chat);
  } catch (error) {
    live.row.remove();
    appendChat("assistant", `I couldn't complete that request. ${error.message}`);
  } finally {
    send.disabled = false; send.textContent = "↑";
    input.focus();
  }
}
function renderResume(aiContent = state.generated) {
  const s = state.student || {};
  $("#rName").textContent = s.fullName || "Your Name";
  $("#rHeadline").textContent = s.objective || "Student · Aspiring Professional";
  $("#rContact").textContent = [s.email, s.phone, s.location, s.linkedin, s.portfolio].filter(Boolean).join("  |  ") || "Email · Phone · Location";
  $("#rSummary").textContent = aiContent?.professionalSummary || s.objective || "Your professional summary will appear here. Add your student details and generate your resume with AI.";
  $("#rSkills").textContent = [s.technicalSkills, s.softSkills].filter(Boolean).join(" · ") || "Your skills will appear here.";
  $("#rEducation").innerHTML = (s.education || []).length ? s.education.map(row => `<div class="resume-entry"><strong>${escapeHTML(row.degree || "Education")}</strong>${escapeHTML([row.institution, row.year, row.grade].filter(Boolean).join(" · "))}</div>`).join("") : "Add your education details.";
  const projectList = s.projects || [];
  $("#rProjects").innerHTML = projectList.length ? projectList.map((row, i) => `<div class="resume-entry"><strong>${escapeHTML(row.title || "Project")}</strong>${escapeHTML(aiContent?.projectHighlights?.[i] || row.description || "")}${row.tools ? `<br>Technologies: ${escapeHTML(row.tools)}` : ""}</div>`).join("") : "Add your projects.";
  const experience = s.experience || [];
  $("#rExperience").innerHTML = experience.length ? experience.map((row, i) => `<div class="resume-entry"><strong>${escapeHTML(row.role || "Experience")} — ${escapeHTML(row.organization || "")}</strong>${escapeHTML(aiContent?.internshipHighlights?.[i] || row.description || "")}${row.duration ? `<br>${escapeHTML(row.duration)}` : ""}</div>`).join("") : "Add internships or work experience.";
  $("#rMore").textContent = [s.certifications, s.achievements].filter(Boolean).join(" | ") || "Add your certifications and achievements.";
  $("#rLanguages").textContent = [s.languages, s.interests].filter(Boolean).join(" | ") || "Add languages and interests.";
  $("#rPhoto").classList.toggle("hidden", !s.photo);
  if (s.photo) $("#rPhoto").src = s.photo;
  const template = $('input[name="template"]:checked')?.value || "classic";
  $("#resumePaper").className = `resume-paper ${template}`;
  $("#resumeStatus").textContent = s.fullName ? "Profile loaded" : "Add your details first";
}
function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]));
}
async function generateResume() {
  saveStudent(false);
  if (!state.student.fullName || !state.student.email) {
    toast("Please enter your name and email in Student Information first."); navigate("student"); return;
  }
  const btn = $("#generateResumeBtn"); btn.disabled = true; btn.textContent = "Generating…";
  $("#generateNote").textContent = "AI is improving your resume wording.";
  try {
    const response = await fetch("/api/generate-resume", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ student: state.student })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Resume generation failed.");
    state.generated = result.content;
    renderResume(state.generated);
    $("#generateNote").textContent = "AI wording generated. Review every detail before using your resume.";
    toast("AI resume wording generated. Please review the facts.");
  } catch (error) {
    $("#generateNote").textContent = error.message;
    toast(error.message);
  } finally {
    btn.disabled = false; btn.textContent = "Generate with AI";
  }
}
function populateSettings() {
  $("#settingsName").value = state.settings.name || "Student";
  $("#compactToggle").checked = !!state.settings.compact;
  $("#motionToggle").checked = !!state.settings.reduceMotion;
}
function applySettings() {
  document.body.classList.toggle("compact", !!state.settings.compact);
  document.body.classList.toggle("reduce-motion", !!state.settings.reduceMotion);
  saveJSON(SETTINGS_KEY, state.settings);
}
async function checkAPI() {
  $("#chatConnection").textContent = "Checking AI assistant…";
  $("#settingsApiStatus").textContent = "Checking server…";
  try {
    const response = await fetch("/api/health");
    const data = await response.json();
    const label = data.aiConfigured ? "AI assistant ready" : "AI service not configured · Add the server API key";
    $("#chatConnection").textContent = label;
    $("#settingsApiStatus").textContent = label;
  } catch {
    $("#chatConnection").textContent = "Server unavailable";
    $("#settingsApiStatus").textContent = "Server unavailable. Start the Node.js server.";
  }
}
function showLogoutModal() { closeMenus(); $("#logoutModal").classList.remove("hidden"); }

function logoutDemo() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(PROFILES_KEY);
  localStorage.removeItem(ACTIVE_PROFILE_KEY);

  state.student = {};
  state.profiles = [];
  state.activeProfileId = null;
  state.photo = "";
  state.generated = null;
  state.editing = false;

  resetStudentChat();

  $("#logoutModal").classList.add("hidden");

  populateForm();
  renderStudentProfiles();
  renderResume();
  updateProgress();

  toast("Demo session and all student profiles cleared.");

  navigate("dashboard");
}

function init() {
  migrateExistingStudent();
  renderStudentProfiles();
  setProfileName(state.settings.name || "Student");
  applySettings();
  populateForm();
  renderChatHistory();
  updateProgress();
  renderResume();
  checkAPI();

  document.addEventListener("click", event => {
    const go = event.target.closest("[data-go]");
    if (go) navigate(go.dataset.go);
    const nav = event.target.closest("[data-page]");
    if (nav) navigate(nav.dataset.page);
    if (!event.target.closest(".profile-wrap")) $("#profileMenu").classList.add("hidden");
    if (!event.target.closest(".notification-wrap")) $("#notificationMenu").classList.add("hidden");
  });
  $("#profileBtn").addEventListener("click", () => {
    const menu = $("#profileMenu"); menu.classList.toggle("hidden");
    $("#notificationMenu").classList.add("hidden");
    $("#profileBtn").setAttribute("aria-expanded", String(!menu.classList.contains("hidden")));
  });
  $("#notificationBtn").addEventListener("click", () => {
    $("#notificationMenu").classList.toggle("hidden"); $("#profileMenu").classList.add("hidden");
  });
  $("#mobileMenu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
  $("#logoutBtn").addEventListener("click", showLogoutModal);
  $("#menuLogout").addEventListener("click", showLogoutModal);
  $("#settingsLogoutBtn").addEventListener("click", showLogoutModal);
  $("#cancelLogout").addEventListener("click", () => $("#logoutModal").classList.add("hidden"));
  $("#confirmLogout").addEventListener("click", logoutDemo);
  $("#logoutModal").addEventListener("click", event => { if (event.target.id === "logoutModal") $("#logoutModal").classList.add("hidden"); });

  $("#addStudentBtn").addEventListener("click", addNewStudent);
  $("#editStudentBtn").addEventListener("click", editStudentProfile);
  $("#deleteStudentBtn").addEventListener("click", deleteStudentProfile);
  $("#studentProfileSelect").addEventListener("change", event => {
  selectStudentProfile(event.target.value);
});
  $("#studentForm").addEventListener("submit", event => { event.preventDefault(); saveStudent(); renderResume(); });
  $$(".add-row").forEach(button => button.addEventListener("click", () => addRepeatRow(button.dataset.section)));
  $("#profilePhoto").addEventListener("change", async event => {
    const file = event.target.files[0]; if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { toast("Please choose a JPG, PNG or WEBP image."); return; }
    if (file.size > 2 * 1024 * 1024) { toast("Profile photo must be smaller than 2 MB."); return; }
    state.photo = await fileToBase64(file).then(data => `data:${file.type};base64,${data}`);
    renderPhoto(); saveStudent(false); renderResume(); toast("Profile photo added.");
  });
  $("#removePhoto").addEventListener("click", () => { state.photo = ""; $("#profilePhoto").value = ""; renderPhoto(); saveStudent(false); renderResume(); });
  $("#attachBtn").addEventListener("click", () => $("#chatFile").click());
  $("#chatFile").addEventListener("change", event => {
    const file = event.target.files[0]; if (!file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf", "text/plain"];
    if (!allowed.includes(file.type)) { toast("This file type is not supported."); event.target.value = ""; return; }
    if (file.size > 7 * 1024 * 1024) { toast("Please upload a file smaller than 7 MB."); event.target.value = ""; return; }
    state.attachment = file;
    $("#attachmentPreview").classList.remove("hidden");
    $("#attachmentPreview").textContent = `Attached: ${file.name} `;
    const remove = document.createElement("button"); remove.textContent = "Remove"; remove.type = "button";
    remove.addEventListener("click", () => { state.attachment = null; $("#chatFile").value = ""; $("#attachmentPreview").classList.add("hidden"); });
    $("#attachmentPreview").append(remove);
  });
  $("#chatForm").addEventListener("submit", sendChat);
  $("#chatInput").addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendChat(event); }
  });
  $$(".prompt-chip").forEach(button => button.addEventListener("click", () => { $("#chatInput").value = button.textContent.trim(); navigate("chatbot"); $("#chatInput").focus(); }));
 


$("#clearChatBtn").addEventListener("click", () => {
  if (!confirm("Start a new chat? Your previous conversation will be cleared, but saved Student Information will remain safe.")) {
    return;
  }

  resetStudentChat();

  const chatInput = $("#chatInput");

  if (chatInput) {
    chatInput.focus();
  }

  toast("New chat started. Saved Student Information is unchanged.");
});


  $("#generateResumeBtn").addEventListener("click", generateResume);
  
$("#chatDownloadPdfBtn").addEventListener("click", async () => {
  if (!state.chatResume || typeof window.html2pdf !== "function") {
    toast("Please generate a complete resume first.");
    return;
  }

  const selectedDesign =
    $('input[name="chatPdfDesign"]:checked')?.value || "corporate";

  const button = $("#chatDownloadPdfBtn");
  button.disabled = true;
  button.textContent = "Preparing PDF...";

  // Convert the AI resume text into printable sections.
 



const lines = state.chatResume
  .replace(/\r/g, "")
  .split("\n")
  .map(line => line.trim())
  .filter(line => line.length > 0)

  // Remove empty information fields
  .filter(line => {
    const clean = line
      .replace(/\*\*/g, "")
      .replace(/__/g, "")
      .replace(/^[-*•]\s*/, "")
      .trim();

    return !/^(email(?: address)?|phone(?: number)?|mobile(?: number)?|linkedin|github|address|college name|university name|graduation year)\s*:\s*$/i.test(clean);
  })

  .filter(line => !/^[-–—_*•\s]+$/.test(line))
  .filter(line => {
    const clean = line
      .replace(/\*\*/g, "")
      .replace(/__/g, "")
      .replace(/^#+\s*/, "")
      .trim();

    const unwantedMessage =
      /^(here is\b|here's\b|here are\b|sure\b|certainly\b|of course\b|below is\b|below you\b|would you like\b|let me know\b|please let me know\b|do you want\b|feel free\b|i hope\b|note:|to complete your resume\b|to complete this resume\b|to complete this section\b|could you please\b|can you please\b|please provide\b|please share\b|please confirm\b|if you would like\b|if you want\b)/i;

    return !unwantedMessage.test(clean);
  });





  const sections = [];
  let currentSection = {
    title: "PROFILE",
    content: []
  };

 

const headingPattern =
  /^(#{1,6}\s*)?(professional summary|career summary|summary|career objective|objective|profile|personal profile|contact information|contact details|personal details|education|academic background|academic qualifications|technical skills|soft skills|technical\s*(?:&|and)\s*soft skills|technical\s*(?:&|and)\s*professional skills|professional skills|core competencies|skills|projects|project experience|academic projects|experience|professional experience|work experience|internship experience|internship|internships|certifications|certificates|achievements|awards|languages|interests|additional information)\s*:?$/i;


  lines.slice(1).forEach(line => {
    const cleanLine = line
      .replace(/^#{1,3}\s*/, "")
      .replace(/\*\*/g, "")
      .replace(/__|__/g, "")
      .trim();

    if (headingPattern.test(cleanLine)) {
      if (currentSection.content.length) {
        sections.push(currentSection);
      }

      currentSection = {
        title: cleanLine.toUpperCase(),
        content: []
      };
    } else {
      currentSection.content.push(cleanLine);
    }
  });

  if (currentSection.content.length) {
    sections.push(currentSection);
  }

  const escapeText = value => escapeHTML(value);

const renderSection = section => {
  const formattedContent = section.content
    .map(line => {
     const cleanLine = line
  .replace(/\*\*(.*?)\*\*/g, "$1")
  .replace(/__(.*?)__/g, "$1")
  .replace(/\*(.*?)\*/g, "$1")
  .replace(/_(.*?)_/g, "$1")
  .replace(/(?<=:)\*+/g, "")
  .trim();
      if (!cleanLine) return "";

      const bullet = /^[-*•]\s*/.test(cleanLine);
      const content = cleanLine.replace(/^[-*•]\s*/, "");

      return bullet
        ? `<li>${escapeText(content)}</li>`
        : `<p>${escapeText(content)}</p>`;
    })
    .filter(Boolean);

  const groupedContent = [];
  let bulletGroup = [];

  formattedContent.forEach(item => {
    if (item.startsWith("<li>")) {
      bulletGroup.push(item);
    } else {
      if (bulletGroup.length) {
        groupedContent.push(
          `<ul class="resume-list">${bulletGroup.join("")}</ul>`
        );
        bulletGroup = [];
      }

      groupedContent.push(item);
    }
  });

  if (bulletGroup.length) {
    groupedContent.push(
      `<ul class="resume-list">${bulletGroup.join("")}</ul>`
    );
  }

  return `
    <section class="resume-section">
      <h2>${escapeText(section.title)}</h2>
      <div class="resume-section-content">
        ${groupedContent.join("")}
      </div>
    </section>
  `;
};


  let resumeHTML = "";

 
const designStyles = {
  corporate: {
    border: "none",
    padding: "28px",
    headerBg: "#17345c",
    headerColor: "#ffffff",
    headingColor: "#17345c",
    headingBorder: "2px solid #17345c",
    textColor: "#263449",
    headerPadding: "24px"
  },
  minimal: {
    border: "none",
    padding: "30px",
    headerBg: "#ffffff",
    headerColor: "#333333",
    headingColor: "#333333",
    headingBorder: "1px solid #cbd0d8",
    textColor: "#333333",
    headerPadding: "0 0 17px"
  }
};

  if (selectedDesign === "modern") {
    const sidebarTitles = [
      "CONTACT INFORMATION",
      "CONTACT DETAILS",
      "PERSONAL DETAILS",
      "EDUCATION",
      "ACADEMIC BACKGROUND",
      "TECHNICAL SKILLS",
      "SKILLS",
      "CERTIFICATIONS",
      "CERTIFICATES",
      "LANGUAGES",
      "INTERESTS"
    ];

    const sidebarSections = sections.filter(section =>
      sidebarTitles.includes(section.title)
    );

    const mainSections = sections.filter(section =>
      !sidebarTitles.includes(section.title)
    );

    resumeHTML = `
      <div class="modern-layout">
        <aside class="resume-sidebar">
          ${sidebarSections.map(renderSection).join("")}
        </aside>
        <main class="resume-main">
          ${mainSections.map(renderSection).join("")}
        </main>
      </div>
    `;
  } else {
    resumeHTML = sections.map(renderSection).join("");
  }

 
const pdfContent = document.createElement("div");

pdfContent.style.cssText = `
  width: 180mm;
max-width: 100%;
margin: 0 auto;
  background: white;
  box-sizing: border-box;
  font-family: Arial, sans-serif;
  color: #263449;
`;

const firstLine = lines[0] || "Professional Resume";
const title = escapeText(
  firstLine.replace(/^#{1,3}\s*/, "").replace(/\*\*/g, "")
);


const sharedPdfStyles = `
  .resume-section {
    margin-bottom: 22px;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .resume-section h2 {
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.8px;
    text-transform: uppercase;
    margin: 0 0 10px;
    padding-bottom: 7px;
  }

  .resume-section-content p {
    font-size: 10px;
    line-height: 1.7;
    margin: 5px 0;
    overflow-wrap: anywhere;
  }

  .resume-list {
    margin: 7px 0 10px;
    padding-left: 19px;
  }

  .resume-list li {
    font-size: 10px;
    line-height: 1.7;
    margin-bottom: 5px;
    padding-left: 3px;
    overflow-wrap: anywhere;
  }

  .resume-title h1 {
    font-size: 26px;
    font-weight: 700;
    letter-spacing: 0.5px;
  }
`;

if (selectedDesign === "modern") {
  pdfContent.innerHTML = `
    <style>
      * { box-sizing: border-box; }
    ${sharedPdfStyles}
      .modern-layout { display: flex; min-height: 250mm; }
      .resume-sidebar {
        width: 32%;
        background: #24344d;
        color: white;
        padding: 22px 14px;
      }
      .resume-main { width: 68%; padding: 22px 20px; }
      .resume-sidebar h2 { color: white; border-bottom: 1px solid #aab8ce; }
      .resume-sidebar p { color: #edf1f7; }
      .resume-main h2 { color: #24344d; border-bottom: 2px solid #24344d; }
      .resume-section { margin-bottom: 19px; }
      .resume-section h2 { font-size: 12px; padding-bottom: 6px; }
      .resume-section p { font-size: 9px; line-height: 1.6; margin: 6px 0; overflow-wrap: anywhere; }
    </style>
    <header style="background:#24344d;color:white;padding:22px;">
      <h1 style="margin:0;font-size:24px;">${title}</h1>
      <p>PROFESSIONAL RESUME</p>
    </header>
    ${resumeHTML}
  `;
} else {
  const design = designStyles[selectedDesign] || designStyles.corporate;

  pdfContent.innerHTML = `
    <div class="resume-page" style="
      border:${design.border};
      padding:${design.padding};
      background:white;
      color:${design.textColor};
      font-family:Arial,sans-serif;
    ">
      <header style="
        background:${design.headerBg};
        color:${design.headerColor};
        padding:${design.headerPadding};
        margin-bottom:23px;
        border-bottom:${selectedDesign === "minimal" ? "2px solid #333333" : "none"};
      ">
        <h1 style="margin:0;font-size:25px;letter-spacing:1px;">
          ${title}
        </h1>
        <p style="margin:8px 0 0;">PROFESSIONAL RESUME</p>
      </header>
      <style>
        .resume-section { margin-bottom:20px; }
        .resume-section h2 {
          color:${design.headingColor};
          font-size:13px;
          border-bottom:${design.headingBorder};
          padding-bottom:7px;
        }
        .resume-section p {
          color:${design.textColor};
          font-size:10px;
          line-height:1.7;
          margin:7px 0;
          overflow-wrap:anywhere;
        }
        .resume-bullet { padding-left:14px; }
      ${sharedPdfStyles}
        </style>
      ${resumeHTML}
    </div>
  `;
}

document.body.appendChild(pdfContent);


  try {
    const fileName = "My_Professional_Resume.pdf";

    await window.html2pdf()
      .set({
        margin: 10,
        filename: fileName,
        image: {
          type: "jpeg",
          quality: 0.98
        },
        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff",
          scrollY: 0
        },
        jsPDF: {
          unit: "mm",
          format: "a4",
          orientation: "portrait"
        },
        pagebreak: {
          mode: ["css", "legacy"],
          avoid: [".resume-section"]
        }
      })
     
      .from(pdfContent)
      .toPdf()
      .get("pdf")
      .then(function (pdf) {
        const totalPages = pdf.internal.getNumberOfPages();

        for (let i = 1; i <= totalPages; i++) {
          pdf.setPage(i);

          const pageWidth = pdf.internal.pageSize.getWidth();
          const pageHeight = pdf.internal.pageSize.getHeight();

          pdf.setDrawColor(23, 52, 92);
          pdf.setLineWidth(0.5);

          pdf.rect(
            5,
            5,
            pageWidth - 10,
            pageHeight - 10
          );
        }
      })
      .save();


    toast("Professional resume PDF downloaded successfully!");
  } catch (error) {
    console.error("Chatbot PDF error:", error);
    toast("PDF download failed. Please try again.");
  } finally {
    pdfContent.remove();
    button.disabled = false;
    button.textContent = "Download Resume PDF ↓";
  }
});

  $("#refreshPreviewBtn").addEventListener("click", () => { saveStudent(false); renderResume(); toast("Resume preview refreshed."); });
 $("#downloadPdfBtn").addEventListener("click", async () => {
    saveStudent(false);
    renderResume();

    const resume = $("#resumePaper");

    if (!state.student.fullName || !state.student.email) {
        toast("Please enter your name and email first.");
        navigate("student");
        return;
    }

    if (typeof window.html2pdf !== "function") {
        toast("PDF library not loaded. Please check your internet connection.");
        return;
    }

    const button = $("#downloadPdfBtn");
    const originalText = button.textContent;

    button.disabled = true;
    button.textContent = "Preparing PDF...";

    try {
        const fileName = state.student.fullName
            .trim()
            .replace(/[^\w-]+/g, "_") + "_Resume.pdf";

        await window.html2pdf()
            .set({
                margin: 10,
                filename: fileName,
                image: {
                    type: "jpeg",
                    quality: 0.98
                },
                html2canvas: {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: "#ffffff"
                },
                jsPDF: {
                    unit: "mm",
                    format: "a4",
                    orientation: "portrait"
                },
                pagebreak: {
                    mode: ["css", "legacy"],
                    avoid: [".resume-entry"]
                }
            })
            .from(resume)
            .save();

        toast("Resume PDF downloaded successfully.");

    } catch (error) {
        console.error("PDF download error:", error);
        toast("PDF download failed. Please try again.");

    } finally {
        button.disabled = false;
        button.textContent = originalText;
    }
});
$("#printResumeBtn").addEventListener("click", () => {
    saveStudent(false);
    renderResume();

    if (!state.student.fullName || !state.student.email) {
        toast("Please enter your name and email first.");
        navigate("student");
        return;
    }

    window.print();
});
  $$('input[name="template"]').forEach(input => input.addEventListener("change", () => renderResume()));
  $("#editToggle").addEventListener("click", () => {
    state.editing = !state.editing;
    $$("#resumePaper .resume-body p, #resumePaper .resume-body .resume-items, #rName, #rHeadline, #rContact").forEach(el => el.contentEditable = String(state.editing));
    $("#editToggle").textContent = state.editing ? "Finish editing" : "Enable editing";
    if (!state.editing) toast("Preview editing finished. Profile data remains unchanged.");
  });
  $("#saveSettingsBtn").addEventListener("click", () => {
    setProfileName($("#settingsName").value); saveJSON(SETTINGS_KEY, state.settings); toast("Profile display name saved.");
  });
  $("#compactToggle").addEventListener("change", event => { state.settings.compact = event.target.checked; applySettings(); });
  $("#motionToggle").addEventListener("change", event => { state.settings.reduceMotion = event.target.checked; applySettings(); });
  $("#checkApiBtn").addEventListener("click", checkAPI);
  $("#globalSearch").addEventListener("keydown", event => {
    if (event.key !== "Enter") return;
    const query = event.target.value.toLowerCase();
    const match = [
      ["dashboard", ["dashboard", "overview", "home"]],
      ["chatbot", ["chat", "chatbot", "ai assistant"]],
      ["student", ["student", "information", "education", "skills", "profile"]],
      ["resume", ["resume", "generate", "pdf", "template"]],
      ["settings", ["settings", "preferences"]]
    ].find(([, words]) => words.some(word => query.includes(word)));
    if (match) navigate(match[0]); else toast("No matching page found. Try Dashboard, Chatbot, Student or Resume.");
  });

  const initial = location.hash.replace("#", "");
  navigate(["chatbot", "student", "resume", "settings"].includes(initial) ? initial : "dashboard");
}
document.addEventListener("DOMContentLoaded", init);
