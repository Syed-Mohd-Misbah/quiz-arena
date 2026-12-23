import { FIREBASE_API_KEY } from "./config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: FIREBASE_API_KEY,
  authDomain: "gramclone-c9f46.firebaseapp.com",
  projectId: "gramclone-c9f46",
  storageBucket: "gramclone-c9f46.firebasestorage.app",
  messagingSenderId: "124802832616",
  appId: "1:124802832616:web:74e202bb54dc4eeb21515d"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const TOPIC_LABELS = {
  webdev: "Web Development",
  history: "History",
  geography: "Geography",
  maps: "World Maps & Flags",
  custom: "Custom Q&A"
};

const QUESTION_BANK = {
  webdev: [
    { q: "Which HTML tag is used to create a clickable link?", options: ["<link>", "<a>", "<href>", "<url>"], answer: 1 },
    { q: "Which CSS property controls the space inside an element's border?", options: ["margin", "gap", "padding", "spacing"], answer: 2 },
    { q: "Which JavaScript method adds a new item to the end of an array?", options: ["push()", "pop()", "shift()", "append()"], answer: 0 },
    { q: "In Firebase Firestore, which function listens for live real-time updates?", options: ["getDoc()", "onSnapshot()", "fetchLive()", "watchDB()"], answer: 1 },
    { q: "Which HTTP status code means 'Page Not Found'?", options: ["200", "301", "404", "500"], answer: 2 }
  ],
  history: [
    { q: "In which year did India gain independence?", options: ["1945", "1947", "1950", "1952"], answer: 1 },
    { q: "Who built the Charminar in Hyderabad?", options: ["Akbar", "Shah Jahan", "Muhammad Quli Qutb Shah", "Tipu Sultan"], answer: 2 },
    { q: "Which ancient civilization built the Great Pyramids of Giza?", options: ["Roman", "Mesopotamian", "Egyptian", "Greek"], answer: 2 },
    { q: "In which year did World War II end?", options: ["1943", "1945", "1947", "1950"], answer: 1 },
    { q: "Who was the first President of India?", options: ["Jawaharlal Nehru", "Dr. B. R. Ambedkar", "Dr. Rajendra Prasad", "Sardar Patel"], answer: 2 }
  ],
  geography: [
    { q: "Which is the largest continent on Earth by land area?", options: ["Africa", "North America", "Europe", "Asia"], answer: 3 },
    { q: "Which river is the longest in the world?", options: ["Amazon", "Nile", "Yangtze", "Mississippi"], answer: 1 },
    { q: "What is the capital city of Japan?", options: ["Osaka", "Kyoto", "Tokyo", "Seoul"], answer: 2 },
    { q: "Which desert is the largest hot desert in the world?", options: ["Thar", "Gobi", "Kalahari", "Sahara"], answer: 3 },
    { q: "Which Indian state is known as the 'Land of Five Rivers'?", options: ["Punjab", "Kerala", "Assam", "Gujarat"], answer: 0 }
  ],
  maps: [
    { q: "On a standard map, which direction is usually at the top?", options: ["South", "East", "North", "West"], answer: 2 },
    { q: "Which country has a single red circle on a white flag?", options: ["South Korea", "Japan", "Bangladesh", "Poland"], answer: 1 },
    { q: "Which imaginary line divides Earth into Northern and Southern Hemispheres?", options: ["Prime Meridian", "Tropic of Cancer", "Equator", "International Date Line"], answer: 2 },
    { q: "Which ocean lies between the Americas and Europe/Africa?", options: ["Indian Ocean", "Pacific Ocean", "Arctic Ocean", "Atlantic Ocean"], answer: 3 },
    { q: "What does a map's 'legend' or 'key' explain?", options: ["The map author", "Symbols and colors used", "Flight times", "Weather forecast"], answer: 1 }
  ]
};

let roomCode = null;
let isHost = false;
let hostMode = "hoster";
let roomTimeLimit = 15;
let roomTopicLabel = "Web Development";
let activeQuestions = QUESTION_BANK.webdev;
let playerId = null;
let playerName = null;
let currentQIndex = -1;
let hasAnswered = false;
let timerInterval = null;
let timeLeft = 15;
let unsub = null;
let customCount = 0;
let soundEnabled = true;

// Lightweight Web Audio synth for crisp game-show feedback
function playTone(freq, duration = 0.12, type = "triangle") {
  if (!soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (_) {}
}

window.toggleSound = function () {
  soundEnabled = !soundEnabled;
  document.getElementById("soundToggle").textContent = soundEnabled ? "SFX: ON" : "SFX: OFF";
  if (soundEnabled) playTone(520, 0.08);
};

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function showHomeError(msg) {
  const box = document.getElementById("homeError");
  if (!msg) {
    box.classList.add("hidden");
    box.textContent = "";
    return;
  }
  box.textContent = msg;
  box.classList.remove("hidden");
}

window.setHostRole = function (mode) {
  hostMode = mode;
  document.getElementById("roleHosterBtn").classList.toggle("active", mode === "hoster");
  document.getElementById("rolePlayerBtn").classList.toggle("active", mode === "player");
  document.getElementById("hostNameWrap").classList.toggle("hidden", mode !== "player");
};

window.toggleCustomBuilder = function () {
  const isCustom = document.getElementById("topicSelect").value === "custom";
  document.getElementById("customBuilder").classList.toggle("hidden", !isCustom);
  if (isCustom && document.getElementById("customQuestionsList").children.length === 0) {
    addCustomQuestionRow();
    addCustomQuestionRow();
  }
};

window.addCustomQuestionRow = function () {
  customCount += 1;
  const list = document.getElementById("customQuestionsList");
  const card = document.createElement("div");
  card.className = "custom-q-card";
  card.innerHTML = `
    <div class="custom-q-top">
      <span>QUESTION #${customCount}</span>
      <button type="button" class="btn-mini" onclick="this.closest('.custom-q-card').remove()">Remove</button>
    </div>
    <input type="text" class="cq-text" placeholder="Type your question..." />
    <div class="custom-opts">
      <input type="text" class="cq-opt" placeholder="Option A" />
      <input type="text" class="cq-opt" placeholder="Option B" />
      <input type="text" class="cq-opt" placeholder="Option C" />
      <input type="text" class="cq-opt" placeholder="Option D" />
    </div>
    <select class="cq-ans">
      <option value="0">Correct Answer: A</option>
      <option value="1">Correct Answer: B</option>
      <option value="2">Correct Answer: C</option>
      <option value="3">Correct Answer: D</option>
    </select>
  `;
  list.appendChild(card);
};

function readCustomQuestions() {
  const cards = document.querySelectorAll(".custom-q-card");
  const result = [];
  cards.forEach((card) => {
    const q = card.querySelector(".cq-text").value.trim();
    const opts = Array.from(card.querySelectorAll(".cq-opt")).map((i) => i.value.trim());
    const answer = Number(card.querySelector(".cq-ans").value);
    if (q && opts.every(Boolean)) {
      result.push({ q, options: opts, answer });
    }
  });
  return result;
}

window.createRoom = async function () {
  showHomeError("");
  const title = document.getElementById("quizTitleInput").value.trim() || "Live Quiz Arena";
  const topicKey = document.getElementById("topicSelect").value;
  roomTimeLimit = Number(document.getElementById("timeLimitSelect").value) || 15;
  roomTopicLabel = TOPIC_LABELS[topicKey] || "Quiz";

  let chosenQuestions = QUESTION_BANK[topicKey];
  if (topicKey === "custom") {
    chosenQuestions = readCustomQuestions();
    if (!chosenQuestions.length) {
      showHomeError("Add at least 1 complete custom question (question + all 4 options).");
      return;
    }
  }

  const initialPlayers = {};
  if (hostMode === "player") {
    const hName = document.getElementById("hostNameInput").value.trim();
    if (!hName) {
      showHomeError("Enter your player nickname to play as Host + Player.");
      return;
    }
    playerId = "p_" + Date.now() + "_" + Math.floor(Math.random() * 999);
    playerName = hName;
    initialPlayers[playerId] = { name: playerName, score: 0, answers: {} };
  } else {
    playerId = null;
    playerName = null;
  }

  roomCode = String(Math.floor(100000 + Math.random() * 900000));
  isHost = true;
  activeQuestions = chosenQuestions;
  currentQIndex = -1;

  try {
    await setDoc(doc(db, "quiz_rooms", roomCode), {
      title,
      topic: topicKey,
      topicLabel: roomTopicLabel,
      questions: chosenQuestions,
      timeLimit: roomTimeLimit,
      status: "lobby",
      currentQuestion: 0,
      players: initialPlayers,
      createdAt: Date.now()
    });
    playTone(620, 0.12);
    subscribeToRoom();
  } catch (err) {
    showHomeError("Could not create room: " + err.message);
  }
};

window.joinRoom = async function () {
  showHomeError("");
  const code = document.getElementById("joinCodeInput").value.trim();
  const name = document.getElementById("playerNameInput").value.trim();

  if (code.length !== 6 || !name) {
    showHomeError("Enter a valid 6-digit room code and your nickname.");
    return;
  }

  try {
    const snap = await getDoc(doc(db, "quiz_rooms", code));
    if (!snap.exists()) {
      showHomeError("Room not found. Double-check the 6-digit code.");
      return;
    }

    roomCode = code;
    isHost = false;
    hostMode = "player";
    currentQIndex = -1;
    playerId = "p_" + Date.now() + "_" + Math.floor(Math.random() * 999);
    playerName = name;

    await updateDoc(doc(db, "quiz_rooms", roomCode), {
      [`players.${playerId}`]: { name: playerName, score: 0, answers: {} }
    });

    playTone(540, 0.12);
    subscribeToRoom();
  } catch (err) {
    showHomeError("Could not join room: " + err.message);
  }
};

function subscribeToRoom() {
  const badge = document.getElementById("roomBadge");
  const roleTag = isHost ? (hostMode === "hoster" ? "HOSTER" : "HOST + PLAY") : "PLAYER";
  badge.textContent = `ROOM ${roomCode} · ${roleTag}`;
  badge.classList.remove("hidden");

  if (unsub) unsub();
  unsub = onSnapshot(doc(db, "quiz_rooms", roomCode), (snap) => {
    if (!snap.exists()) return;
    const data = snap.data();
    roomTimeLimit = data.timeLimit || 15;
    roomTopicLabel = data.topicLabel || "Quiz";
    activeQuestions =
      Array.isArray(data.questions) && data.questions.length
        ? data.questions
        : QUESTION_BANK.webdev;

    if (data.status === "lobby") {
      renderLobby(data);
    } else if (data.status === "playing") {
      renderQuestion(data);
    } else if (data.status === "finished") {
      renderLeaderboard(data);
    }
  });
}

function renderLobby(data) {
  showScreen("lobbyScreen");
  document.getElementById("lobbyTitle").textContent = data.title;
  document.getElementById("lobbyMeta").textContent =
    `${roomTopicLabel} · ${activeQuestions.length} Questions · ${data.timeLimit || 15}s per round`;
  document.getElementById("displayRoomCode").textContent = roomCode;

  const playersArr = Object.values(data.players || {});
  document.getElementById("playerCount").textContent = playersArr.length;
  document.getElementById("playerChips").innerHTML = playersArr.length
    ? playersArr.map((p) => `<span class="player-chip">${escapeHtml(p.name)}</span>`).join("")
    : `<span class="mono-note">Share the 6-digit code — players will appear here live.</span>`;

  document.getElementById("hostLobbyControls").classList.toggle("hidden", !isHost);
  document.getElementById("playerWaitMsg").classList.toggle("hidden", isHost);
}

window.copyRoomCode = async function () {
  if (!roomCode) return;
  try {
    await navigator.clipboard.writeText(roomCode);
    const btn = document.getElementById("copyCodeBtn");
    btn.textContent = "Copied!";
    setTimeout(() => { btn.textContent = "Copy Code"; }, 1600);
  } catch (_) {}
};

window.startGame = async function () {
  playTone(720, 0.14);
  await updateDoc(doc(db, "quiz_rooms", roomCode), {
    status: "playing",
    currentQuestion: 0
  });
};

function startTimer() {
  clearInterval(timerInterval);
  timeLeft = roomTimeLimit;
  const pill = document.getElementById("timerPill");
  const fill = document.getElementById("timerFill");

  pill.textContent = `${timeLeft}s`;
  pill.classList.remove("urgent");
  fill.classList.remove("urgent");
  fill.style.transition = "none";
  fill.style.width = "100%";

  requestAnimationFrame(() => {
    fill.style.transition = `width ${roomTimeLimit}s linear`;
    fill.style.width = "0%";
  });

  timerInterval = setInterval(() => {
    timeLeft -= 1;
    const clamped = Math.max(0, timeLeft);
    pill.textContent = `${clamped}s`;

    if (clamped <= 5 && clamped > 0) {
      pill.classList.add("urgent");
      fill.classList.add("urgent");
      playTone(440, 0.05, "sine");
    }

    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      disableOptions();
    }
  }, 1000);
}

function disableOptions() {
  document.querySelectorAll(".opt-btn").forEach((btn) => {
    btn.disabled = true;
  });
}

function renderQuestion(data) {
  showScreen("gameScreen");
  const idx = data.currentQuestion;
  const item = activeQuestions[idx];
  if (!item) return;

  const isHosterOnly = isHost && hostMode === "hoster";

  // Update answered counter for host on every snapshot
  const playersArr = Object.values(data.players || {});
  const answeredCount = playersArr.filter((p) => p.answers && p.answers[idx] !== undefined).length;
  document.getElementById("answeredCounter").textContent =
    `${answeredCount} / ${playersArr.length} players locked in`;

  const hostBar = document.getElementById("hostGameControls");
  hostBar.classList.toggle("hidden", !isHost);
  const nextBtn = document.getElementById("nextQuestionBtn");
  nextBtn.textContent =
    idx + 1 >= activeQuestions.length ? "Finish & Reveal Podium →" : "Next Question →";

  // Only re-render question DOM & restart timer when moving to a new question
  if (currentQIndex === idx) return;
  currentQIndex = idx;
  hasAnswered = false;

  const qNum = String(idx + 1).padStart(2, "0");
  const qTotal = String(activeQuestions.length).padStart(2, "0");
  document.getElementById("questionCounter").textContent = `Q ${qNum} / ${qTotal}`;
  document.getElementById("topicBadge").textContent = roomTopicLabel.toUpperCase();
  document.getElementById("questionText").textContent = item.q;

  const feedback = document.getElementById("answerFeedback");
  feedback.classList.add("hidden");
  feedback.textContent = "";

  const letters = ["A", "B", "C", "D"];
  const grid = document.getElementById("optionsGrid");
  grid.innerHTML = item.options
    .map(
      (opt, optIdx) => `
      <button
        type="button"
        class="opt-btn"
        data-opt="${optIdx}"
        ${isHosterOnly ? "disabled" : ""}
        onclick="submitAnswer(${idx}, ${optIdx})"
      >
        <span class="opt-letter">${letters[optIdx]}</span>
        <span>${escapeHtml(opt)}</span>
      </button>
    `
    )
    .join("");

  if (isHosterOnly) {
    feedback.textContent = "Hoster View — watch live responses and click Next Question when ready.";
    feedback.classList.remove("hidden");
  }

  startTimer();
}

window.submitAnswer = async function (qIdx, selectedIdx) {
  if (hasAnswered || !playerId) return;
  hasAnswered = true;
  disableOptions();

  const item = activeQuestions[qIdx];
  const isCorrect = selectedIdx === item.answer;
  const pointsEarned = isCorrect ? 100 + Math.max(0, timeLeft) * 10 : 0;

  const buttons = document.querySelectorAll(".opt-btn");
  buttons.forEach((btn) => {
    const idx = Number(btn.dataset.opt);
    if (idx === item.answer) btn.classList.add("correct");
    else if (idx === selectedIdx && !isCorrect) btn.classList.add("wrong");
  });

  const feedback = document.getElementById("answerFeedback");
  feedback.textContent = isCorrect
    ? `Correct! +${pointsEarned} pts locked in.`
    : `Not quite — correct answer was "${item.options[item.answer]}".`;
  feedback.classList.remove("hidden");

  playTone(isCorrect ? 760 : 220, isCorrect ? 0.16 : 0.22);

  try {
    const ref = doc(db, "quiz_rooms", roomCode);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const currentScore = snap.data().players?.[playerId]?.score || 0;

    await updateDoc(ref, {
      [`players.${playerId}.score`]: currentScore + pointsEarned,
      [`players.${playerId}.answers.${qIdx}`]: selectedIdx
    });
  } catch (err) {
    console.error("Score update failed:", err);
  }
};

window.nextQuestion = async function () {
  clearInterval(timerInterval);
  const nextIdx = currentQIndex + 1;
  if (nextIdx >= activeQuestions.length) {
    await updateDoc(doc(db, "quiz_rooms", roomCode), { status: "finished" });
  } else {
    await updateDoc(doc(db, "quiz_rooms", roomCode), { currentQuestion: nextIdx });
  }
};

function renderLeaderboard(data) {
  clearInterval(timerInterval);
  showScreen("leaderboardScreen");
  playTone(880, 0.22);

  const ranked = Object.values(data.players || {}).sort((a, b) => b.score - a.score);
  document.getElementById("totalPlayersSummary").textContent = `${ranked.length} Players`;

  // Stepped podium order: 2nd | 1st | 3rd
  const podiumOrder = [
    { data: ranked[1], rank: 2, label: "2ND" },
    { data: ranked[0], rank: 1, label: "1ST" },
    { data: ranked[2], rank: 3, label: "3RD" }
  ].filter((p) => p.data);

  document.getElementById("podiumGrid").innerHTML = podiumOrder.length
    ? podiumOrder
        .map(
          (p) => `
          <div class="podium-step rank-${p.rank}">
            <div class="podium-rank">${p.label}</div>
            <div class="podium-name">${escapeHtml(p.data.name)}</div>
            <div class="podium-score">${p.data.score} pts</div>
          </div>
        `
        )
        .join("")
    : `<p class="mono-note" style="grid-column:1/-1;text-align:center;">No player scores recorded.</p>`;

  document.getElementById("leaderboardList").innerHTML = ranked.length
    ? ranked
        .map(
          (p, i) => `
          <div class="lb-row ${i === 0 ? "top" : ""}">
            <div class="lb-left">
              <span class="lb-rank">#${i + 1}</span>
              <span>${escapeHtml(p.name)}</span>
            </div>
            <span class="lb-pts">${p.score} pts</span>
          </div>
        `
        )
        .join("")
    : `<p class="mono-note">No players joined this session.</p>`;
}

window.confirmLeaveHome = function () {
  if (!roomCode || confirm("Leave the current room and return home?")) {
    resetToHome();
  }
};

window.resetToHome = function () {
  clearInterval(timerInterval);
  if (unsub) unsub();
  unsub = null;
  roomCode = null;
  isHost = false;
  currentQIndex = -1;
  document.getElementById("roomBadge").classList.add("hidden");
  showScreen("homeScreen");
};

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}