// FocusFlow Application Logic

// --- 0. Lucide Safe Icon Loader ---
function safeCreateIcons() {
    if (typeof lucide !== 'undefined' && lucide && lucide.createIcons) {
        try {
            lucide.createIcons();
        } catch (e) {
            console.error("Lucide icon generation error:", e);
        }
    } else {
        console.warn("Lucide library is not loaded. Icons will not render but functionality remains.");
    }
}

function updateButtonIcon(parentEl, newIconName, iconId = null) {
    if (!parentEl) return;
    const oldIcon = parentEl.querySelector('i') || parentEl.querySelector('svg');
    if (oldIcon) {
        const freshIcon = document.createElement('i');
        if (iconId) freshIcon.id = iconId;
        freshIcon.setAttribute('data-lucide', newIconName);
        oldIcon.parentNode.replaceChild(freshIcon, oldIcon);
        safeCreateIcons();
    }
}

// --- 1. Global State & DOM Elements ---
const STATE = {
    timer: {
        mode: 'pomodoro', // 'pomodoro', 'shortBreak', 'longBreak'
        duration: 25 * 60, // in seconds
        timeLeft: 25 * 60,
        isRunning: false,
        intervalId: null,
        lastTick: null
    },
    todo: {
        items: [] // { id, text, completed }
    },
    stats: {
        completedSessions: 0,
        totalFocusTime: 0 // in minutes
    },
    theme: 'dark'
};

// DOM elements
const elTimerDigits = document.getElementById('timer-digits');
const elTimerStatus = document.getElementById('timer-status');
const elStartPauseBtn = document.getElementById('start-pause-btn');
const elStartPauseText = document.getElementById('start-pause-text');
const elResetBtn = document.getElementById('reset-btn');
const elSkipBtn = document.getElementById('skip-btn');
const elTimerProgress = document.getElementById('timer-progress');
const elCompletedSessions = document.getElementById('completed-sessions');
const elTotalFocusTime = document.getElementById('total-focus-time');
const elLiveClock = document.getElementById('live-clock');
const elThemeBtn = document.getElementById('theme-btn');
const elTodoInput = document.getElementById('new-todo-input');
const elAddTodoBtn = document.getElementById('add-todo-btn');
const elTodoList = document.getElementById('todo-list');
const elTodoEmptyState = document.getElementById('todo-empty-state');
const elToast = document.getElementById('toast');
const elToastMsg = document.getElementById('toast-message');

// Mode settings
const MODE_SETTINGS = {
    pomodoro: { time: 25 * 60, label: '집중하는 시간', color: '#6366f1' },
    shortBreak: { time: 5 * 60, label: '짧은 휴식', color: '#a855f7' },
    longBreak: { time: 15 * 60, label: '긴 휴식', color: '#06b6d4' }
};

// SVG stroke-dasharray value for 120px radius
const PROGRESS_CIRCUMFERENCE = 754;

// --- 2. Initialize App ---
document.addEventListener('DOMContentLoaded', () => {
    // Initialize Lucide Icons
    safeCreateIcons();

    // Clock
    updateClock();
    setInterval(updateClock, 1000);

    // Load Local Storage
    loadData();

    // Tabs
    initTabs();

    // Setup Event Listeners
    initEventListeners();

    // Reset Progress Bar
    setProgressBar(1);

    // Request Notification permission
    if (Notification.permission === 'default') {
        Notification.requestPermission();
    }
});

// --- 3. UI Helpers & Clock & Toast ---
function updateClock() {
    const now = new Date();
    elLiveClock.textContent = now.toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
    });
}

function showToast(message) {
    elToastMsg.textContent = message;
    elToast.classList.add('show');
    setTimeout(() => {
        elToast.classList.remove('show');
    }, 3000);
}

// Notification Sound (Aesthetic synth beep)
function playBeep(frequency = 587.33, duration = 0.5) { // D5 note
    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
        
        gain.gain.setValueAtTime(0, audioCtx.currentTime);
        gain.gain.linearRampToValueAtTime(0.15, audioCtx.currentTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
        
        osc.start();
        osc.stop(audioCtx.currentTime + duration);
    } catch (e) {
        console.warn("Notification audio play failed:", e);
    }
}

// System Notification
function sendNotification(title, body) {
    if (Notification.permission === 'granted') {
        new Notification(title, { body, icon: 'https://cdn-icons-png.flaticon.com/512/3239/3239147.png' });
    }
}

// --- 4. Navigation & Themes ---
function initTabs() {
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            const targetTab = btn.getAttribute('data-tab');
            document.getElementById(`tab-${targetTab}`).classList.add('active');
        });
    });
}

function initEventListeners() {
    // Mode Buttons
    const modeBtns = document.querySelectorAll('.mode-btn');
    modeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (STATE.timer.isRunning) {
                if (!confirm('타이머가 진행 중입니다. 모드를 변경하시겠습니까?')) return;
            }
            modeBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            setMode(btn.getAttribute('data-mode'));
        });
    });

    // Timer Controls
    elStartPauseBtn.addEventListener('click', toggleTimer);
    elResetBtn.addEventListener('click', resetTimer);
    elSkipBtn.addEventListener('click', skipTimer);

    // Theme Toggle
    elThemeBtn.addEventListener('click', toggleTheme);

    // Todo Events
    elAddTodoBtn.addEventListener('click', handleAddTodo);
    elTodoInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleAddTodo();
    });

    // Sound Mixer UI Events
    initSoundMixerEvents();
}

function toggleTheme() {
    STATE.theme = STATE.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', STATE.theme);
    
    // Update theme icon
    updateButtonIcon(elThemeBtn, STATE.theme === 'light' ? 'sun' : 'moon');
    
    localStorage.setItem('theme', STATE.theme);
    showToast(`테마가 ${STATE.theme === 'dark' ? '다크' : '라이트'} 모드로 전환되었습니다.`);
}

// --- 5. Pomodoro Timer Logic ---
function setMode(mode) {
    pauseTimer();
    STATE.timer.mode = mode;
    STATE.timer.duration = MODE_SETTINGS[mode].time;
    STATE.timer.timeLeft = STATE.timer.duration;
    
    // Update colors based on mode
    const modeColor = MODE_SETTINGS[mode].color;
    elTimerProgress.style.stroke = modeColor;
    document.documentElement.style.setProperty('--primary-glow', modeColor);
    
    updateTimerDisplay();
    setProgressBar(1);
    
    elTimerStatus.textContent = MODE_SETTINGS[mode].label;
}

function updateTimerDisplay() {
    const mins = Math.floor(STATE.timer.timeLeft / 60);
    const secs = STATE.timer.timeLeft % 60;
    const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    elTimerDigits.textContent = formatted;
    
    // Also update browser document title
    const modeLabel = STATE.timer.mode === 'pomodoro' ? '집중' : '휴식';
    document.title = `(${formatted}) ${modeLabel} - FocusFlow`;
}

function setProgressBar(fraction) {
    const offset = PROGRESS_CIRCUMFERENCE - (fraction * PROGRESS_CIRCUMFERENCE);
    elTimerProgress.style.strokeDashoffset = offset;
}

function toggleTimer() {
    if (STATE.timer.isRunning) {
        pauseTimer();
    } else {
        startTimer();
    }
}

function startTimer() {
    if (STATE.timer.isRunning) return;
    
    STATE.timer.isRunning = true;
    STATE.timer.lastTick = Date.now();
    elStartPauseText.textContent = '일시 정지';
    updateButtonIcon(elStartPauseBtn, 'pause', 'play-icon');
    
    elTimerStatus.textContent = STATE.timer.mode === 'pomodoro' ? '집중하는 중...' : '휴식하는 중...';
    
    // Preciser timing using Timestamp differences to prevent drift
    STATE.timer.intervalId = setInterval(() => {
        const now = Date.now();
        const delta = Math.floor((now - STATE.timer.lastTick) / 1000);
        
        if (delta >= 1) {
            STATE.timer.timeLeft -= delta;
            STATE.timer.lastTick = now - ((now - STATE.timer.lastTick) % 1000); // keep remainder
            
            if (STATE.timer.timeLeft <= 0) {
                STATE.timer.timeLeft = 0;
                timerCompleted();
            }
            
            updateTimerDisplay();
            setProgressBar(STATE.timer.timeLeft / STATE.timer.duration);
        }
    }, 100);
}

function pauseTimer() {
    if (!STATE.timer.isRunning) return;
    
    STATE.timer.isRunning = false;
    clearInterval(STATE.timer.intervalId);
    STATE.timer.intervalId = null;
    
    elStartPauseText.textContent = '시작';
    updateButtonIcon(elStartPauseBtn, 'play', 'play-icon');
    
    elTimerStatus.textContent = '일시 정지됨';
}

function resetTimer() {
    pauseTimer();
    STATE.timer.timeLeft = STATE.timer.duration;
    updateTimerDisplay();
    setProgressBar(1);
    elTimerStatus.textContent = MODE_SETTINGS[STATE.timer.mode].label;
}

function skipTimer() {
    if (confirm('현재 세션을 건너뛰겠습니까?')) {
        timerCompleted(true);
    }
}

function timerCompleted(isSkipped = false) {
    pauseTimer();
    playBeep(440, 0.3); // A4 beep
    setTimeout(() => playBeep(554.37, 0.4), 250); // C#5 beep
    setTimeout(() => playBeep(659.25, 0.6), 500); // E5 beep
    
    if (!isSkipped) {
        if (STATE.timer.mode === 'pomodoro') {
            STATE.stats.completedSessions++;
            STATE.stats.totalFocusTime += Math.floor(STATE.timer.duration / 60);
            
            elCompletedSessions.textContent = STATE.stats.completedSessions;
            elTotalFocusTime.textContent = `${STATE.stats.totalFocusTime}분`;
            
            saveData();
            showToast('수고하셨습니다! 집중 세션이 완료되었습니다.');
            sendNotification('집중 완료!', '훌륭합니다! 잠시 휴식을 취하세요.');
            
            // Auto transition to break
            setMode('shortBreak');
        } else {
            showToast('휴식이 끝났습니다. 다시 집중해볼까요?');
            sendNotification('휴식 종료!', '새로운 집중 세션을 시작할 준비를 하세요.');
            setMode('pomodoro');
        }
    } else {
        // Just rotate mode
        if (STATE.timer.mode === 'pomodoro') {
            setMode('shortBreak');
        } else {
            setMode('pomodoro');
        }
    }
}

// --- 6. Task / Todo List Manager ---
function handleAddTodo() {
    const text = elTodoInput.value.trim();
    if (!text) return;

    const newItem = {
        id: Date.now().toString(),
        text: text,
        completed: false
    };

    STATE.todo.items.push(newItem);
    elTodoInput.value = '';
    
    renderTodos();
    saveData();
    showToast('할 일이 추가되었습니다.');
}

function toggleTodo(id) {
    const item = STATE.todo.items.find(t => t.id === id);
    if (!item) return;

    item.completed = !item.completed;
    
    if (item.completed) {
        playBeep(783.99, 0.15); // G5 quick happy tone
        triggerTaskConfetti(id);
    }
    
    renderTodos();
    saveData();
}

function deleteTodo(id) {
    STATE.todo.items = STATE.todo.items.filter(t => t.id !== id);
    renderTodos();
    saveData();
    showToast('할 일이 삭제되었습니다.');
}

function triggerTaskConfetti(todoId) {
    const itemEl = document.querySelector(`[data-id="${todoId}"]`);
    if (!itemEl) return;

    const checkbox = itemEl.querySelector('.todo-checkbox');
    const rect = checkbox.getBoundingClientRect();
    
    // Generate simple sparkle elements floating outwards
    for (let i = 0; i < 15; i++) {
        const sparkle = document.createElement('div');
        sparkle.style.position = 'fixed';
        sparkle.style.top = `${rect.top + rect.height/2}px`;
        sparkle.style.left = `${rect.left + rect.width/2}px`;
        sparkle.style.width = `${Math.random() * 6 + 4}px`;
        sparkle.style.height = sparkle.style.width;
        sparkle.style.borderRadius = '50%';
        
        const colors = ['#10b981', '#06b6d4', '#a855f7', '#6366f1', '#fbbf24'];
        sparkle.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        sparkle.style.pointerEvents = 'none';
        sparkle.style.zIndex = '9999';
        
        const angle = Math.random() * Math.PI * 2;
        const velocity = Math.random() * 4 + 2;
        const vx = Math.cos(angle) * velocity;
        const vy = Math.sin(angle) * velocity - 2; // slight upward drift
        
        document.body.appendChild(sparkle);
        
        let x = 0, y = 0;
        let opacity = 1;
        
        const animate = () => {
            x += vx;
            y += vy + 0.1; // gravity effect
            opacity -= 0.04;
            
            sparkle.style.transform = `translate(${x}px, ${y}px)`;
            sparkle.style.opacity = opacity;
            
            if (opacity > 0) {
                requestAnimationFrame(animate);
            } else {
                sparkle.remove();
            }
        };
        requestAnimationFrame(animate);
    }
}

function renderTodos() {
    elTodoList.innerHTML = '';
    
    if (STATE.todo.items.length === 0) {
        elTodoEmptyState.style.display = 'flex';
        return;
    }
    
    elTodoEmptyState.style.display = 'none';
    
    STATE.todo.items.forEach(item => {
        const li = document.createElement('li');
        li.className = `todo-item ${item.completed ? 'completed' : ''}`;
        li.setAttribute('data-id', item.id);
        
        li.innerHTML = `
            <div class="todo-content-box">
                <div class="todo-checkbox">
                    <i data-lucide="check" style="width: 14px; height: 14px;"></i>
                </div>
                <span class="todo-text">${escapeHtml(item.text)}</span>
            </div>
            <button class="todo-delete-btn" aria-label="삭제">
                <i data-lucide="trash-2" style="width: 16px; height: 16px;"></i>
            </button>
        `;
        
        // Toggle Completion Handler
        li.querySelector('.todo-content-box').addEventListener('click', () => {
            toggleTodo(item.id);
        });
        
        // Delete Handler
        li.querySelector('.todo-delete-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            deleteTodo(item.id);
        });
        
        elTodoList.appendChild(li);
    });
    
    safeCreateIcons();
}

function escapeHtml(text) {
    return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// --- 7. High Fidelity Sound Mixer Engine (Web Audio API) ---
class ASMRMixer {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.nodes = {}; // playing buffer source nodes
        this.buffers = {}; // cached decoded audio buffers
        this.initialized = false;
        
        // High fidelity MP3 URLs (local folder for offline support)
        this.urls = {
            rain: './sounds/rain.mp3',
            fire: './sounds/campfire.mp3',
            forest: './sounds/forest.mp3',
            river: './sounds/river.mp3'
        };
    }

    init() {
        if (this.initialized) return;

        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.setValueAtTime(0.8, this.ctx.currentTime);
            this.masterGain.connect(this.ctx.destination);
            
            this.initialized = true;
            console.log("Web Audio API ASMR system initialized.");
        } catch (e) {
            console.error("Failed to initialize sound mixer:", e);
            showToast("사운드 시스템 시작 실패: 브라우저가 오디오 합성을 차단했거나 지원하지 않습니다.");
        }
    }

    async loadSound(type) {
        if (this.buffers[type]) return this.buffers[type];

        const response = await fetch(this.urls[type]);
        const arrayBuffer = await response.arrayBuffer();
        const audioBuffer = await this.ctx.decodeAudioData(arrayBuffer);
        
        this.buffers[type] = audioBuffer;
        return audioBuffer;
    }

    async startSoundNode(type, gainVal) {
        try {
            // Load and decode if not cached
            const buffer = await this.loadSound(type);
            
            if (!this.initialized || !this.ctx) return; // check if mixer was shut down during fetch

            const source = this.ctx.createBufferSource();
            source.buffer = buffer;
            source.loop = true;

            const soundGain = this.ctx.createGain();
            soundGain.gain.setValueAtTime(gainVal, this.ctx.currentTime);

            source.connect(soundGain);
            soundGain.connect(this.masterGain);

            source.start(0);

            this.nodes[type] = { source, soundGain };
            
            updateSoundCardUI(type, 'playing');
        } catch (e) {
            console.error(`Failed to play sound ${type}:`, e);
            showToast(`소리 파일을 불러오지 못했습니다: ${type}`);
            updateSoundCardUI(type, 'stopped');
        }
    }

    toggleSound(type, isPlaying, gainVal) {
        if (!this.initialized) return;

        if (isPlaying) {
            this.stopSound(type);
            updateSoundCardUI(type, 'loading');
            this.startSoundNode(type, gainVal);
        } else {
            this.stopSound(type);
            updateSoundCardUI(type, 'stopped');
        }
    }

    stopSound(type) {
        const nodeGroup = this.nodes[type];
        if (!nodeGroup) return;

        try {
            if (nodeGroup.source) nodeGroup.source.stop();
        } catch(e) {}

        delete this.nodes[type];
    }

    setVolume(type, gainVal) {
        const nodeGroup = this.nodes[type];
        if (nodeGroup && nodeGroup.soundGain) {
            nodeGroup.soundGain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
        }
    }

    shutdown() {
        if (!this.initialized) return;
        ['rain', 'fire', 'forest', 'river'].forEach(type => this.stopSound(type));
        if (this.ctx) {
            this.ctx.close();
        }
        this.ctx = null;
        this.initialized = false;
    }
}

// Instantiate Sound Mixer
const soundMixer = new ASMRMixer();
let isMasterAudioEnabled = false;

function updateSoundCardUI(type, state) {
    const card = document.getElementById(`card-${type}`);
    if (!card) return;
    const btn = card.querySelector('.sound-toggle-btn');
    
    if (state === 'loading') {
        card.classList.remove('playing');
        card.classList.add('loading');
        updateButtonIcon(btn, 'loader');
    } else if (state === 'playing') {
        card.classList.remove('loading');
        card.classList.add('playing');
        updateButtonIcon(btn, 'square');
    } else if (state === 'stopped') {
        card.classList.remove('loading');
        card.classList.remove('playing');
        updateButtonIcon(btn, 'play');
    }
}

function initSoundMixerEvents() {
    const masterBtn = document.getElementById('audio-master-toggle');
    const masterText = document.getElementById('master-audio-text');

    masterBtn.addEventListener('click', () => {
        if (!isMasterAudioEnabled) {
            // Initialize audio context inside user click event (browser requirement)
            soundMixer.init();
            if (soundMixer.initialized) {
                isMasterAudioEnabled = true;
                masterBtn.classList.add('enabled');
                updateButtonIcon(masterBtn, 'volume-2', 'master-audio-icon');
                masterText.textContent = '사운드 시스템 활성화됨';
                showToast('사운드 엔진이 시작되었습니다. 채널을 조절하세요.');

                // Enable sound inputs
                document.querySelectorAll('.sound-slider').forEach(s => s.disabled = false);
            }
        } else {
            // Shutdown sound system
            soundMixer.shutdown();
            isMasterAudioEnabled = false;
            masterBtn.classList.remove('enabled');
            updateButtonIcon(masterBtn, 'volume-x', 'master-audio-icon');
            masterText.textContent = '사운드 시스템 비활성화됨';
            showToast('사운드 엔진이 종료되었습니다.');

            // Reset sound card playing states and disable sliders
            document.querySelectorAll('.sound-card').forEach(card => {
                const soundType = card.id.replace('card-', '');
                updateSoundCardUI(soundType, 'stopped');
            });
            document.querySelectorAll('.sound-slider').forEach(s => {
                s.disabled = true;
            });
        }
    });

    // Sound toggle buttons
    const toggles = document.querySelectorAll('.sound-toggle-btn');
    toggles.forEach(btn => {
        btn.addEventListener('click', () => {
            if (!isMasterAudioEnabled) {
                showToast('사운드 시스템 활성화 버튼을 먼저 클릭해 주세요!');
                return;
            }

            const soundType = btn.getAttribute('data-sound');
            const card = document.getElementById(`card-${soundType}`);
            const slider = card.querySelector('.sound-slider');
            const isPlaying = !card.classList.contains('playing') && !card.classList.contains('loading');

            soundMixer.toggleSound(soundType, isPlaying, parseFloat(slider.value));
        });
    });

    // Volume sliders
    const sliders = document.querySelectorAll('.sound-slider');
    sliders.forEach(slider => {
        slider.addEventListener('input', (e) => {
            const soundType = e.target.getAttribute('data-sound');
            soundMixer.setVolume(soundType, parseFloat(e.target.value));
        });
    });
}

// --- 8. Data Storage Helpers ---
function loadData() {
    // Load statistics
    const statsStr = localStorage.getItem('focusflow_stats');
    if (statsStr) {
        try {
            const stats = JSON.parse(statsStr);
            STATE.stats.completedSessions = stats.completedSessions || 0;
            STATE.stats.totalFocusTime = stats.totalFocusTime || 0;
        } catch (e) {
            console.error("Error reading statistics from localStorage", e);
        }
    }
    elCompletedSessions.textContent = STATE.stats.completedSessions;
    elTotalFocusTime.textContent = `${STATE.stats.totalFocusTime}분`;

    // Load todo items
    const todoStr = localStorage.getItem('focusflow_todos');
    if (todoStr) {
        try {
            STATE.todo.items = JSON.parse(todoStr) || [];
        } catch (e) {
            console.error("Error reading todos from localStorage", e);
        }
    }
    renderTodos();

    // Load theme
    const theme = localStorage.getItem('theme') || 'dark';
    STATE.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    updateButtonIcon(elThemeBtn, theme === 'light' ? 'sun' : 'moon');
}

function saveData() {
    localStorage.setItem('focusflow_stats', JSON.stringify(STATE.stats));
    localStorage.setItem('focusflow_todos', JSON.stringify(STATE.todo.items));
}
