document.addEventListener('DOMContentLoaded', () => {
    let apiKey = localStorage.getItem('gemini_api_key') || '';
    let chatHistory = JSON.parse(localStorage.getItem('mc_history') || '[]');
    let selectedLang = localStorage.getItem('selectedLang') || 'English';
    let controller = null;

    const ui = {
        input: document.getElementById('user-input'),
        send: document.getElementById('send-btn'),
        stop: document.getElementById('stop-btn'),
        chat: document.getElementById('chat-container'),
        empty: document.getElementById('empty-state'),
        modal: document.getElementById('settings-modal'),
        apiKeyInput: document.getElementById('api-key-input'),
        historyList: document.getElementById('history-list'),
        langTrigger: document.getElementById('lang-trigger'),
        langText: document.getElementById('current-lang-text'),
        langMenu: document.getElementById('lang-menu')
    };

    const SYSTEM_INSTRUCTION = "You are Mini Copilot, an elite AI pair programmer. Provide concise, professional, and production-ready code solutions. Use Markdown for all code blocks. If the user asks in Tamil, respond in Tamil where appropriate, but keep code in English.";

    // --- Core Logic ---

    async function handleSend(customText = null) {
        if (!apiKey) {
            addMessage('bot', "⚠️ **API Key Missing:** Please set your Groq API Key in **Settings** (⚙️) before sending a message.");
            ui.modal.style.display = 'flex';
            ui.apiKeyInput.focus();
            return;
        }

        const text = customText || ui.input.value.trim();
        if (!text) return;

        // Remove empty state on first message
        const emptyState = document.getElementById('empty-state');
        if (emptyState) {
            emptyState.remove();
        }

        // Add user message to UI
        addMessage('user', text);

        // Reset input
        if (!customText) {
            ui.input.value = '';
            ui.input.style.height = 'auto';
        }

        // Toggle buttons
        ui.send.disabled = true;
        ui.send.style.display = 'none';
        ui.stop.style.display = 'block';

        controller = new AbortController();

        // Show thinking state
        const thinkingId = showThinkingState();

        try {
            // Groq API Endpoint (OpenAI-compatible)
            const response = await fetch(`https://api.groq.com/openai/v1/chat/completions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: "llama-3.3-70b-versatile",
                    messages: [
                        { 
                            role: "system", 
                            content: `${SYSTEM_INSTRUCTION} You must respond in ${selectedLang} language.` 
                        },
                        { role: "user", content: text }
                    ]
                }),
                signal: controller.signal
            });

            const data = await response.json();

            // Remove thinking state before streaming starts
            removeThinkingState(thinkingId);

            if (!response.ok) {
                throw new Error(data.error?.message || 'API Error');
            }

            const reply = data.choices[0].message.content;

            // Stream the response for a premium feel
            await streamResponse(reply);

            // Update History
            if (!customText) {
                const historyItem = {
                    title: text.substring(0, 40) + (text.length > 40 ? '...' : ''),
                    date: new Date().toISOString()
                };
                chatHistory.unshift(historyItem);
                localStorage.setItem('mc_history', JSON.stringify(chatHistory.slice(0, 15)));
                renderHistory();
            }

        } catch (err) {
            removeThinkingState(thinkingId);
            if (err.name !== 'AbortError') {
                addMessage('bot', "⚠️ **Error:** " + err.message);
            }
        } finally {
            ui.send.style.display = 'flex';
            ui.stop.style.display = 'none';
            ui.send.disabled = ui.input.value.trim() === '';
            controller = null;
        }
    }

    function addMessage(sender, text) {
        const div = document.createElement('div');
        div.className = `msg ${sender}`;
        div.innerHTML = `
            <div class="avatar-circle">${sender === 'user' ? 'U' : 'AI'}</div>
            <div class="content">${marked.parse(text)}</div>
        `;
        ui.chat.appendChild(div);
        div.querySelectorAll('pre code').forEach(block => hljs.highlightElement(block));
        injectCopyButtons(div);
        ui.chat.scrollTop = ui.chat.scrollHeight;
    }

    function showThinkingState() {
        const id = 'thinking-' + Date.now();
        const div = document.createElement('div');
        div.className = 'msg bot';
        div.id = id;
        div.innerHTML = `
            <div class="avatar-circle">AI</div>
            <div class="content">
                <div class="thinking-dots">
                    <div class="dot"></div>
                    <div class="dot"></div>
                    <div class="dot"></div>
                </div>
            </div>
        `;
        ui.chat.appendChild(div);
        ui.chat.scrollTop = ui.chat.scrollHeight;
        return id;
    }

    function removeThinkingState(id) {
        const el = document.getElementById(id);
        if (el) el.remove();
    }

    async function streamResponse(text) {
        const div = document.createElement('div');
        div.className = 'msg bot';
        div.innerHTML = `<div class="avatar-circle">AI</div><div class="content"></div>`;
        ui.chat.appendChild(div);
        const content = div.querySelector('.content');

        let current = "";
        const words = text.split(/(\s+)/);

        for (let word of words) {
            if (!controller) break;
            current += word;
            content.innerHTML = marked.parse(current + "█");
            content.querySelectorAll('pre code').forEach(block => hljs.highlightElement(block));
            ui.chat.scrollTop = ui.chat.scrollHeight;
            await new Promise(r => setTimeout(r, 10));
        }

        content.innerHTML = marked.parse(text);
        content.querySelectorAll('pre code').forEach(block => hljs.highlightElement(block));
        injectCopyButtons(div);
    }

    function renderHistory() {
        if (!ui.historyList) return;
        ui.historyList.innerHTML = chatHistory.map(item => `
            <div class="history-item">
                <span>🕒</span>
                <span>${item.title}</span>
            </div>
        `).join('');
    }

    function injectCopyButtons(container) {
        container.querySelectorAll('pre').forEach(pre => {
            if (pre.querySelector('.copy-btn')) return;
            const btn = document.createElement('button');
            btn.className = 'copy-btn';
            btn.innerText = 'Copy';
            btn.onclick = () => {
                navigator.clipboard.writeText(pre.querySelector('code').innerText);
                btn.innerText = 'Copied!';
                setTimeout(() => btn.innerText = 'Copy', 2000);
            };
            pre.appendChild(btn);
        });
    }

    function attachQuickActionListeners() {
        document.querySelectorAll('.action-card').forEach(card => {
            card.onclick = () => handleSend(card.dataset.prompt);
        });
    }

    // --- Event Listeners ---
    ui.input.addEventListener('input', function () {
        this.style.height = 'auto';
        this.style.height = this.scrollHeight + 'px';
        ui.send.disabled = !this.value.trim();
    });

    ui.input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    });

    ui.send.addEventListener('click', () => handleSend());
    ui.stop.addEventListener('click', () => controller?.abort());

    document.getElementById('settings-btn').addEventListener('click', () => {
        ui.apiKeyInput.value = apiKey;
        ui.modal.style.display = 'flex';
    });

    document.getElementById('close-modal').addEventListener('click', () => ui.modal.style.display = 'none');
    document.getElementById('close-modal-x').addEventListener('click', () => ui.modal.style.display = 'none');

    document.getElementById('save-key').addEventListener('click', () => {
        const newKey = ui.apiKeyInput.value.trim();
        if (newKey) {
            apiKey = newKey;
            localStorage.setItem('gemini_api_key', newKey);
            ui.modal.style.display = 'none';
            addMessage('bot', "✅ **Settings Saved:** Your API key has been updated successfully.");
        } else {
            alert("Please enter a valid API key.");
        }
    });

    document.getElementById('new-chat-btn').addEventListener('click', () => {
        ui.chat.innerHTML = `<div class="empty-state" id="empty-state"><h1>How can I help you today?</h1><div class="quick-actions">
            <div class="action-card" data-prompt="Write a Python script."><span class="action-icon">🚀</span><strong>Write Code</strong></div>
            <div class="action-card" data-prompt="Debug this code: "><span class="action-icon">🐞</span><strong>Debug</strong></div>
            <div class="action-card" data-prompt="Explain this: "><span class="action-icon">📝</span><strong>Explain Logic</strong></div>
            <div class="action-card" data-prompt="Refactor this: "><span class="action-icon">✨</span><strong>Refactor</strong></div>
        </div></div>`;
        attachQuickActionListeners();
        ui.input.value = ''; ui.send.disabled = true;
    });

    ui.langTrigger?.addEventListener('click', (e) => {
        e.stopPropagation();
        const isVisible = ui.langMenu.style.display === 'block';
        ui.langMenu.style.display = isVisible ? 'none' : 'block';
    });

    document.querySelectorAll('.dropdown-item').forEach(item => {
        item.addEventListener('click', () => {
            selectedLang = item.dataset.lang;
            if (ui.langText) ui.langText.innerText = selectedLang;
            ui.langMenu.style.display = 'none';
            localStorage.setItem('selectedLang', selectedLang);
        });
    });

    window.addEventListener('click', () => {
        if (ui.langMenu) ui.langMenu.style.display = 'none';
    });

    attachQuickActionListeners();
    renderHistory();
});
