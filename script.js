/**
 * Mini Copilot - Professional AI Coding Assistant
 * Stable Version for Gemini 1.5 Flash Latest
 */

document.addEventListener('DOMContentLoaded', () => {
    // --- Configuration ---
    const API_MODEL = 'gemini-1.5-flash-latest';
    const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${API_MODEL}:generateContent`;

    // --- State ---
    let apiKey = localStorage.getItem('gemini_api_key') || '';
    let chatHistory = JSON.parse(localStorage.getItem('mc_history') || '[]');
    let controller = null;

    // --- UI Elements ---
    const ui = {
        input: document.getElementById('user-input') || document.getElementById('prompt-input'),
        send: document.getElementById('send-btn'),
        stop: document.getElementById('stop-btn'),
        chat: document.getElementById('chat-container'),
        modal: document.getElementById('settings-modal'),
        apiKeyInput: document.getElementById('api-key-input'),
        historyList: document.getElementById('history-list'),
        newChat: document.getElementById('new-chat-btn'),
        langBtn: document.getElementById('lang-btn'),
        langText: document.getElementById('lang-text')
    };

    // --- Core Logic ---
    async function handleSend(customText = null) {
        const text = customText || ui.input.value.trim();
        if (!text) return;

        if (!apiKey) {
            if (ui.modal) ui.modal.style.display = 'flex';
            return;
        }

        // Clear empty state
        const emptyState = document.getElementById('empty-state');
        if (emptyState) emptyState.remove();

        addMessage('user', text);
        if (!customText) {
            ui.input.value = '';
            ui.input.style.height = 'auto';
        }

        if (ui.send) ui.send.disabled = true;
        if (ui.send) ui.send.style.display = 'none';
        if (ui.stop) ui.stop.style.display = 'block';

        controller = new AbortController();

        try {
            // Simplified JSON payload for v1beta as per requirements
            const response = await fetch(`${API_URL}?key=${apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                        parts: [{ text: "You are an expert AI pair programmer. Provide clear, technical, and concise solutions.\n\n" + text }]
                    }]
                }),
                signal: controller.signal
            });

            const data = await response.json();
            if (!response.ok) throw new Error(data.error?.message || 'API Error');

            const reply = data.candidates[0].content.parts[0].text;
            
            // Professional Typewriter Effect
            await streamResponse(reply);

            // Update session history
            if (!customText) {
                chatHistory.unshift({ title: text.substring(0, 30) + '...', date: new Date().toISOString() });
                localStorage.setItem('mc_history', JSON.stringify(chatHistory.slice(0, 10)));
                renderHistory();
            }

        } catch (err) {
            if (err.name !== 'AbortError') {
                addMessage('bot', "⚠️ **Error:** " + err.message);
            }
        } finally {
            if (ui.send) ui.send.style.display = 'flex';
            if (ui.stop) ui.stop.style.display = 'none';
            if (ui.send) ui.send.disabled = (ui.input ? ui.input.value.trim() : '') === '';
            controller = null;
        }
    }

    // --- UI Helpers ---
    function addMessage(sender, text) {
        if (!ui.chat) return;
        const div = document.createElement('div');
        div.className = `msg ${sender}`;
        div.innerHTML = `
            <div class="avatar-circle">${sender === 'user' ? 'U' : 'AI'}</div>
            <div class="content">${marked.parse(text)}</div>
        `;
        ui.chat.appendChild(div);
        div.querySelectorAll('pre code').forEach(hljs.highlightElement);
        injectCopyButtons(div);
        ui.chat.scrollTop = ui.chat.scrollHeight;
    }

    async function streamResponse(text) {
        if (!ui.chat) return;
        const div = document.createElement('div');
        div.className = 'msg bot';
        div.innerHTML = `<div class="avatar-circle">AI</div><div class="content"></div>`;
        ui.chat.appendChild(div);
        const content = div.querySelector('.content');

        let current = "";
        const chunks = text.split(/(\s+)/);
        for (let chunk of chunks) {
            if (!controller) break;
            current += chunk;
            content.innerHTML = marked.parse(current + "█");
            content.querySelectorAll('pre code').forEach(hljs.highlightElement);
            ui.chat.scrollTop = ui.chat.scrollHeight;
            await new Promise(r => setTimeout(r, 15));
        }
        content.innerHTML = marked.parse(text);
        content.querySelectorAll('pre code').forEach(hljs.highlightElement);
        injectCopyButtons(div);
        ui.chat.scrollTop = ui.chat.scrollHeight;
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
            const btn = document.createElement('button');
            btn.className = 'copy-btn';
            btn.innerText = 'Copy';
            btn.onclick = () => {
                const code = pre.querySelector('code');
                if (code) {
                    navigator.clipboard.writeText(code.innerText);
                    btn.innerText = 'Copied!';
                    setTimeout(() => btn.innerText = 'Copy', 2000);
                }
            };
            pre.appendChild(btn);
        });
    }

    // --- Listeners ---
    if (ui.input) {
        ui.input.addEventListener('input', function() {
            this.style.height = 'auto';
            this.style.height = this.scrollHeight + 'px';
            if (ui.send) ui.send.disabled = !this.value.trim();
        });

        ui.input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
            }
        });
    }

    if (ui.send) ui.send.addEventListener('click', () => handleSend());
    if (ui.stop) ui.stop.addEventListener('click', () => controller?.abort());
    if (ui.newChat) ui.newChat.addEventListener('click', () => location.reload());

    if (ui.langBtn) {
        ui.langBtn.addEventListener('click', () => {
            // Placeholder for language toggle logic
            alert("Language switching coming soon!");
        });
    }

    const settingsBtn = document.getElementById('settings-btn');
    if (settingsBtn) {
        settingsBtn.addEventListener('click', () => {
            if (ui.apiKeyInput) ui.apiKeyInput.value = apiKey;
            if (ui.modal) ui.modal.style.display = 'flex';
        });
    }

    const closeModal = document.getElementById('close-modal');
    if (closeModal) closeModal.addEventListener('click', () => {
        if (ui.modal) ui.modal.style.display = 'none';
    });

    const saveKeyBtn = document.getElementById('save-key');
    if (saveKeyBtn) {
        saveKeyBtn.addEventListener('click', () => {
            if (ui.apiKeyInput) {
                apiKey = ui.apiKeyInput.value.trim();
                localStorage.setItem('gemini_api_key', apiKey);
            }
            if (ui.modal) ui.modal.style.display = 'none';
        });
    }

    document.querySelectorAll('.action-card').forEach(card => {
        card.addEventListener('click', () => handleSend(card.dataset.prompt));
    });

    // Initialize
    renderHistory();
});
