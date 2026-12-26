(() => {
  "use strict";

  // 16 部期末成發短影音主題清單（對應工作區內 .mp4 檔名）
  const TOPICS = [
    "人設包裝",
    "批判性思考",
    "盲目從眾",
    "社群成癮",
    "非黑即白謬誤",
    "幽靈引述",
    "查證義務",
    "紅鯡魚策略",
    "倖存者偏差",
    "曼德拉效應",
    "訴諸恐懼",
    "煤氣燈效應",
    "製造共同敵人",
    "認知自省",
    "謠言傳播",
    "斷章取義"
  ];

  // 應用程式狀態
  const state = {
    items: [],
    currentIndex: -1,
    stopBeforeSeconds: 5,
    soundEnabled: true,
    correctCount: 0,
    pauseTriggeredForCurrent: false,
    audioCtx: null
  };

  // DOM 元素快取
  const els = {
    videoGrid: document.getElementById("videoGrid"),
    revealedCount: document.getElementById("revealedCount"),
    correctCount: document.getElementById("correctCount"),
    btnRandom: document.getElementById("btnRandom"),
    stopBeforeInput: document.getElementById("stopBeforeInput"),
    btnSoundToggle: document.getElementById("btnSoundToggle"),
    btnRevealAll: document.getElementById("btnRevealAll"),
    btnResetAll: document.getElementById("btnResetAll"),

    quizModal: document.getElementById("quizModal"),
    modalNumberBadge: document.getElementById("modalNumberBadge"),
    modalTitle: document.getElementById("modalTitle"),
    btnCloseModal: document.getElementById("btnCloseModal"),
    modalVideo: document.getElementById("modalVideo"),
    pauseQuizOverlay: document.getElementById("pauseQuizOverlay"),
    btnRewatchClip: document.getElementById("btnRewatchClip"),

    btnPlayPause: document.getElementById("btnPlayPause"),
    btnReplayFromStart: document.getElementById("btnReplayFromStart"),
    timeDisplay: document.getElementById("timeDisplay"),
    spoilerProgressTrack: document.getElementById("spoilerProgressTrack"),
    spoilerProgressFill: document.getElementById("spoilerProgressFill"),
    spoilerProgressThumb: document.getElementById("spoilerProgressThumb"),
    guardStatusTag: document.getElementById("guardStatusTag"),
    btnFullscreen: document.getElementById("btnFullscreen"),

    quizHintStatus: document.getElementById("quizHintStatus"),
    optionsList: document.getElementById("optionsList"),
    feedbackBox: document.getElementById("feedbackBox"),
    btnRevealAnswer: document.getElementById("btnRevealAnswer"),
    btnNextRandom: document.getElementById("btnNextRandom"),

    mascotWidget: document.getElementById("mascotWidget")
  };

  // 洗牌函式（Fisher-Yates）
  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  // 初始化資料
  function initItems() {
    const shuffled = shuffleArray(TOPICS);
    state.items = shuffled.map((topic, idx) => ({
      id: idx + 1,
      topic,
      file: `video/${encodeURIComponent(topic)}.mp4`,
      revealed: false,
      answeredCorrectly: false,
      options: buildOptions(topic)
    }));
    state.correctCount = 0;
    updateStats();
    renderGrid();
  }

  // 為單一題目產生 4 個選項（1 正解 + 3 干擾項）
  function buildOptions(correctTopic) {
    const distractors = shuffleArray(
      TOPICS.filter((t) => t !== correctTopic)
    ).slice(0, 3);
    return shuffleArray([correctTopic, ...distractors]);
  }

  // 格式化時間 mm:ss
  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "--:--";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  // 合成音效（無外部音檔相依）
  function playTone(type) {
    if (!state.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!state.audioCtx) {
        state.audioCtx = new AudioCtx();
      }
      const ctx = state.audioCtx;
      if (ctx.state === "suspended") {
        ctx.resume();
      }

      const now = ctx.currentTime;
      const playNote = (freq, start, duration, wave = "sine", gainVal = 0.14) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(gainVal, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration);
      };

      if (type === "correct") {
        playNote(523.25, now, 0.16, "triangle", 0.16);
        playNote(659.25, now + 0.1, 0.18, "triangle", 0.16);
        playNote(783.99, now + 0.2, 0.28, "triangle", 0.18);
      } else if (type === "wrong") {
        playNote(240, now, 0.18, "sawtooth", 0.1);
        playNote(185, now + 0.15, 0.25, "sawtooth", 0.1);
      } else if (type === "reveal") {
        playNote(440, now, 0.14, "sine", 0.14);
        playNote(587.33, now + 0.1, 0.24, "sine", 0.16);
      }
    } catch {
      // 忽略瀏覽器音效權限限制
    }
  }

  // 更新頂部統計數據
  function updateStats() {
    const revealed = state.items.filter((item) => item.revealed).length;
    els.revealedCount.textContent = `${revealed} / ${state.items.length}`;
    els.correctCount.textContent = String(state.correctCount);
  }

  // 渲染 4x4 宮格
  function renderGrid() {
    els.videoGrid.innerHTML = "";
    state.items.forEach((item, index) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = `grid-card${item.revealed ? " is-revealed" : ""}`;
      card.setAttribute("aria-label", item.revealed ? `第 ${item.id} 題：${item.topic}` : `第 ${item.id} 題：神秘短影音`);

      const numStr = String(item.id).padStart(2, "0");
      card.innerHTML = `
        <div class="card-top">
          <span class="card-number">
            <i class="fa-solid fa-hashtag"></i>${numStr}
          </span>
          <span class="card-status-icon">
            <i class="fa-solid ${item.revealed ? "fa-circle-check" : "fa-lock"}"></i>
          </span>
        </div>
        <div class="card-center">
          <div class="card-mystery-icon">
            <i class="fa-solid ${item.revealed ? "fa-clapperboard" : "fa-circle-question"}"></i>
          </div>
          <div class="card-title">${item.revealed ? item.topic : "神秘主題"}</div>
        </div>
        <div class="card-bottom">
          <span>${item.revealed ? "已揭曉答案" : "點擊挑戰"}</span>
          <span class="card-cta">
            <i class="fa-solid fa-play"></i>
            ${item.revealed ? "完整重播" : "播放"}
          </span>
        </div>
      `;

      card.addEventListener("click", () => openQuizModal(index));
      els.videoGrid.appendChild(card);
    });
  }

  // 開啟互動猜題視窗
  function openQuizModal(index) {
    state.currentIndex = index;
    state.pauseTriggeredForCurrent = false;
    const item = state.items[index];

    const numStr = String(item.id).padStart(2, "0");
    els.modalNumberBadge.innerHTML = `<i class="fa-solid fa-hashtag"></i><span>${numStr}</span>`;
    els.modalTitle.textContent = item.revealed ? `主題揭曉：${item.topic}` : "神秘短影音挑戰";

    els.pauseQuizOverlay.hidden = true;
    els.feedbackBox.hidden = true;
    els.feedbackBox.className = "feedback-box";
    els.feedbackBox.innerHTML = "";

    updateGuardUI(item.revealed);
    renderOptions(item);

    els.quizModal.hidden = false;
    document.body.style.overflow = "hidden";

    // 載入影片
    els.modalVideo.src = item.file;
    els.modalVideo.currentTime = 0;
    els.spoilerProgressFill.style.width = "0%";
    els.spoilerProgressThumb.style.left = "0%";
    els.timeDisplay.textContent = "00:00 / --:--";

    const playPromise = els.modalVideo.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        updatePlayPauseIcon();
      });
    }
    updatePlayPauseIcon();
  }

  // 關閉視窗
  function closeQuizModal() {
    els.modalVideo.pause();
    els.modalVideo.removeAttribute("src");
    els.modalVideo.load();
    els.quizModal.hidden = true;
    document.body.style.overflow = "";
    state.currentIndex = -1;
  }

  // 更新防暴雷標籤狀態
  function updateGuardUI(unlocked) {
    if (unlocked) {
      els.guardStatusTag.className = "guard-tag unlocked";
      els.guardStatusTag.innerHTML = `<i class="fa-solid fa-lock-open"></i><span>已解鎖完整結局</span>`;
      els.btnRevealAnswer.disabled = true;
      els.btnRevealAnswer.innerHTML = `<i class="fa-solid fa-check-double"></i><span>答案已揭曉</span>`;
      els.quizHintStatus.textContent = "可自由重播完整影片";
    } else {
      els.guardStatusTag.className = "guard-tag";
      els.guardStatusTag.innerHTML = `<i class="fa-solid fa-lock"></i><span>防暴雷保護中</span>`;
      els.btnRevealAnswer.disabled = false;
      els.btnRevealAnswer.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i><span>揭曉答案並播放結尾</span>`;
      els.quizHintStatus.textContent = "請先觀看影片並猜猜主題";
    }
  }

  // 渲染 4 個選項按鈕
  function renderOptions(item) {
    els.optionsList.innerHTML = "";
    const letters = ["A", "B", "C", "D"];

    item.options.forEach((opt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn";

      if (item.revealed) {
        btn.disabled = true;
        if (opt === item.topic) {
          btn.classList.add("is-correct");
        }
      }

      btn.innerHTML = `
        <span><i class="fa-solid fa-circle-dot"></i> ${letters[idx]}. ${opt}</span>
        <span class="opt-status-icon">
          ${item.revealed && opt === item.topic ? '<i class="fa-solid fa-circle-check"></i>' : ""}
        </span>
      `;

      btn.addEventListener("click", () => handleOptionSelect(btn, opt, item));
      els.optionsList.appendChild(btn);
    });
  }

  // 處理觀眾點擊選項
  function handleOptionSelect(clickedBtn, selectedTopic, item) {
    if (item.revealed) return;

    if (selectedTopic === item.topic) {
      playTone("correct");
      if (!item.answeredCorrectly) {
        item.answeredCorrectly = true;
        state.correctCount += 1;
        updateStats();
      }
      clickedBtn.classList.add("is-correct");
      clickedBtn.querySelector(".opt-status-icon").innerHTML = `<i class="fa-solid fa-circle-check"></i>`;
      showFeedback("success", `太厲害了！答對囉！主題正是「${item.topic}」，正在為您播放影片結尾揭曉畫面！`);
      revealCurrentAnswer(true);
    } else {
      playTone("wrong");
      clickedBtn.classList.add("is-wrong");
      clickedBtn.disabled = true;
      clickedBtn.querySelector(".opt-status-icon").innerHTML = `<i class="fa-solid fa-circle-xmark"></i>`;
      showFeedback("error", `「${selectedTopic}」不是這部短影音的主題喔，再試試看其他選項！`);
    }
  }

  // 顯示作答回饋
  function showFeedback(type, message) {
    const iconMap = {
      success: "fa-circle-check",
      error: "fa-circle-exclamation",
      info: "fa-circle-info"
    };
    els.feedbackBox.className = `feedback-box ${type}`;
    els.feedbackBox.innerHTML = `<i class="fa-solid ${iconMap[type]}"></i><span>${message}</span>`;
    els.feedbackBox.hidden = false;
  }

  // 揭曉目前題目答案並接續播放結尾
  function revealCurrentAnswer(fromCorrectGuess = false) {
    if (state.currentIndex < 0) return;
    const item = state.items[state.currentIndex];
    if (!item.revealed) {
      item.revealed = true;
      if (!fromCorrectGuess) {
        playTone("reveal");
        showFeedback("info", `答案揭曉：這部短影音的主題是「${item.topic}」！`);
      }
      updateStats();
      renderGrid();
    }

    els.modalTitle.textContent = `主題揭曉：${item.topic}`;
    els.pauseQuizOverlay.hidden = true;
    updateGuardUI(true);
    renderOptions(item);

    // 若已停在結尾前或暫停中，自動繼續播放最後揭曉畫面
    const playPromise = els.modalVideo.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
    updatePlayPauseIcon();
  }

  // 更新播放／暫停按鈕圖示
  function updatePlayPauseIcon() {
    const isPaused = els.modalVideo.paused;
    els.btnPlayPause.innerHTML = `<i class="fa-solid ${isPaused ? "fa-play" : "fa-pause"}"></i>`;
  }

  // 取得目標暫停時間點
  function getStopTime(duration) {
    if (!Number.isFinite(duration) || duration <= 0) return Infinity;
    const offset = Math.max(1, Math.min(duration - 1, state.stopBeforeSeconds));
    return Math.max(1, duration - offset);
  }

  // 影片時間更新：核心防暴雷暫停邏輯
  els.modalVideo.addEventListener("timeupdate", () => {
    if (state.currentIndex < 0) return;
    const item = state.items[state.currentIndex];
    const video = els.modalVideo;
    const duration = video.duration;

    els.timeDisplay.textContent = `${formatTime(video.currentTime)} / ${formatTime(duration)}`;
    if (Number.isFinite(duration) && duration > 0) {
      const pct = Math.min(100, (video.currentTime / duration) * 100);
      els.spoilerProgressFill.style.width = `${pct}%`;
      els.spoilerProgressThumb.style.left = `${pct}%`;
    }

    if (!item.revealed && Number.isFinite(duration) && duration > 2) {
      const stopAt = getStopTime(duration);
      if (video.currentTime >= stopAt) {
        video.pause();
        video.currentTime = stopAt;
        if (!state.pauseTriggeredForCurrent) {
          state.pauseTriggeredForCurrent = true;
          els.pauseQuizOverlay.hidden = false;
          updatePlayPauseIcon();
        }
      }
    }
  });

  els.modalVideo.addEventListener("play", updatePlayPauseIcon);
  els.modalVideo.addEventListener("pause", updatePlayPauseIcon);
  els.modalVideo.addEventListener("ended", updatePlayPauseIcon);

  // 播放 / 暫停切換
  els.btnPlayPause.addEventListener("click", () => {
    if (state.currentIndex < 0) return;
    const item = state.items[state.currentIndex];
    const video = els.modalVideo;

    if (!item.revealed && Number.isFinite(video.duration)) {
      const stopAt = getStopTime(video.duration);
      if (video.currentTime >= stopAt - 0.1) {
        // 尚未揭曉且已達暫停點：引導先猜題或重看
        els.pauseQuizOverlay.hidden = false;
        return;
      }
    }

    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  });

  // 播放條點擊與拖曳進度控制（保留防暴雷上限）
  function initSeekBar() {
    const track = els.spoilerProgressTrack;
    let isSeeking = false;

    function seekFromClientX(clientX) {
      if (state.currentIndex < 0) return;
      const video = els.modalVideo;
      const duration = video.duration;
      if (!Number.isFinite(duration) || duration <= 0) return;

      const rect = track.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      let targetTime = ratio * duration;

      const item = state.items[state.currentIndex];
      if (!item.revealed) {
        const safeMax = Math.max(0, getStopTime(duration) - 0.15);
        targetTime = Math.min(targetTime, safeMax);
        state.pauseTriggeredForCurrent = false;
        els.pauseQuizOverlay.hidden = true;
      }

      video.currentTime = targetTime;
      const pct = (targetTime / duration) * 100;
      els.spoilerProgressFill.style.width = `${pct}%`;
      els.spoilerProgressThumb.style.left = `${pct}%`;
      els.timeDisplay.textContent = `${formatTime(targetTime)} / ${formatTime(duration)}`;
    }

    track.addEventListener("pointerdown", (e) => {
      isSeeking = true;
      track.classList.add("is-dragging");
      track.setPointerCapture(e.pointerId);
      seekFromClientX(e.clientX);
    });

    track.addEventListener("pointermove", (e) => {
      if (!isSeeking) return;
      seekFromClientX(e.clientX);
    });

    const stopSeek = () => {
      if (!isSeeking) return;
      isSeeking = false;
      track.classList.remove("is-dragging");
    };

    track.addEventListener("pointerup", stopSeek);
    track.addEventListener("pointercancel", stopSeek);
  }

  initSeekBar();

  // 從頭播放（防暴雷內）
  function replayClipFromStart() {
    state.pauseTriggeredForCurrent = false;
    els.pauseQuizOverlay.hidden = true;
    els.modalVideo.currentTime = 0;
    els.modalVideo.play().catch(() => {});
  }

  els.btnReplayFromStart.addEventListener("click", replayClipFromStart);
  els.btnRewatchClip.addEventListener("click", replayClipFromStart);

  // 全螢幕
  els.btnFullscreen.addEventListener("click", () => {
    const stage = els.modalVideo.parentElement;
    if (!document.fullscreenElement) {
      stage.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  // 揭曉按鈕
  els.btnRevealAnswer.addEventListener("click", () => revealCurrentAnswer(false));

  // 隨機抽題（優先抽未揭曉的）
  function pickRandomChallenge() {
    const unrevealedIndices = state.items
      .map((item, idx) => (!item.revealed ? idx : -1))
      .filter((idx) => idx !== -1);

    const pool = unrevealedIndices.length > 0
      ? unrevealedIndices
      : state.items.map((_, idx) => idx);

    if (pool.length === 0) return;
    const filtered = pool.filter((idx) => idx !== state.currentIndex);
    const finalPool = filtered.length > 0 ? filtered : pool;
    const chosen = finalPool[Math.floor(Math.random() * finalPool.length)];
    openQuizModal(chosen);
  }

  els.btnRandom.addEventListener("click", pickRandomChallenge);
  els.btnNextRandom.addEventListener("click", pickRandomChallenge);

  // 結尾前幾秒暫停設定
  els.stopBeforeInput.addEventListener("change", () => {
    const val = parseFloat(els.stopBeforeInput.value);
    state.stopBeforeSeconds = Number.isFinite(val) ? Math.max(1, Math.min(30, val)) : 5;
    els.stopBeforeInput.value = String(state.stopBeforeSeconds);
  });

  // 音效開關
  els.btnSoundToggle.addEventListener("click", () => {
    state.soundEnabled = !state.soundEnabled;
    els.btnSoundToggle.innerHTML = state.soundEnabled
      ? `<i class="fa-solid fa-volume-high"></i><span class="btn-label-hide-sm">音效開</span>`
      : `<i class="fa-solid fa-volume-xmark"></i><span class="btn-label-hide-sm">靜音</span>`;
  });

  // 全部揭曉
  els.btnRevealAll.addEventListener("click", () => {
    state.items.forEach((item) => {
      item.revealed = true;
    });
    updateStats();
    renderGrid();
  });

  // 重置盲盒（重新洗牌並隱藏答案）
  els.btnResetAll.addEventListener("click", () => {
    initItems();
  });

  // 關閉 Modal
  els.btnCloseModal.addEventListener("click", closeQuizModal);
  els.quizModal.addEventListener("click", (e) => {
    if (e.target === els.quizModal) {
      closeQuizModal();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !els.quizModal.hidden) {
      closeQuizModal();
    }
  });

  // 吉祥物自由拖曳功能（滑鼠 + 觸控）
  function initDraggableMascot() {
    const mascot = els.mascotWidget;
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    function clampPosition(left, top) {
      const rect = mascot.getBoundingClientRect();
      const maxLeft = Math.max(0, window.innerWidth - rect.width);
      const maxTop = Math.max(0, window.innerHeight - rect.height);
      return {
        left: Math.min(Math.max(0, left), maxLeft),
        top: Math.min(Math.max(0, top), maxTop)
      };
    }

    mascot.addEventListener("pointerdown", (e) => {
      isDragging = true;
      mascot.setPointerCapture(e.pointerId);
      const rect = mascot.getBoundingClientRect();

      // 切換為 left / top 定位以便自由移動到任何位置
      mascot.style.left = `${rect.left}px`;
      mascot.style.top = `${rect.top}px`;
      mascot.style.bottom = "auto";
      mascot.style.right = "auto";

      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
    });

    mascot.addEventListener("pointermove", (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const pos = clampPosition(origLeft + dx, origTop + dy);
      mascot.style.left = `${pos.left}px`;
      mascot.style.top = `${pos.top}px`;
    });

    const stopDrag = () => {
      isDragging = false;
    };

    mascot.addEventListener("pointerup", stopDrag);
    mascot.addEventListener("pointercancel", stopDrag);

    // 視窗縮放時確保吉祥物不會跑出可視範圍外
    window.addEventListener("resize", () => {
      if (mascot.style.top && mascot.style.top !== "auto") {
        const currentLeft = parseFloat(mascot.style.left) || 0;
        const currentTop = parseFloat(mascot.style.top) || 0;
        const pos = clampPosition(currentLeft, currentTop);
        mascot.style.left = `${pos.left}px`;
        mascot.style.top = `${pos.top}px`;
      }
    });
  }

  // 選修課成員資料與三句專屬媒體識讀標語（由左而右）
  const MEMBERS = [
    {
      name: "林政傑",
      quotes: [
        "別只看見舞臺上的成功者，沒被看見的失敗數據才是真相的另一半。",
        "世界不是只有非黑即白，多給自己一點思考的灰度空間。",
        "轉傳之前先停三秒，別讓自己成為謠言鏈的下一站。"
      ]
    },
    {
      name: "林奕廷",
      quotes: [
        "轉發前先做查證，是數位時代公民最基本的溫柔與責任。",
        "當有人急著幫你找一個『共同敵人』，更要冷靜看清背後的動機。",
        "保持懷疑不是挑剔，而是不讓大腦輕易被情緒牽著走。"
      ]
    },
    {
      name: "林建榕",
      quotes: [
        "越是製造恐慌的標題，越可能藏著不想讓你冷靜思考的企圖。",
        "恐懼會放大危機，但事實查核能帶你找回理性的方向。",
        "不被聳動字眼嚇唬，才是對抗假訊息的第一道防線。"
      ]
    },
    {
      name: "黃子賢",
      quotes: [
        "螢幕上完美的人設，往往只是演算法最想讓你看到的劇本。",
        "引述來源不清的『專家說』，往往只是為了增加可信度的煙霧彈。",
        "別讓片段截圖決定你的立場，還原前後脈絡才能看見全貌。"
      ]
    },
    {
      name: "盧錦旋",
      quotes: [
        "演算法餵給你喜歡的內容，但獨立思考要靠自己去尋找不同觀點。",
        "每一個點擊都是投票，別讓情緒化的標題綁架你的注意力。",
        "看清鏡頭外的製作意圖，就能在資訊洪流中站穩腳步。"
      ]
    },
    {
      name: "葉旭恩",
      quotes: [
        "大家都說對的事，不代表就不需要再次求證。",
        "小心那些故意轉移焦點的『紅鯡魚』，別被帶偏了討論核心。",
        "多數人的掌聲很響亮，但事實永遠只站在證據這一邊。"
      ]
    }
  ];

  // 選修課成員合照熱區 + 下方低調標語彩蛋輪播
  function initMemberHotspots() {
    const container = document.getElementById("membersHotspots");
    const sloganText = document.getElementById("sloganText");
    if (!container || !sloganText) return;

    const hotspots = Array.from(container.querySelectorAll(".member-hotspot"));
    let memberIdx = 0;
    let quoteIdx = 0;
    let lockedMember = null;
    let timerId = null;

    function renderSlogan() {
      const quote = MEMBERS[memberIdx].quotes[quoteIdx];
      sloganText.classList.add("is-fading");
      setTimeout(() => {
        sloganText.textContent = quote;
        sloganText.classList.remove("is-fading");
      }, 200);
    }

    function stepNext() {
      if (lockedMember !== null) {
        memberIdx = lockedMember;
        quoteIdx = (quoteIdx + 1) % MEMBERS[memberIdx].quotes.length;
      } else {
        quoteIdx += 1;
        if (quoteIdx >= MEMBERS[memberIdx].quotes.length) {
          quoteIdx = 0;
          memberIdx = (memberIdx + 1) % MEMBERS.length;
        }
      }
      renderSlogan();
    }

    function resetAutoTimer() {
      if (timerId) clearInterval(timerId);
      timerId = setInterval(stepNext, 4500);
    }

    // 點擊人物：低調切換為該同學的 3 句彩蛋標語
    hotspots.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const clickedIdx = Number(btn.dataset.member);
        if (lockedMember === clickedIdx) {
          quoteIdx = (quoteIdx + 1) % MEMBERS[clickedIdx].quotes.length;
        } else {
          lockedMember = clickedIdx;
          memberIdx = clickedIdx;
          quoteIdx = 0;
        }
        renderSlogan();
        resetAutoTimer();
      });
    });

    // 點擊頁面其他地方恢復全員輪播
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".header-members") && lockedMember !== null) {
        lockedMember = null;
      }
    });

    renderSlogan();
    resetAutoTimer();
  }

  // 啟動應用
  initItems();
  initDraggableMascot();
  initMemberHotspots();
})();
