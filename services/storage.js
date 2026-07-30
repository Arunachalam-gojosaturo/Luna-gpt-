const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const defaultData = {
  keys: {
    nvidia: process.env.NVIDIA_API_KEY || '',
    gemini: process.env.GEMINI_API_KEY || '',
    groq: process.env.GROQ_API_KEY || '',
    huggingface: process.env.HUGGINGFACE_API_KEY || '',
    openrouter: process.env.OPENROUTER_API_KEY || '',
    together: process.env.TOGETHER_API_KEY || '',
    cohere: process.env.COHERE_API_KEY || '',
    mistral: process.env.MISTRAL_API_KEY || '',
    anthropic: process.env.ANTHROPIC_API_KEY || '',
    openai: process.env.OPENAI_API_KEY || '',
    deepseek: process.env.DEEPSEEK_API_KEY || '',
    cerebras: process.env.CEREBRAS_API_KEY || '',
    sambanova: process.env.SAMBANOVA_API_KEY || '',
    replicate: process.env.REPLICATE_API_TOKEN || '',
    ai21: process.env.AI21_API_KEY || '',
    stability: process.env.STABILITY_API_KEY || '',
    voyage: process.env.VOYAGE_API_KEY || '',
    perplexity: process.env.PERPLEXITY_API_KEY || ''
  },
  settings: {
    activeProvider: 'auto',
    activeModel: 'auto',
    theme: 'dark',
    responseLength: 'balanced',
    memoryEnabled: true
  },
  chats: [],
  memories: [],
  artifacts: [],
  files: []
};

function ensureDirSync(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function loadData() {
  ensureDirSync(DATA_DIR);
  if (!fs.existsSync(DB_FILE)) {
    saveData(defaultData);
    return defaultData;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...defaultData,
      ...parsed,
      keys: { ...defaultData.keys, ...(parsed.keys || {}) },
      settings: { ...defaultData.settings, ...(parsed.settings || {}) }
    };
  } catch (err) {
    console.error('Error reading db.json, returning default:', err);
    return defaultData;
  }
}

function saveData(data) {
  ensureDirSync(DATA_DIR);
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

module.exports = {
  loadData,
  saveData
};
