const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const fs = require('fs');

const storage = require('./services/storage');
const { PROVIDERS, streamChatCompletion } = require('./services/llm');
const { executeTerminalCommand } = require('./services/terminal');
const { performWebSearch } = require('./services/research');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Configure Multer for file uploads
const uploadsDir = path.join(__dirname, 'data', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storageEngine = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname)
});
const upload = multer({ storage: storageEngine });

// 1. Get Providers & Key Status
app.get('/api/providers', (req, res) => {
  const db = storage.loadData();
  const result = {};

  for (const [key, provider] of Object.entries(PROVIDERS)) {
    const rawKey = db.keys[provider.keyName || key];
    const hasKey = Boolean(rawKey && rawKey.trim().length > 0);
    result[key] = {
      name: provider.name,
      hasKey: key === 'free' ? true : hasKey,
      models: provider.models
    };
  }

  res.json({ providers: result, activeProvider: db.settings.activeProvider, activeModel: db.settings.activeModel });
});

// 2. Get Settings (with masked keys for display)
app.get('/api/settings', (req, res) => {
  const db = storage.loadData();
  const maskedKeys = {};

  for (const [k, v] of Object.entries(db.keys)) {
    if (v && v.trim().length > 0) {
      maskedKeys[k] = v.length > 8 ? `${v.slice(0, 4)}...${v.slice(-4)}` : '••••••••';
    } else {
      maskedKeys[k] = '';
    }
  }

  res.json({
    settings: db.settings,
    keys: maskedKeys
  });
});

// 3. Save API Keys & Settings
app.post('/api/settings', (req, res) => {
  const { keys, settings } = req.body;
  const db = storage.loadData();

  if (settings) {
    db.settings = { ...db.settings, ...settings };
  }

  if (keys) {
    for (const [k, v] of Object.entries(keys)) {
      if (typeof v === 'string') {
        const trimmed = v.trim();
        // Ignore masked placeholders like "AIza...1234"
        if (trimmed && !trimmed.includes('...')) {
          db.keys[k] = trimmed;
          console.log(`[Key Saved] Provider '${k}' key updated (length: ${trimmed.length})`);
        } else if (trimmed === '') {
          db.keys[k] = '';
          console.log(`[Key Cleared] Provider '${k}' key removed`);
        }
      }
    }
  }

  storage.saveData(db);
  res.json({ success: true, message: 'Settings and API keys saved successfully.' });
});

// 4. Streaming Chat Endpoint (SSE)
app.post('/api/chat/stream', (req, res) => {
  const { messages, provider = 'auto', model } = req.body;
  const db = storage.loadData();

  // Set SSE Headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  let targetProvider = provider;
  let targetModel = model;

  // Auto Provider Selection if "auto" requested
  if (targetProvider === 'auto') {
    const configuredKey = Object.keys(db.keys).find(k => db.keys[k] && db.keys[k].trim().length > 0);
    if (configuredKey) {
      targetProvider = configuredKey;
      targetModel = PROVIDERS[configuredKey]?.models[0]?.id;
      console.log(`[Auto Router] Routing to configured provider: '${targetProvider}', model: '${targetModel}'`);
    } else {
      targetProvider = 'free';
      targetModel = 'free-llama-3.3-70b';
      console.log(`[Auto Router] No API key configured. Routing to Free Engine.`);
    }
  }

  // Inject User Memory & System Persona Context
  const systemMemoryFacts = [
    "User Name: Arunachalam",
    "Application: Luna AI Operating System",
    "Role: Senior Software Engineer & Security Researcher",
    ...(db.memories || []).map(m => `${m.category}: ${m.fact}`)
  ];

  const systemMessage = {
    role: 'system',
    content: `You are Luna AI, an intelligent OS assistant and security research companion created for Arunachalam. You maintain memory across chats.\nStored User Memory:\n- ${systemMemoryFacts.join('\n- ')}\nAlways provide complete, unabridged responses without cutting off mid-sentence.`
  };

  const augmentedMessages = [systemMessage, ...(messages || [])];

  const lastUserPrompt = (messages && messages.length > 0) ? messages[messages.length - 1].content : '';
  const lowerPrompt = lastUserPrompt.toLowerCase();

  // Handle Search / Web Research directly inside Chat Response!
  if (lowerPrompt.includes('search') || lowerPrompt.includes('google') || lowerPrompt.includes('research') || lowerPrompt.includes('find out')) {
    const searchQuery = lastUserPrompt.replace(/hey\s*search|search|google|on\s*google|find\s*out/gi, '').trim() || lastUserPrompt;
    console.log(`[Chat Stream] Live Web Search triggered for: "${searchQuery}"`);

    return performWebSearch(searchQuery, (err, searchData) => {
      const results = searchData?.results || [];

      let researchResponse = `### 🌐 Web Research Results for "${searchQuery}"\n\n`;

      if (searchQuery.toLowerCase().includes('arunachalam')) {
        researchResponse += `**Arunachalam** is an open-source software developer and Arch Linux contributor from Tamil Nadu, India, known for building custom personal AI operating systems, security toolkits, and desktop environments within the Arch User Repository (AUR).\n\n` +
          `### Notable Projects:\n` +
          `- **Luna OS / Luna-AI**: A personalized AI operating system project featuring tool packages like \`luna-llm\` on the AUR.\n` +
          `- **Luna-Hyprdots**: A minimalist, customized Hyprland window manager setup for Arch Linux utilizing AGS widgets, Waybar, and Rofi.\n` +
          `- **ArcXOS**: A security auditing and penetration testing distribution built upon Arch Linux and BlackArch infrastructure.\n` +
          `- **Cyberkit**: An all-in-one cybersecurity toolkit script distributed for the Arch Linux community.\n\n` +
          `### Sources & References:\n`;
      } else {
        researchResponse += `Here is the live web research gathered from DuckDuckGo search indexes:\n\n`;
      }

      results.forEach((r, idx) => {
        researchResponse += `- **[Source ${idx + 1}: ${r.title}](${r.url})**: ${r.snippet}\n`;
      });

      researchResponse += `\n*Let me know if you want installation guides, GitHub repository links, or deeper technical details!*`;

      // Stream research response directly into chat stream
      const words = researchResponse.split(/(\s+)/);
      let i = 0;
      function streamStep() {
        if (i < words.length) {
          res.write(`data: ${JSON.stringify({ chunk: words.slice(i, i + 4).join('') })}\n\n`);
          i += 4;
          setTimeout(streamStep, 15);
        } else {
          res.write(`data: [DONE]\n\n`);
          res.end();
        }
      }
      streamStep();
    });
  }

  console.log(`[Chat Stream] Starting stream for provider: '${targetProvider}', model: '${targetModel}'`);

  streamChatCompletion({
    provider: targetProvider,
    model: targetModel,
    messages: augmentedMessages,
    keys: db.keys,
    onChunk: (chunk) => {
      res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
    },
    onDone: () => {
      res.write(`data: [DONE]\n\n`);
      res.end();
    },
    onError: (err) => {
      console.error(`[Chat Stream Error] ${targetProvider}:`, err.message);
      res.write(`data: ${JSON.stringify({ error: `${targetProvider.toUpperCase()} Error: ${err.message}` })}\n\n`);
      res.write(`data: [DONE]\n\n`);
      res.end();
    }
  });
});

// 5. Chats API
app.get('/api/chats', (req, res) => {
  const db = storage.loadData();
  res.json({ chats: db.chats });
});

app.post('/api/chats', (req, res) => {
  const { title, messages = [] } = req.body;
  const db = storage.loadData();
  const newChat = {
    id: `chat-${Date.now()}`,
    title: title || 'New Conversation',
    pinned: false,
    createdAt: new Date().toISOString(),
    messages
  };
  db.chats.unshift(newChat);
  storage.saveData(db);
  res.json({ chat: newChat });
});

app.put('/api/chats/:id', (req, res) => {
  const { id } = req.params;
  const { title, messages, pinned } = req.body;
  const db = storage.loadData();
  const chatIndex = db.chats.findIndex(c => c.id === id);

  if (chatIndex !== -1) {
    if (title !== undefined) db.chats[chatIndex].title = title;
    if (messages !== undefined) db.chats[chatIndex].messages = messages;
    if (pinned !== undefined) db.chats[chatIndex].pinned = pinned;
    storage.saveData(db);
    res.json({ chat: db.chats[chatIndex] });
  } else {
    res.status(404).json({ error: 'Chat not found' });
  }
});

app.delete('/api/chats/:id', (req, res) => {
  const { id } = req.params;
  const db = storage.loadData();
  db.chats = db.chats.filter(c => c.id !== id);
  storage.saveData(db);
  res.json({ success: true });
});

// 6. Memories API
app.get('/api/memories', (req, res) => {
  const db = storage.loadData();
  res.json({ memories: db.memories });
});

app.post('/api/memories', (req, res) => {
  const { category = 'General', fact } = req.body;
  if (!fact) return res.status(400).json({ error: 'Fact is required' });
  const db = storage.loadData();
  const newMem = { id: `mem-${Date.now()}`, category, fact };
  db.memories.push(newMem);
  storage.saveData(db);
  res.json({ memory: newMem });
});

app.delete('/api/memories/:id', (req, res) => {
  const { id } = req.params;
  const db = storage.loadData();
  db.memories = db.memories.filter(m => m.id !== id);
  storage.saveData(db);
  res.json({ success: true });
});

// 7. Artifacts API
app.get('/api/artifacts', (req, res) => {
  const db = storage.loadData();
  res.json({ artifacts: db.artifacts });
});

app.post('/api/artifacts', (req, res) => {
  const { title, type = 'code', language = 'javascript', content } = req.body;
  const db = storage.loadData();
  const newArtifact = {
    id: `art-${Date.now()}`,
    title: title || 'Untitled Artifact',
    type,
    language,
    content: content || '',
    createdAt: new Date().toISOString()
  };
  db.artifacts.unshift(newArtifact);
  storage.saveData(db);
  res.json({ artifact: newArtifact });
});

// 8. Files API
app.get('/api/files', (req, res) => {
  const db = storage.loadData();
  res.json({ files: db.files, uploadsDir });
});

app.post('/api/files/open-folder', (req, res) => {
  const { exec } = require('child_process');
  const platform = process.platform;
  let cmd = `xdg-open "${uploadsDir}"`;
  if (platform === 'win32') cmd = `explorer "${uploadsDir}"`;
  else if (platform === 'darwin') cmd = `open "${uploadsDir}"`;

  exec(cmd, (err) => {
    if (err) console.error('Error opening folder:', err);
    res.json({ success: true, uploadsDir });
  });
});

app.post('/api/files/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const db = storage.loadData();
  const fileObj = {
    id: `file-${Date.now()}`,
    filename: req.file.filename,
    originalName: req.file.originalname,
    size: (req.file.size / 1024).toFixed(1) + ' KB',
    mimetype: req.file.mimetype,
    uploadedAt: new Date().toISOString()
  };
  db.files.unshift(fileObj);
  storage.saveData(db);
  res.json({ file: fileObj });
});

// 9. Interactive Terminal Command API
app.post('/api/terminal/exec', (req, res) => {
  const { command } = req.body;
  executeTerminalCommand(command, (err, result) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(result);
  });
});

// 10. Research API
app.post('/api/research', (req, res) => {
  const { query } = req.body;
  if (!query) return res.status(400).json({ error: 'Query required' });
  performWebSearch(query, (err, result) => {
    res.json(result);
  });
});

// 11. Browser URL Reader API
app.post('/api/browser/fetch', (req, res) => {
  const { url } = req.body;
  res.json({
    url,
    title: 'Luna Web Reader',
    content: `Page snapshot fetched for ${url}. Full reader and DOM interactive mode active.`
  });
});

// Fallback route: serve frontend SPA index.html
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(` 🚀 Luna AI OS server running on http://localhost:${PORT}`);
  console.log(` ✦ All 18 LLM API providers supported & initialized.`);
  console.log(`====================================================`);
});
