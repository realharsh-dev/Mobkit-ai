// Doubt chat column.

import { api } from './api.js';
import { renderMarkdown } from './markdown.js';
import { $, autoGrow, escapeHtml, scrollToBottom, toast } from './ui.js';

const STORAGE_KEY = 'mobkit.chat.v1';
const MAX_MESSAGES = 60;

const STARTER_PROMPTS = [
  {
    label: 'Explain photosynthesis',
    prompt: 'Explain photosynthesis in simple words, with a quick example.',
  },
  {
    label: 'Solve 2x + 5 = 17',
    prompt: 'Help me solve 2x + 5 = 17 step by step. Explain each step.',
  },
  {
    label: 'Quiz me on WW2',
    prompt: 'Ask me three quick questions about the causes of World War II, one at a time.',
  },
  {
    label: 'How do I revise better?',
    prompt: 'Give me a simple, realistic revision plan for a test in three days.',
  },
];

let messages = [];
let sending = false;
let lastError = '';
let elements = null;

function loadMessages() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored
      .filter(
        (message) =>
          message &&
          (message.role === 'user' || message.role === 'assistant') &&
          typeof message.text === 'string' &&
          message.text.trim() &&
          !message.error,
      )
      .slice(-MAX_MESSAGES);
  } catch {
    return [];
  }
}

function saveMessages() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-MAX_MESSAGES)));
  } catch {
    /* Local storage can be full or blocked; the chat still works in memory. */
  }
}

function buildMessage(message) {
  const wrapper = document.createElement('div');
  wrapper.className = `msg ${message.role === 'assistant' ? 'ai' : 'user'}`;

  const avatar = document.createElement('div');
  avatar.className = 'msg-avatar';

  if (message.role === 'assistant') {
    const logo = document.createElement('img');
    logo.src = 'logo.svg';
    logo.alt = '';
    avatar.appendChild(logo);
  } else {
    avatar.textContent = 'You';
    avatar.setAttribute('aria-hidden', 'true');
  }

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  if (message.role === 'assistant') {
    bubble.innerHTML = renderMarkdown(message.text);
  } else {
    bubble.textContent = message.text;
  }

  wrapper.append(avatar, bubble);
  return wrapper;
}

function buildTyping() {
  const wrapper = document.createElement('div');
  wrapper.className = 'msg ai';
  wrapper.setAttribute('aria-label', 'MobKit AI is thinking');

  const avatar = document.createElement('div');
  avatar.className = 'msg-avatar';
  const logo = document.createElement('img');
  logo.src = 'logo.svg';
  logo.alt = '';
  avatar.appendChild(logo);

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.innerHTML =
    '<div class="msg-typing" aria-hidden="true"><i></i><i></i><i></i></div>';

  wrapper.append(avatar, bubble);
  return wrapper;
}

function buildError() {
  const wrapper = document.createElement('div');
  wrapper.className = 'msg ai error';

  const avatar = document.createElement('div');
  avatar.className = 'msg-avatar';
  const logo = document.createElement('img');
  logo.src = 'logo.svg';
  logo.alt = '';
  avatar.appendChild(logo);

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.innerHTML = `<p><strong>That didn't go through.</strong> ${escapeHtml(lastError)}</p>`;

  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'retry-btn';
  retry.textContent = 'Try again';
  retry.addEventListener('click', () => {
    lastError = '';
    requestReply();
  });

  bubble.appendChild(retry);
  wrapper.append(avatar, bubble);
  return wrapper;
}

function buildWelcome() {
  const wrapper = document.createElement('div');
  wrapper.className = 'chat-welcome';

  wrapper.innerHTML = `
    <div class="welcome-orb"><img src="logo.svg" alt=""></div>
    <h3>Hey, I'm MobKit AI.</h3>
    <p>Stuck on something? Ask me anything â€” I'll break it down step by step.</p>
    <div class="chat-chips">
      ${STARTER_PROMPTS.map(
        (item) =>
          `<button type="button" class="chat-chip" data-prompt="${escapeHtml(item.prompt)}">${escapeHtml(item.label)}</button>`,
      ).join('')}
    </div>
    <div class="welcome-foot">Powered by Gemini Â· can make mistakes, so double-check the facts</div>
  `;

  for (const button of wrapper.querySelectorAll('[data-prompt]')) {
    button.addEventListener('click', () => sendText(button.dataset.prompt || ''));
  }

  return wrapper;
}

function render() {
  if (!elements) return;

  elements.body.innerHTML = '';

  if (!messages.length) {
    elements.body.appendChild(buildWelcome());
  } else {
    for (const message of messages) {
      elements.body.appendChild(buildMessage(message));
    }
  }

  if (sending) elements.body.appendChild(buildTyping());
  if (lastError && !sending) elements.body.appendChild(buildError());

  scrollToBottom(elements.body);
  updateComposer();
}

function updateComposer() {
  if (!elements) return;
  elements.send.disabled = sending;
  elements.form.setAttribute('aria-busy', String(sending));
}

async function requestReply() {
  if (sending) return;

  const lastUserMessage = [...messages].reverse().find((message) => message.role === 'user');
  if (!lastUserMessage) return;

  sending = true;
  lastError = '';
  render();

  try {
    const history = messages
      .filter((message) => !message.error)
      .slice(-24)
      .map(({ role, text }) => ({ role, text }));

    const data = await api('/api/chat', { messages: history }, { timeout: 120_000 });
    const reply = typeof data?.reply === 'string' ? data.reply.trim() : '';

    if (!reply) throw new Error('The AI returned an empty reply. Please try again.');

    messages.push({ role: 'assistant', text: reply });
    saveMessages();
  } catch (error) {
    lastError = error?.message || 'Something went wrong. Please try again.';
  } finally {
    sending = false;
    render();
  }
}

function sendText(rawText) {
  const text = String(rawText ?? '').trim();
  if (!text || sending) return;

  messages.push({ role: 'user', text });
  lastError = '';
  saveMessages();

  if (elements?.input) {
    elements.input.value = '';
    elements.input.style.height = 'auto';
  }

  render();
  requestReply();
}

function resetChat() {
  if (!messages.length && !lastError) return;
  if (!window.confirm('Clear this conversation? This cannot be undone.')) return;

  messages = [];
  lastError = '';
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  render();
  elements.input.focus();
  toast('Chat cleared.', 'success');
}

export function initChat() {
  const form = document.getElementById('chatForm');
  const input = document.getElementById('chatInput');
  const body = document.getElementById('chatMessages');
  const send = document.getElementById('chatSend');
  const reset = document.getElementById('chatReset');

  if (!form || !input || !body || !send || !reset) return;

  elements = { form, input, body, send };

  messages = loadMessages();
  autoGrow(input, 116);
  render();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    sendText(input.value);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  reset.addEventListener('click', resetChat);
}
