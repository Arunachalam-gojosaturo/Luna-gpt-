/* ============================================================
   LUNA AI OS — FRONTEND APPLICATION LOGIC
   ============================================================ */

let state = {
  activePage: 'chat',
  activeProvider: 'auto',
  activeModel: 'auto',
  chats: [],
  currentChatId: null,
  providers: {},
  keys: {},
  memories: [],
  artifacts: [],
  files: [],
  isStreaming: false,
  micOn: false,
  recognition: null
};

// All 18 Providers Metadata (including NVIDIA NIM API)
const PROVIDER_METADATA = [
  { id: 'nvidia', name: 'NVIDIA NIM API', placeholder: 'nvapi-...' },
  { id: 'gemini', name: 'Google Gemini API', placeholder: 'AIzaSy...' },
  { id: 'groq', name: 'Groq', placeholder: 'gsk_...' },
  { id: 'huggingface', name: 'Hugging Face', placeholder: 'hf_...' },
  { id: 'openrouter', name: 'OpenRouter', placeholder: 'sk-or-v1-...' },
  { id: 'together', name: 'Together AI', placeholder: '...' },
  { id: 'cohere', name: 'Cohere', placeholder: '...' },
  { id: 'mistral', name: 'Mistral AI', placeholder: '...' },
  { id: 'anthropic', name: 'Anthropic', placeholder: 'sk-ant-api03-...' },
  { id: 'openai', name: 'OpenAI', placeholder: 'sk-proj-...' },
  { id: 'deepseek', name: 'DeepSeek', placeholder: 'sk-...' },
  { id: 'cerebras', name: 'Cerebras', placeholder: 'csk-...' },
  { id: 'sambanova', name: 'SambaNova Systems', placeholder: '...' },
  { id: 'replicate', name: 'Replicate', placeholder: 'r8_...' },
  { id: 'ai21', name: 'AI21 Labs', placeholder: '...' },
  { id: 'stability', name: 'Stability AI', placeholder: 'sk-...' },
  { id: 'voyage', name: 'Voyage AI', placeholder: 'pa-...' },
  { id: 'perplexity', name: 'Perplexity AI', placeholder: 'pplx-...' }
];

/* ------------------------------------------------------------
   INITIALIZATION
   ------------------------------------------------------------ */
document.addEventListener('DOMContentLoaded', () => {
  marked.setOptions({ breaks: true });
  initResizer();
  loadProviders();
  loadSettings();
  loadChats();
  loadMemories();
  loadArtifacts();
  loadFiles();
  initVoice();
});

/* ------------------------------------------------------------
   NAVIGATION & UI CONTROLS
   ------------------------------------------------------------ */
const pageTitles = {
  chat: 'Chat',
  home: 'Home',
  canvas: 'Canvas',
  research: 'Research',
  artifacts: 'Artifacts',
  memory: 'Memory',
  files: 'Files',
  terminal: 'Terminal',
  browser: 'Browser',
  settings: 'Settings & API Keys'
};

function goPage(name) {
  state.activePage = name;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const pageEl = document.getElementById('page-' + name);
  if (pageEl) pageEl.classList.add('active');

  document.querySelectorAll('.nav-item[data-page]').forEach(n => {
    n.classList.toggle('active', n.dataset.page === name);
  });

  document.getElementById('pageTitle').textContent = pageTitles[name] || 'Luna AI';
  document.getElementById('sidebar').classList.remove('mobile-open');

  if (name === 'settings') renderApiKeysSettings();
}

function toggleMobileSidebar() {
  document.getElementById('sidebar').classList.toggle('mobile-open');
}

function toggleRightPanel() {
  const rp = document.getElementById('right-panel');
  rp.classList.toggle('closed');
}

function showToast(msg) {
  const wrap = document.getElementById('toast-wrap');
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" style="color:var(--accent)"><path d="M9 12L11 14L15 9" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/></svg>${msg}`;
  wrap.appendChild(t);
  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transition = 'opacity .3s';
    setTimeout(() => t.remove(), 300);
  }, 2600);
}

/* ------------------------------------------------------------
   COMMAND PALETTE (Cmd+K)
   ------------------------------------------------------------ */
function openCmdK() {
  document.getElementById('cmdkOverlay').classList.add('show');
  document.getElementById('cmdkInput').focus();
}
function closeCmdK() {
  document.getElementById('cmdkOverlay').classList.remove('show');
}
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openCmdK();
  }
  if (e.key === 'Escape') closeCmdK();
});

/* ------------------------------------------------------------
   PROVIDERS & MODEL SELECTOR
   ------------------------------------------------------------ */
async function loadProviders() {
  try {
    const res = await fetch('/api/providers');
    const data = await res.json();
    state.providers = data.providers;
    renderModelMenu();
  } catch (err) {
    console.error('Error loading providers:', err);
  }
}

function toggleModelMenu() {
  const menu = document.getElementById('modelMenu');
  const btn = document.getElementById('modelSelectBtn');
  if (menu.classList.contains('show')) {
    menu.classList.remove('show');
  } else {
    renderModelMenu();
    const r = btn.getBoundingClientRect();
    menu.style.top = (r.bottom + 8) + 'px';
    menu.style.left = r.left + 'px';
    const availableSpace = window.innerHeight - r.bottom - 24;
    menu.style.maxHeight = Math.max(240, Math.min(460, availableSpace)) + 'px';
    menu.classList.add('show');
  }
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('#modelSelectBtn') && !e.target.closest('#modelMenu') && !e.target.closest('#pluginPlusBtn') && !e.target.closest('#pluginMenu')) {
    document.querySelectorAll('.menu-pop').forEach(m => m.classList.remove('show'));
  }
});

function renderModelMenu() {
  const menu = document.getElementById('modelMenu');
  let html = `<div class="menu-item ${state.activeProvider === 'auto' ? 'active' : ''}" onclick="selectModel('auto', 'auto', 'Auto Router (Smart Engine)')">
    Auto Router (Smart Engine) <span class="mi-sub">Default</span>
  </div><div class="menu-sep"></div>`;

  for (const [key, provider] of Object.entries(state.providers)) {
    html += `<div class="menu-section-label">${provider.name} ${provider.hasKey ? '✓' : ''}</div>`;
    for (const m of provider.models) {
      const isSel = state.activeProvider === key && state.activeModel === m.id;
      html += `<div class="menu-item ${isSel ? 'active' : ''}" onclick="selectModel('${key}', '${m.id}', '${m.name}')">
        ${m.name} ${provider.hasKey ? '<span class="mi-sub" style="color:var(--accent)">Key Active</span>' : '<span class="mi-sub">Free / Demo</span>'}
      </div>`;
    }
  }

  menu.innerHTML = html;
}

function selectModel(provider, modelId, label) {
  state.activeProvider = provider;
  state.activeModel = modelId;
  document.getElementById('currentModelLabel').textContent = label;
  document.querySelectorAll('.menu-pop').forEach(m => m.classList.remove('show'));
  showToast(`Switched model to ${label}`);
}

/* ------------------------------------------------------------
   SETTINGS & API KEYS MANAGER (ALL 18 PROVIDERS)
   ------------------------------------------------------------ */
async function loadSettings() {
  try {
    const res = await fetch('/api/settings');
    const data = await res.json();
    state.keys = data.keys;
    if (document.getElementById('page-settings').classList.contains('active')) {
      renderApiKeysSettings();
    }
  } catch (err) {
    console.error('Error loading settings:', err);
  }
}

function renderApiKeysSettings() {
  const container = document.getElementById('keysContainer');
  if (!container) return;

  container.innerHTML = PROVIDER_METADATA.map(p => {
    const maskedVal = state.keys[p.id] || '';
    const hasKey = Boolean(maskedVal && maskedVal.trim().length > 0);
    const placeholderText = hasKey ? `Saved: ${maskedVal}` : p.placeholder;

    return `
      <div class="key-card">
        <div class="key-header">
          <div class="key-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="3" y="11" width="18" height="11" rx="2" stroke="currentColor" stroke-width="2"/><path d="M7 11V7a5 5 0 0110 0v4" stroke="currentColor" stroke-width="2"/></svg>
            ${p.name}
          </div>
          <span class="key-status ${hasKey ? 'active' : 'inactive'}">
            ${hasKey ? 'Key Configured ✓' : 'Not Set'}
          </span>
        </div>
        <div class="key-input-wrap">
          <input type="password" id="key_input_${p.id}" class="key-input" placeholder="${placeholderText}" value="">
          <button class="key-save-btn" onclick="saveApiKey('${p.id}')">Save Key</button>
          ${hasKey ? `<button class="key-save-btn" style="background:var(--card); border:1px solid var(--border-strong); color:var(--danger);" onclick="clearApiKey('${p.id}')">Remove</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

async function saveApiKey(providerId) {
  const input = document.getElementById(`key_input_${providerId}`);
  const keyVal = input ? input.value.trim() : '';

  if (!keyVal) {
    showToast('Please enter an API key before saving');
    return;
  }

  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys: { [providerId]: keyVal } })
    });
    const data = await res.json();
    if (data.success) {
      const providerName = PROVIDER_METADATA.find(p => p.id === providerId)?.name || providerId;
      showToast(`${providerName} API key saved!`);
      if (input) input.value = '';
      await loadSettings();
      await loadProviders();
    }
  } catch (err) {
    showToast('Failed to save API key');
  }
}

async function clearApiKey(providerId) {
  try {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys: { [providerId]: '' } })
    });
    const data = await res.json();
    if (data.success) {
      showToast('API key removed');
      await loadSettings();
      await loadProviders();
    }
  } catch (err) {
    showToast('Failed to clear API key');
  }
}

/* ------------------------------------------------------------
   CHATS & MESSAGING (WITH STREAMING)
   ------------------------------------------------------------ */
async function loadChats() {
  try {
    const res = await fetch('/api/chats');
    const data = await res.json();
    state.chats = data.chats;
    renderSidebarChats();
    if (state.chats.length > 0 && !state.currentChatId) {
      loadChatSession(state.chats[0].id);
    } else if (state.chats.length === 0) {
      createNewChat();
    }
  } catch (err) {
    console.error('Error loading chats:', err);
  }
}

function renderSidebarChats() {
  const list = document.getElementById('sidebarChatList');
  if (!list) return;
  if (state.chats.length === 0) {
    list.innerHTML = '<div style="font-size:12px; color:var(--text-faint); padding:6px 10px;">No chats yet</div>';
    return;
  }
  list.innerHTML = state.chats.map(c => `
    <div class="chat-list-item ${c.pinned ? 'pinned' : ''} ${c.id === state.currentChatId ? 'active' : ''}" onclick="loadChatSession('${c.id}')">
      <span class="dot"></span>
      <span class="title">${c.title}</span>
      <span class="del-ic" onclick="event.stopPropagation(); deleteChat('${c.id}')" title="Delete">✕</span>
    </div>
  `).join('');
}

function createNewChat() {
  state.currentChatId = null;
  const scroll = document.getElementById('chat-scroll');
  scroll.innerHTML = `
    <div class="empty-hero">
      <img src="/logo.png" alt="Luna Orb Logo" class="hero-logo-img">
      <div class="hero-title">What are we building today?</div>
      <div class="hero-sub">Ask Luna anything — code, systems, research across 18 AI backends (including NVIDIA).</div>
    </div>
    <div class="suggest-grid">
      <div class="suggest-card" onclick="useSuggestion('Write a clean async WebSocket client in Python.')">
        <div class="s-title">Python Concurrency</div>
        <div class="s-sub">Async WebSocket client</div>
      </div>
      <div class="suggest-card" onclick="useSuggestion('Compare NVIDIA Nemotron 70B vs DeepSeek R1 for reasoning.')">
        <div class="s-title">NVIDIA & Reasoning</div>
        <div class="s-sub">Nemotron vs DeepSeek</div>
      </div>
      <div class="suggest-card" onclick="useSuggestion('Generate a systemd unit file with auto-restart for a Node.js web server.')">
        <div class="s-title">Systemd Service</div>
        <div class="s-sub">Background process manager</div>
      </div>
      <div class="suggest-card" onclick="useSuggestion('Audit my code for security vulnerabilities.')">
        <div class="s-title">Security Audit</div>
        <div class="s-sub">Code vulnerability review</div>
      </div>
    </div>
  `;
  goPage('chat');
}

function loadChatSession(chatId) {
  const chat = state.chats.find(c => c.id === chatId);
  if (!chat) return;
  state.currentChatId = chatId;
  renderSidebarChats();

  const scroll = document.getElementById('chat-scroll');
  scroll.innerHTML = '';
  chat.messages.forEach(m => renderMessage(m.role, m.content, { instant: true }));
  goPage('chat');
}

async function deleteChat(chatId) {
  try {
    await fetch(`/api/chats/${chatId}`, { method: 'DELETE' });
    state.chats = state.chats.filter(c => c.id !== chatId);
    if (state.currentChatId === chatId) createNewChat();
    else renderSidebarChats();
    showToast('Conversation deleted');
  } catch (err) {
    showToast('Failed to delete chat');
  }
}

function autoGrow(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 220) + 'px';
}

function refreshSend() {
  const val = document.getElementById('composer').value.trim();
  document.getElementById('sendBtn').disabled = !val || state.isStreaming;
}

function handleComposerKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

function useSuggestion(text) {
  document.getElementById('composer').value = text;
  autoGrow(document.getElementById('composer'));
  refreshSend();
  setTimeout(sendMessage, 200);
}

function renderMessage(role, contentText, opts = {}) {
  const scroll = document.getElementById('chat-scroll');
  const wrap = document.createElement('div');
  wrap.className = `msg-wrap ${role === 'user' ? 'user' : 'ai'}`;
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  wrap.innerHTML = `
    <div class="msg-avatar ${role === 'user' ? 'me' : 'ai'}">
      ${role === 'user' ? 'A' : '<img src="/logo.png" alt="Luna">'}
    </div>
    <div class="msg-body">
      <div class="msg-meta">
        <span class="msg-name">${role === 'user' ? 'Arunachalam' : 'Luna'}</span>
        <span class="msg-time">${time}</span>
      </div>
      <div class="msg-content"></div>
    </div>
  `;

  scroll.appendChild(wrap);
  const contentEl = wrap.querySelector('.msg-content');

  if (opts.instant) {
    renderMarkdownInto(contentEl, contentText);
  } else {
    renderMarkdownInto(contentEl, contentText);
  }
  scroll.scrollTop = scroll.scrollHeight;
  return contentEl;
}

function renderMarkdownInto(el, mdText) {
  el.innerHTML = marked.parse(mdText);
  el.querySelectorAll('pre code').forEach((block) => {
    const pre = block.parentElement;
    const lang = (block.className.match(/language-(\w+)/) || [, 'text'])[1].toLowerCase();
    hljs.highlightElement(block);

    if (!pre.parentElement.classList.contains('code-block')) {
      const wrap = document.createElement('div');
      wrap.className = 'code-block';
      const head = document.createElement('div');
      head.className = 'code-head';

      const isWebCode = ['html', 'htm', 'javascript', 'js', 'css'].includes(lang);

      head.innerHTML = `
        <span class="code-lang">${lang}</span>
        <div class="code-actions">
          <button onclick="copyCode(this)">Copy</button>
          ${isWebCode ? `<button onclick="previewCodeInChat(this)" style="background:var(--accent-dim); color:var(--accent); font-weight:600;">▶ Real-Time Preview</button>` : ''}
          <button onclick="sendToCanvas(this)">Open in Canvas</button>
        </div>`;
      const body = document.createElement('div');
      body.className = 'code-body';
      pre.parentElement.insertBefore(wrap, pre);
      body.appendChild(pre);
      wrap.appendChild(head);
      wrap.appendChild(body);
    }
  });
}

function copyCode(btn) {
  const code = btn.closest('.code-block').querySelector('code').innerText;
  navigator.clipboard.writeText(code).then(() => showToast('Code copied to clipboard'));
}

function previewCodeInChat(btn) {
  const block = btn.closest('.code-block');
  const code = block.querySelector('code').innerText;

  let existingPreview = block.querySelector('.inline-web-preview');
  if (existingPreview) {
    existingPreview.remove();
    btn.textContent = '▶ Real-Time Preview';
    return;
  }

  btn.textContent = '✕ Close Preview';
  const iframeContainer = document.createElement('div');
  iframeContainer.className = 'inline-web-preview';
  iframeContainer.style.cssText = 'margin-top:10px; border-top:1px solid var(--border); padding-top:10px; background:#0a0e14; border-radius:8px; overflow:hidden;';

  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'width:100%; height:260px; border:none; background:#fff; border-radius:6px;';
  iframeContainer.appendChild(iframe);
  block.appendChild(iframeContainer);

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(code.includes('<html') || code.includes('<body') ? code : `<!DOCTYPE html><html><head><style>body { font-family: sans-serif; padding: 15px; margin: 0; color: #1e293b; }</style></head><body>${code}</body></html>`);
  doc.close();
}

function sendToCanvas(btn) {
  const code = btn.closest('.code-block').querySelector('code').innerText;
  document.getElementById('canvas-editor').value = code;
  goPage('canvas');
  runCanvasCode();
  showToast('Loaded into Canvas');
}

async function openSystemFolder() {
  try {
    const res = await fetch('/api/files/open-folder', { method: 'POST' });
    const data = await res.json();
    showToast(`Opened folder: ${data.uploadsDir}`);
  } catch (e) {
    showToast('Failed to open system folder');
  }
}

function togglePluginMenu(btn) {
  const menu = document.getElementById('pluginMenu');
  if (menu.classList.contains('show')) {
    menu.classList.remove('show');
  } else {
    document.querySelectorAll('.menu-pop').forEach(m => m.classList.remove('show'));
    menu.classList.add('show');
  }
}

function usePluginTool(toolName) {
  document.getElementById('pluginMenu').classList.remove('show');
  goPage(toolName);
  showToast(`Activated ${toolName.toUpperCase()} tool`);
}

async function sendMessage() {
  const composer = document.getElementById('composer');
  const text = composer.value.trim();
  if (!text || state.isStreaming) return;

  composer.value = '';
  autoGrow(composer);
  refreshSend();

  renderMessage('user', text, { instant: true });

  let activeChat = state.chats.find(c => c.id === state.currentChatId);
  if (!activeChat) {
    const res = await fetch('/api/chats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: text.slice(0, 30) + '...', messages: [{ role: 'user', content: text }] })
    });
    const data = await res.json();
    activeChat = data.chat;
    state.chats.unshift(activeChat);
    state.currentChatId = activeChat.id;
    renderSidebarChats();
  } else {
    activeChat.messages.push({ role: 'user', content: text });
  }

  const aiContentEl = renderMessage('ai', '...', { instant: true });
  state.isStreaming = true;
  document.getElementById('sendBtn').classList.add('stop');

  let fullAiText = '';

  try {
    const response = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: activeChat.messages,
        provider: state.activeProvider,
        model: state.activeModel
      })
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === 'data: [DONE]') continue;
        if (trimmed.startsWith('data: ')) {
          try {
            const data = JSON.parse(trimmed.slice(6));
            if (data.chunk) {
              fullAiText += data.chunk;
              renderMarkdownInto(aiContentEl, fullAiText);
              const scroll = document.getElementById('chat-scroll');
              scroll.scrollTop = scroll.scrollHeight;
            } else if (data.error) {
              fullAiText += `\n\n> ⚠️ **Provider Error**: ${data.error}`;
              renderMarkdownInto(aiContentEl, fullAiText);
            }
          } catch (e) {}
        }
      }
    }

    // Flush remaining stream buffer
    if (buffer && buffer.trim().startsWith('data: ')) {
      try {
        const data = JSON.parse(buffer.trim().slice(6));
        if (data.chunk) {
          fullAiText += data.chunk;
          renderMarkdownInto(aiContentEl, fullAiText);
        } else if (data.error) {
          fullAiText += `\n\n> ⚠️ **Provider Error**: ${data.error}`;
          renderMarkdownInto(aiContentEl, fullAiText);
        }
      } catch (e) {}
    }

    if (!fullAiText) {
      fullAiText = "Hello! I am **Luna AI**. How can I help you build today?";
      renderMarkdownInto(aiContentEl, fullAiText);
    }

    activeChat.messages.push({ role: 'ai', content: fullAiText });
    fetch(`/api/chats/${activeChat.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: activeChat.messages })
    });

  } catch (err) {
    renderMarkdownInto(aiContentEl, "Sorry, error connecting to Luna AI streaming server.");
  } finally {
    state.isStreaming = false;
    document.getElementById('sendBtn').classList.remove('stop');
    refreshSend();
  }
}

/* ------------------------------------------------------------
   VOICE SPEECH-TO-TEXT
   ------------------------------------------------------------ */
function initVoice() {
  if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    state.recognition = new SpeechRecognition();
    state.recognition.continuous = false;
    state.recognition.interimResults = true;

    state.recognition.onresult = (e) => {
      const transcript = Array.from(e.results).map(r => r[0].transcript).join('');
      document.getElementById('composer').value = transcript;
      autoGrow(document.getElementById('composer'));
      refreshSend();
    };

    state.recognition.onend = () => {
      state.micOn = false;
      document.getElementById('micBtn').classList.remove('rec');
    };
  }
}

function toggleMic() {
  if (!state.recognition) {
    showToast('Speech recognition not supported in browser');
    return;
  }
  state.micOn = !state.micOn;
  const btn = document.getElementById('micBtn');
  btn.classList.toggle('rec', state.micOn);
  if (state.micOn) {
    state.recognition.start();
    showToast('Listening...');
  } else {
    state.recognition.stop();
  }
}

/* ------------------------------------------------------------
   INTERACTIVE CANVAS EDITOR
   ------------------------------------------------------------ */
function runCanvasCode() {
  const code = document.getElementById('canvas-editor').value;
  const frame = document.getElementById('canvasFrame');
  const frameDoc = frame.contentDocument || frame.contentWindow.document;
  frameDoc.open();
  frameDoc.write(`<!DOCTYPE html><html><head><style>body{background:#111827; color:#fff; font-family:sans-serif; padding:20px;}</style></head><body>${code.includes('<') ? code : '<script>' + code + '</script>'}</body></html>`);
  frameDoc.close();
}

/* ------------------------------------------------------------
   INTERACTIVE WEB TERMINAL
   ------------------------------------------------------------ */
async function handleTermKey(e) {
  if (e.key === 'Enter') {
    const input = document.getElementById('term-input');
    const cmd = input.value.trim();
    if (!cmd) return;

    input.value = '';
    const body = document.getElementById('term-body');

    const echo = document.createElement('div');
    echo.className = 'term-line';
    echo.innerHTML = `<span class="term-prompt">➜</span> <span class="term-path">~/Luna-gpt</span> ${cmd}`;
    body.appendChild(echo);

    try {
      const res = await fetch('/api/terminal/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd })
      });
      const data = await res.json();
      if (data.clear) {
        body.innerHTML = '';
        return;
      }
      const out = document.createElement('div');
      out.className = 'term-line';
      out.textContent = data.output;
      body.appendChild(out);
    } catch (err) {
      const out = document.createElement('div');
      out.className = 'term-line';
      out.style.color = 'var(--danger)';
      out.textContent = 'Failed to execute command on server.';
      body.appendChild(out);
    }

    body.scrollTop = body.scrollHeight;
  }
}

/* ------------------------------------------------------------
   DEEP RESEARCH & BROWSER
   ------------------------------------------------------------ */
async function startResearch() {
  const query = document.getElementById('researchInput').value.trim();
  if (!query) return;

  const container = document.getElementById('researchResults');
  container.innerHTML = '<div style="color:var(--text-dim); padding:16px;">🔍 Conducting deep web research and gathering source citations...</div>';

  try {
    const res = await fetch('/api/research', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    });
    const data = await res.json();
    container.innerHTML = `
      <div style="background:var(--surface); border:1px solid var(--border-strong); border-radius:14px; padding:20px; margin-bottom:20px;">
        <h4 style="margin-bottom:14px; font-size:16px; color:var(--accent);">🌐 Research Synthesis for "${data.query}"</h4>
        <p style="font-size:13.5px; color:var(--text-dim); line-height:1.6; margin-bottom:16px;">
          Gathered key technical information, documentation, and references across multiple search indexes.
        </p>

        <div style="display:flex; flex-direction:column; gap:12px;">
          ${data.results.map((r, idx) => `
            <div style="background:var(--card); border:1px solid var(--border); padding:14px; border-radius:12px;">
              <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:4px;">
                <a href="${r.url}" target="_blank" style="font-weight:600; color:var(--primary); text-decoration:none;">
                  [Source ${idx + 1}] ${r.title} ↗
                </a>
                <span style="font-size:11px; background:var(--surface); border:1px solid var(--border); padding:2px 8px; border-radius:10px; color:var(--text-faint);">
                  ${new URL(r.url).hostname}
                </span>
              </div>
              <div style="font-size:12px; color:var(--text-faint); margin-bottom:6px; font-family:'JetBrains Mono',monospace; word-break:break-all;">
                ${r.url}
              </div>
              <div style="font-size:13px; color:var(--text-dim); line-height:1.5;">
                ${r.snippet}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  } catch (err) {
    container.innerHTML = '<div style="color:var(--danger); padding:16px;">Error executing research.</div>';
  }
}

async function fetchBrowserUrl() {
  const url = document.getElementById('browserUrl').value;
  const content = document.getElementById('browserContent');
  content.innerHTML = 'Loading webpage snapshot...';
  try {
    const res = await fetch('/api/browser/fetch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    const data = await res.json();
    content.innerHTML = `<h3>${data.title}</h3><p style="margin-top:10px;">${data.content}</p>`;
  } catch (e) {
    content.innerHTML = 'Error loading page.';
  }
}

/* ------------------------------------------------------------
   MEMORIES, ARTIFACTS, FILES
   ------------------------------------------------------------ */
async function loadMemories() {
  try {
    const res = await fetch('/api/memories');
    const data = await res.json();
    state.memories = data.memories;
    renderMemories();
  } catch (e) {}
}

function renderMemories() {
  const grid = document.getElementById('memoryGrid');
  if (!grid) return;
  if (state.memories.length === 0) {
    grid.innerHTML = '<div style="font-size:13px; color:var(--text-faint); grid-column:span 2;">No memories added yet. Click "+ Add Fact" to save persistent context.</div>';
    return;
  }
  grid.innerHTML = state.memories.map(m => `
    <div style="background:var(--card); border:1px solid var(--border); border-radius:10px; padding:12px;">
      <div style="font-size:11px; text-transform:uppercase; color:var(--primary); font-weight:700;">${m.category}</div>
      <div style="font-size:13px; margin-top:4px; color:var(--text-dim);">${m.fact}</div>
    </div>
  `).join('');
}

async function addMemoryFact() {
  const fact = prompt('Enter a new memory fact for Luna to remember:');
  if (!fact) return;
  await fetch('/api/memories', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ category: 'User Preference', fact })
  });
  loadMemories();
  showToast('Memory added');
}

async function loadArtifacts() {
  try {
    const res = await fetch('/api/artifacts');
    const data = await res.json();
    state.artifacts = data.artifacts;
    const grid = document.getElementById('artifactGrid');
    if (grid) {
      if (state.artifacts.length === 0) {
        grid.innerHTML = '<div style="font-size:13px; color:var(--text-faint); grid-column:span 3;">No artifacts saved yet. Code blocks and diagrams generated in chat can be saved here.</div>';
        return;
      }
      grid.innerHTML = state.artifacts.map(a => `
        <div class="quick-card" onclick="openArtifact('${a.id}')">
          <div class="qt">${a.title}</div>
          <div class="qs">${a.language} · ${a.type}</div>
        </div>
      `).join('');
    }
  } catch (e) {}
}

function openArtifact(id) {
  const art = state.artifacts.find(a => a.id === id);
  if (art) {
    document.getElementById('canvas-editor').value = art.content;
    goPage('canvas');
    runCanvasCode();
  }
}

async function loadFiles() {
  try {
    const res = await fetch('/api/files');
    const data = await res.json();
    state.files = data.files;
    const grid = document.getElementById('fileGrid');
    if (grid) {
      if (state.files.length === 0) {
        grid.innerHTML = '<div style="font-size:13px; color:var(--text-faint); grid-column:span 4;">No files uploaded yet. Click "Upload File" to add documents or code.</div>';
        return;
      }
      grid.innerHTML = state.files.map(f => `
        <div class="quick-card">
          <div class="qt">${f.originalName}</div>
          <div class="qs">${f.size}</div>
        </div>
      `).join('');
    }
  } catch (e) {}
}

async function handleFileUpload(input) {
  if (!input.files.length) return;
  const formData = new FormData();
  formData.append('file', input.files[0]);
  try {
    await fetch('/api/files/upload', { method: 'POST', body: formData });
    loadFiles();
    showToast(`Uploaded ${input.files[0].name}`);
  } catch (e) {
    showToast('File upload failed');
  }
}

/* ------------------------------------------------------------
   RESIZER
   ------------------------------------------------------------ */
function initResizer() {
  const handle = document.getElementById('resizeHandle');
  const sidebar = document.getElementById('sidebar');
  let dragging = false;

  if (!handle || !sidebar) return;

  handle.addEventListener('mousedown', (e) => {
    dragging = true;
    sidebar.classList.add('resizing');
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    let w = e.clientX;
    w = Math.max(220, Math.min(420, w));
    sidebar.classList.remove('collapsed');
    sidebar.style.width = w + 'px';
  });

  window.addEventListener('mouseup', () => {
    if (dragging) {
      dragging = false;
      sidebar.classList.remove('resizing');
    }
  });

  document.getElementById('collapseBtn')?.addEventListener('click', () => {
    sidebar.classList.add('collapsed');
  });
}
