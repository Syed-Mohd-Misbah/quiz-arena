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

// Reuses your existing free Firebase project (separate "quiz_rooms" collection)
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

// Show/hide host nickname input based on selected role
document.querySelectorAll('input[name="hostRole"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    const isPlayingHost = radio.value === "player" && radio.checked;
    document.getElementById("hostNameInput").classList.toggle("hidden", !isPlayingHost);
  });
});

window.toggleCustomBuilder = function () {
  const topic = document.getElementById("topicSelect").value;
  const builder = document.getElementById("customBuilder");
  const isCustom = topic === "custom";
  builder.classList.toggle("hidden", !isCustom);
  if (isCustom && document.querySelectorAll(".custom-q-card").length === 0) {
    addCustomQuestionForm();
  }
};

window.addCustomQuestionForm = function () {
  customCount += 1;
  const list = document.getElementById("customQuestionsList");
  const card = document.createElement("div");
  card.className = "custom-q-card";
  card.innerHTML = `
    <div class="custom-q-head">
      <span>Custom Question #${customCount}</span>
      <button type="button" class="remove-q-btn" onclick="this.closest('.custom-q-card').remove()">Remove</button>
    </div>
    <input type="text" class="cq-text" placeholder="Enter your question..." />
    <div class="custom-opts-grid">
      <input type="text" class="cq-opt0" placeholder="Option A" />
      <input type="text" class="cq-opt1" placeholder="Option B" />
      <input type="text" class="cq-opt2" placeholder="Option C" />
      <input type="text" class="cq-opt3" placeholder="Option D" />
    </div>
    <select class="cq-ans">
      <option value="0">Correct: Option A</option>
      <option value="1">Correct: Option B</option>
      <option value="2">Correct: Option C</option>
      <option value="3">Correct: Option D</option>
    </select>
  `;
  list.appendChild(card);
};

function collectCustomQuestions() {
  const cards = document.querySelectorAll(".custom-q-card");
  const result = [];
  cards.forEach((card) => {
    const q = card.querySelector(".cq-text").value.trim();
    const o0 = card.querySelector(".cq-opt0").value.trim();
    const o1 = card.querySelector(".cq-opt1").value.trim();
    const o2 = card.querySelector(".cq-opt2").value.trim();
    const o3 = card.querySelector(".cq-opt3").value.trim();
    const ans = Number(card.querySelector(".cq-ans").value);
    if (q && o0 && o1 && o2 && o3) {
      result.push({ q, options: [o0, o1, o2, o3], answer: ans });
    }
  });
  return result;
}

function showScreen(id) {
  ["homeScreen", "lobbyScreen", "gameScreen", "leaderboardScreen"].forEach((s) => {
    document.getElementById(s).classList.toggle("hidden", s !== id);
  });
}

function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

window.createRoom = async function () {
  const topicKey = document.getElementById("topicSelect").value;
  const titleInput = document.getElementById("hostTitleInput").value.trim();
  const selectedTime = Number(document.getElementById("timeLimitSelect").value) || 15;
  const selectedRole = document.querySelector('input[name="hostRole"]:checked').value;
  const hostNick = document.getElementById("hostNameInput").value.trim() || "Host";
  const errBox = document.getElementById("homeError");
  errBox.textContent = "";

  let chosenQuestions = [];
  if (topicKey === "custom") {
    chosenQuestions = collectCustomQuestions();
    if (chosenQuestions.length === 0) {
      errBox.textContent = "Please fill in at least 1 complete custom question (with all 4 options).";
      return;
    }
  } else {
    chosenQuestions = QUESTION_BANK[topicKey];
  }

  roomTopicLabel = TOPIC_LABELS[topicKey] || "Quiz";
  const title = titleInput || `${roomTopicLabel} Battle`;
  activeQuestions = chosenQuestions;
  roomCode = generateCode();
  isHost = true;
  hostMode = selectedRole;
  roomTimeLimit = selectedTime;

  const initialPlayers = {};
  if (hostMode === "player") {
    playerId = "host_" + Date.now();
    playerName = hostNick;
    initialPlayers[playerId] = { name: playerName, score: 0, answers: {} };
  }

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
    subscribeToRoom();
  } catch (err) {
    errBox.textContent = "Could not create room: " + err.message;
  }
};

window.joinRoom = async function () {
  const code = document.getElementById("joinCodeInput").value.trim();
  const name = document.getElementById("playerNameInput").value.trim();
  const errBox = document.getElementById("homeError");
  errBox.textContent = "";

  if (code.length !== 6 || !name) {
    errBox.textContent = "Enter a valid 6-digit code and your nickname.";
    return;
  }

  try {
    const snap = await getDoc(doc(db, "quiz_rooms", code));
    if (!snap.exists()) {
      errBox.textContent = "Room not found. Check the 6-digit code.";
      return;
    }

    roomCode = code;
    isHost = false;
    hostMode = "player";
    playerId = "p_" + Date.now() + "_" + Math.floor(Math.random() * 999);
    playerName = name;

    await updateDoc(doc(db, "quiz_rooms", roomCode), {
      [`players.${playerId}`]: { name: playerName, score: 0, answers: {} }
    });

    subscribeToRoom();
  } catch (err) {
    errBox.textContent = "Could not join room: " + err.message;
  }
};

function subscribeToRoom() {
  const badge = document.getElementById("roomBadge");
  const roleTag = isHost ? (hostMode === "hoster" ? "Hoster" : "Host + Player") : "Player";
  badge.textContent = `Room: ${roomCode} • ${roleTag}`;
  badge.classList.remove("hidden");

  if (unsub) unsub();
  unsub = onSnapshot(doc(db, "quiz_rooms", roomCode), (snap) => {
    if (!snap.exists()) return;
    const data = snap.data();
    roomTimeLimit = data.timeLimit || 15;
    roomTopicLabel = data.topicLabel || "Quiz";
    activeQuestions = Array.isArray(data.questions) && data.questions.length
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
    `Topic: ${roomTopicLabel} • ${activeQuestions.length} Qs • ${data.timeLimit || 15}s each`;
  document.getElementById("displayRoomCode").textContent = roomCode;

  const playersArr = Object.values(data.players || {});
  document.getElementById("playerCount").textContent = playersArr.length;
  document.getElementById("playerChips").innerHTML = playersArr.length
    ? playersArr.map((p) => `<span class="chip">${p.name}</span>`).join("")
    : `<span class="muted">No players yet...</span>`;

  document.getElementById("hostLobbyControls").classList.toggle("hidden", !isHost);
  document.getElementById("playerWaitMsg").classList.toggle("hidden", isHost);
}

window.startGame = async function () {
  await updateDoc(doc(db, "quiz_rooms", roomCode), {
    status: "playing",
    currentQuestion: 0
  });
};

function startTimer() {
  clearInterval(timerInterval);
  timeLeft = roomTimeLimit;
  const pill = document.getElementById("timerPill");
  pill.textContent = `${timeLeft}s`;

  timerInterval = setInterval(() => {
    timeLeft -= 1;
    pill.textContent = `${Math.max(0, timeLeft)}s`;
    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      disableOptions();
    }
  }, 1000);
}

function renderQuestion(data) {
  showScreen("gameScreen");
  const idx = data.currentQuestion;
  const item = activeQuestions[idx];
  if (!item) return;

  const isHosterOnly = isHost && hostMode === "hoster";

  if (idx !== currentQIndex) {
    currentQIndex = idx;
    hasAnswered = false;
    document.getElementById("answerFeedback").textContent = "";
    document.getElementById("qCounter").textContent = `Question ${idx + 1} / ${activeQuestions.length}`;
    document.getElementById("topicPill").textContent = roomTopicLabel;
    document.getElementById("questionText").textContent = item.q;
    document.getElementById("hostGameControls").classList.toggle("hidden", !isHost);
    document.getElementById("hostMonitorPanel").classList.toggle("hidden", !isHosterOnly);

    const grid = document.getElementById("optionsGrid");
    grid.innerHTML = item.options
      .map(
        (opt, i) => `
        <button
          class="opt-btn opt-${i} ${isHosterOnly ? "hoster-view" : ""}"
          ${isHosterOnly ? "disabled" : `onclick="submitAnswer(${i}, this)"`}
        >
          ${opt}
        </button>`
      )
      .join("");

    startTimer();
  }

  if (isHosterOnly) {
    renderHostMonitor(data, idx, item);
  }
}

function renderHostMonitor(data, qIdx, item) {
  const players = Object.values(data.players || {}).sort((a, b) => b.score - a.score);
  const list = document.getElementById("monitorList");

  if (!players.length) {
    list.innerHTML = `<p class="muted">No players in this room yet.</p>`;
    return;
  }

  list.innerHTML = players
    .map((p) => {
      const choiceIdx = p.answers ? p.answers[qIdx] : undefined;
      let choiceHtml = `<span class="m-choice">Waiting...</span>`;

      if (choiceIdx !== undefined && choiceIdx !== null) {
        const isCorrect = choiceIdx === item.answer;
        choiceHtml = `<span class="m-choice ${isCorrect ? "right" : "wrong"}">
          ${isCorrect ? "✅" : "❌"} ${item.options[choiceIdx]}
        </span>`;
      }

      return `
        <div class="monitor-row">
          <span><strong>${p.name}</strong></span>
          ${choiceHtml}
          <span class="m-score">${p.score} pts</span>
        </div>
      `;
    })
    .join("");
}

function disableOptions() {
  document.querySelectorAll(".opt-btn").forEach((b) => (b.disabled = true));
}

window.submitAnswer = async function (chosenIdx, btn) {
  if ((isHost && hostMode === "hoster") || hasAnswered || timeLeft <= 0) return;
  hasAnswered = true;
  clearInterval(timerInterval);

  const item = activeQuestions[currentQIndex];
  const isCorrect = chosenIdx === item.answer;
  const feedback = document.getElementById("answerFeedback");

  btn.classList.add("selected");
  disableOptions();

  let newScore = 0;
  const snap = await getDoc(doc(db, "quiz_rooms", roomCode));
  const currentScore = snap.data().players?.[playerId]?.score || 0;

  if (isCorrect) {
    const points = 100 + timeLeft * 10;
    newScore = currentScore + points;
    feedback.textContent = `✅ Correct! +${points} points`;
    feedback.style.color = "#38d9c8";
  } else {
    newScore = currentScore;
    feedback.textContent = `❌ Wrong! Correct answer: ${item.options[item.answer]}`;
    feedback.style.color = "#ff6b81";
  }

  await updateDoc(doc(db, "quiz_rooms", roomCode), {
    [`players.${playerId}.score`]: newScore,
    [`players.${playerId}.answers.${currentQIndex}`]: chosenIdx
  });
};

window.nextQuestion = async function () {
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

  const players = Object.values(data.players || {}).sort((a, b) => b.score - a.score);
  const list = document.getElementById("leaderboardList");

  list.innerHTML = players.length
    ? players
        .map(
          (p, i) => `
          <div class="lb-row ${i === 0 ? "top1" : ""}">
            <span>#${i + 1} ${p.name}</span>
            <span>${p.score} pts</span>
          </div>`
        )
        .join("")
    : `<p class="muted">No players scored in this game.</p>`;
}