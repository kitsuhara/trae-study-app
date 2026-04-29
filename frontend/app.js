const API_BASE = "";

let currentQuizId = null;
let questions = [];
let userAnswers = {};
let submitted = false;

function showLoading(text = "处理中...") {
  const overlay = document.getElementById("loading");
  overlay.querySelector(".loading-text").textContent = text;
  overlay.classList.add("show");
}

function hideLoading() {
  document.getElementById("loading").classList.remove("show");
}

function showSection(id) {
  document.querySelectorAll(".section").forEach((s) => s.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
}

function updateSteps(current) {
  document.querySelectorAll(".step").forEach((step, i) => {
    step.classList.remove("active", "done");
    if (i + 1 < current) step.classList.add("done");
    else if (i + 1 === current) step.classList.add("active");
  });
  document.querySelectorAll(".step-line").forEach((line, i) => {
    line.classList.toggle("done", i + 1 < current);
  });
}

function initUpload() {
  const zone = document.getElementById("upload-zone");
  const input = document.getElementById("file-input");

  zone.addEventListener("click", () => input.click());

  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("dragover");
  });

  zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));

  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("dragover");
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
  });

  input.addEventListener("change", () => {
    if (input.files.length) handleFile(input.files[0]);
  });
}

async function handleFile(file) {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    alert("请上传PDF文件");
    return;
  }

  showLoading("正在解析PDF文件...");

  const formData = new FormData();
  formData.append("file", file);

  try {
    const resp = await fetch(`${API_BASE}/api/upload`, {
      method: "POST",
      body: formData,
    });

    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.detail || "上传失败");
    }

    const data = await resp.json();
    currentQuizId = data.quiz_id;

    document.getElementById("file-name").textContent = file.name;
    document.getElementById("file-size").textContent = formatSize(file.size);
    document.getElementById("char-count").textContent = `${data.char_count} 字`;
    document.getElementById("file-info").classList.remove("hidden");

    document.getElementById("markdown-content").textContent = data.markdown;
    document.getElementById("preview-section").classList.remove("hidden");

    document.getElementById("upload-zone").innerHTML = `
      <div class="icon">📄</div>
      <h3>${file.name}</h3>
      <p>点击重新上传</p>
    `;

    document.getElementById("btn-generate").classList.remove("hidden");
    updateSteps(2);
  } catch (e) {
    alert(e.message);
  } finally {
    hideLoading();
  }
}

async function generateQuiz() {
  if (!currentQuizId) return;

  showLoading("AI正在分析内容并生成题目，请稍候...");

  try {
    const resp = await fetch(`${API_BASE}/api/generate/${currentQuizId}`, {
      method: "POST",
    });

    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.detail || "生成失败");
    }

    const data = await resp.json();
    questions = data.questions;
    userAnswers = {};
    submitted = false;

    renderQuiz();
    showSection("quiz-section");
    updateSteps(3);
  } catch (e) {
    alert(e.message);
  } finally {
    hideLoading();
  }
}

function renderQuiz() {
  const container = document.getElementById("questions-container");
  container.innerHTML = "";

  const total = questions.length;
  document.getElementById("total-count").textContent = total;
  document.getElementById("progress-fill").style.width = "0%";

  questions.forEach((q, idx) => {
    const card = document.createElement("div");
    card.className = "question-card";
    card.id = `question-${idx}`;

    const badge =
      q.type === "choice"
        ? '<span class="question-badge badge-choice">选择题</span>'
        : '<span class="question-badge badge-judge">判断题</span>';

    let optionsHTML = "";

    if (q.type === "choice") {
      optionsHTML = `<ul class="options-list">
        ${q.options
          .map(
            (opt, oi) => `
          <li class="option-item" data-idx="${idx}" data-value="${opt[0]}" onclick="selectOption(${idx}, '${opt[0]}', this)">
            <span class="option-radio"></span>
            <span>${opt}</span>
          </li>
        `
          )
          .join("")}
      </ul>`;
    } else {
      optionsHTML = `<div class="judge-options">
        <button class="judge-btn" data-idx="${idx}" data-value="对" onclick="selectJudge(${idx}, '对', this)">✓ 正确</button>
        <button class="judge-btn" data-idx="${idx}" data-value="错" onclick="selectJudge(${idx}, '错', this)">✗ 错误</button>
      </div>`;
    }

    card.innerHTML = `
      <div class="question-header">
        ${badge}
        <span class="question-number">第 ${idx + 1} / ${total} 题</span>
      </div>
      <div class="question-text">${q.question}</div>
      ${optionsHTML}
      <div class="explanation" id="explanation-${idx}">
        <strong>解析：</strong>${q.explanation || "暂无解析"}
      </div>
    `;

    container.appendChild(card);
  });
}

function selectOption(qIdx, value, el) {
  if (submitted) return;

  userAnswers[qIdx] = value;

  el.closest(".options-list").querySelectorAll(".option-item").forEach((item) => {
    item.classList.remove("selected");
  });
  el.classList.add("selected");

  updateProgress();
}

function selectJudge(qIdx, value, el) {
  if (submitted) return;

  userAnswers[qIdx] = value;

  el.closest(".judge-options").querySelectorAll(".judge-btn").forEach((btn) => {
    btn.classList.remove("selected");
  });
  el.classList.add("selected");

  updateProgress();
}

function updateProgress() {
  const answered = Object.keys(userAnswers).length;
  const total = questions.length;
  const pct = Math.round((answered / total) * 100);
  document.getElementById("progress-fill").style.width = `${pct}%`;
  document.getElementById("answered-count").textContent = answered;
}

function submitQuiz() {
  const unanswered = questions.length - Object.keys(userAnswers).length;
  if (unanswered > 0) {
    if (!confirm(`还有 ${unanswered} 题未作答，确定要提交吗？`)) return;
  }

  submitted = true;
  let correct = 0;

  questions.forEach((q, idx) => {
    const card = document.getElementById(`question-${idx}`);
    const userAns = userAnswers[idx];
    const correctAns = q.answer;
    const isCorrect = userAns === correctAns;

    if (isCorrect) correct++;

    card.classList.add(isCorrect ? "answered-correct" : "answered-wrong");

    if (q.type === "choice") {
      card.querySelectorAll(".option-item").forEach((item) => {
        const val = item.dataset.value;
        item.classList.add("disabled");
        if (val === correctAns) item.classList.add("correct");
        else if (val === userAns && !isCorrect) item.classList.add("wrong");
      });
    } else {
      card.querySelectorAll(".judge-btn").forEach((btn) => {
        const val = btn.dataset.value;
        btn.classList.add("disabled");
        if (val === correctAns) btn.classList.add("correct");
        else if (val === userAns && !isCorrect) btn.classList.add("wrong");
      });
    }

    const explanation = document.getElementById(`explanation-${idx}`);
    explanation.classList.add("show");
  });

  const total = questions.length;
  const score = Math.round((correct / total) * 100);
  const wrong = total - correct;

  const scoreCircle = document.getElementById("score-circle");
  scoreCircle.className = "score-circle";
  if (score >= 80) scoreCircle.classList.add("great");
  else if (score >= 60) scoreCircle.classList.add("good");
  else scoreCircle.classList.add("poor");

  document.getElementById("score-number").textContent = score;
  document.getElementById("correct-count").textContent = correct;
  document.getElementById("wrong-count").textContent = wrong;

  document.getElementById("result-section").classList.remove("hidden");
  document.getElementById("btn-submit").classList.add("hidden");

  document.getElementById("questions-container").scrollIntoView({ behavior: "smooth" });
}

function resetQuiz() {
  currentQuizId = null;
  questions = [];
  userAnswers = {};
  submitted = false;

  document.getElementById("file-info").classList.add("hidden");
  document.getElementById("preview-section").classList.add("hidden");
  document.getElementById("btn-generate").classList.add("hidden");
  document.getElementById("btn-submit").classList.remove("hidden");
  document.getElementById("result-section").classList.add("hidden");

  document.getElementById("upload-zone").innerHTML = `
    <div class="icon">📁</div>
    <h3>点击或拖拽上传PDF文件</h3>
    <p>支持 .pdf 格式，最大 50MB</p>
  `;
  document.getElementById("file-input").value = "";

  showSection("upload-section");
  updateSteps(1);
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

document.addEventListener("DOMContentLoaded", () => {
  initUpload();
  updateSteps(1);
});
