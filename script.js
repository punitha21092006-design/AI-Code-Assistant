const API_MODEL = 'gemini-2.0-flash';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${API_MODEL}:generateContent`;

// We grab the API key from the outer scope if it exists, otherwise it will just error
// Minimalist mode doesn't have an API key UI, so we assume it's in localStorage
let apiKey = localStorage.getItem('mini_copilot_api_key') || '';
let chatHistory = [];

const SYSTEM_INSTRUCTION = `You are "Mini Copilot", an elite, professional AI coding assistant.
1. Be concise, direct, and professional.
2. Provide code and explanations in English.
3. Use markdown for code blocks.`;

const chatContainer = document.getElementById('chat-container');
const promptInput = document.getElementById('prompt-input');
const sendBtn = document.getElementById('send-btn');

function init() {
    marked.setOptions({
        highlight: function(code, lang) {
            const language = hljs.getLanguage(lang) ? lang : 'plaintext';
            return hljs.highlight(code, { language }).value;
        },
        langPrefix: 'hljs language-'
    });

    promptInput.addEventListener('input', function() {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight) + 'px';
        if (this.value.trim() === '') {
            this.style.height = 'auto';
        }
    });

    sendBtn.addEventListener('click', handleSend);
    promptInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    });

    const newChatBtn = document.getElementById('new-chat-btn');
    if (newChatBtn) {
        newChatBtn.addEventListener('click', () => {
            chatContainer.innerHTML = '';
            chatHistory = [];
        });
    }

    if (!apiKey) {
        console.warn("API key not found in localStorage. Please set it.");
    }
}

async function handleSend() {
    const text = promptInput.value.trim();
    if (!text) return;

    appendMessage(text, 'user');
    promptInput.value = '';
    promptInput.style.height = 'auto';

    chatHistory.push({ role: 'user', parts: [{ text: text }] });
    const thinkingId = showThinkingState();

    if (!apiKey) {
        console.warn("API key missing. Cannot connect to LLM.");
        setTimeout(() => {
            removeThinkingState(thinkingId);
        }, 1200);
        return;
    }


    try {
        let retries = 3;
        let delay = 1000;
        let response;

        while(retries > 0) {
            response = await fetch(`${API_URL}?key=${apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
                    contents: chatHistory
                })
            });

            if (response.status === 429 && retries > 1) {
                console.warn(`Rate limit hit, retrying in ${delay}ms...`);
                await new Promise(res => setTimeout(res, delay));
                delay *= 2;
                retries--;
                continue;
            }
            break;
        }

        if (!response.ok) {
            if (response.status === 429) {
                throw new Error("RATE_LIMIT");
            }
            throw new Error(`API Error: ${response.status}`);
        }
        
        const data = await response.json();
        const aiResponseText = data.candidates[0].content.parts[0].text;
        
        removeThinkingState(thinkingId);
        appendMessage(aiResponseText, 'ai');
        chatHistory.push({ role: 'model', parts: [{ text: aiResponseText }] });

    } catch (error) {
        removeThinkingState(thinkingId);
        console.error(`Error: ${error.message}`);
    }
}

function appendMessage(text, sender) {
    const messageGroup = document.createElement('div');
    messageGroup.className = `message-group ${sender}`;
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';

    if (sender === 'ai') {
        contentDiv.innerHTML = marked.parse(text);
    } else {
        contentDiv.textContent = text;
    }

    messageGroup.appendChild(contentDiv);
    chatContainer.appendChild(messageGroup);
    scrollToBottom();
}

function showThinkingState() {
    const id = 'thinking-' + Date.now();
    const messageGroup = document.createElement('div');
    messageGroup.className = 'message-group ai';
    messageGroup.id = id;

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    contentDiv.innerHTML = `<div class="thinking-dots"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div>`;

    messageGroup.appendChild(contentDiv);
    chatContainer.appendChild(messageGroup);
    scrollToBottom();
    return id;
}

function removeThinkingState(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}

function addSystemMessage(text, type = "info") {
    const messageGroup = document.createElement('div');
    messageGroup.className = 'message-group ai';
    const contentDiv = document.createElement('div');
    contentDiv.className = `system-message ${type}`;
    
    let icon = '<i class="fa-solid fa-circle-info"></i>';
    if (type === 'warning') icon = '<i class="fa-solid fa-triangle-exclamation"></i>';
    if (type === 'error') icon = '<i class="fa-solid fa-circle-xmark"></i>';

    contentDiv.innerHTML = `${icon} <span>${text}</span>`;
    messageGroup.appendChild(contentDiv);
    chatContainer.appendChild(messageGroup);
    scrollToBottom();
}

function scrollToBottom() {
    chatContainer.scrollTo({ top: chatContainer.scrollHeight, behavior: 'smooth' });
}

document.addEventListener('DOMContentLoaded', init);
