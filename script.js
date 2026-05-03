document.addEventListener('DOMContentLoaded', () => {
    let apiKey = localStorage.getItem('gemini_api_key') || '';
    let chatHistory = JSON.parse(localStorage.getItem('mc_history') || '[]');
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
        langBtn: document.getElementById('lang-btn')
    };

    const SYSTEM_INSTRUCTION = "You are Mini Copilot, an elite AI pair programmer. Provide concise, professional, and production-ready code solutions. Use Markdown for all code blocks. If the user asks in Tamil, respond in Tamil where appropriate, but keep code in English.";

    // --- Core Logic ---

    async function handleSend(customText = null) {
        const text = customText || ui.input.value.trim();
        if (!text) return;

        if (!apiKey) {
            ui.modal.style.display = 'flex';
            return;
        }

        // Remove empty state on first message
        if (ui.empty && ui.empty.parentNode) {
            ui.empty.remove();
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
            // Prepare the prompt with system instructions
            const fullPrompt = `${SYSTEM_INSTRUCTION}\n\nUser: ${text}`;
            
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: fullPrompt }] }]
                }),
                signal: controller.signal
            });

            const data = await response.json();
            
            // Remove thinking state before streaming starts
            removeThinkingState(thinkingId);

            if (!response.ok) {
                throw new Error(data.error?.message || 'API Error');
            }

            const reply = data.candidates[0].content.parts[0].text;
            
            // Stream the response for a premium feel
            await streamResponse(reply);

            // Update History (only for manual inputs)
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
        
        // Apply syntax highlighting
        div.querySelectorAll('pre code').forEach(block => {
            hljs.highlightElement(block);
        });
        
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
            if (!controller) break; // Handle stop button
            current += word;
            content.innerHTML = marked.parse(current + "█");
            
            // Re-highlight blocks periodically or at the end
            content.querySelectorAll('pre code').forEach(block => {
                hljs.highlightElement(block);
            });
            
            ui.chat.scrollTop = ui.chat.scrollHeight;
            // Delay for typewriter effect
            await new Promise(r => setTimeout(r, 10));
        }
        
        // Final render without the cursor
        content.innerHTML = marked.parse(text);
        content.querySelectorAll('pre code').forEach(block => {
            hljs.highlightElement(block);
        });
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
                const code = pre.querySelector('code').innerText;
                navigator.clipboard.writeText(code);
                btn.innerText = 'Copied!';
                setTimeout(() => btn.innerText = 'Copy', 2000);
            };
            pre.appendChild(btn);
        });
    }

    // --- Event Listeners ---

    ui.input.addEventListener('input', function() {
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
    ui.stop.addEventListener('click', () => {
        if (controller) {
            controller.abort();
        }
    });

    // Settings Modal
    document.getElementById('settings-btn').addEventListener('click', () => {
        ui.apiKeyInput.value = apiKey;
        ui.modal.style.display = 'flex';
    });

    document.getElementById('close-modal').addEventListener('click', () => {
        ui.modal.style.display = 'none';
    });

    document.getElementById('save-key').addEventListener('click', () => {
        apiKey = ui.apiKeyInput.value.trim();
        localStorage.setItem('gemini_api_key', apiKey);
        ui.modal.style.display = 'none';
    });

    // New Chat
    document.getElementById('new-chat-btn').addEventListener('click', () => {
        location.reload();
    });

    // Quick Actions
    document.querySelectorAll('.action-card').forEach(card => {
        card.addEventListener('click', () => {
            handleSend(card.dataset.prompt);
        });
    });

    // Language Toggle (Visual feedback only for now)
    if (ui.langBtn) {
        ui.langBtn.addEventListener('click', () => {
            const langText = document.getElementById('lang-text');
            if (langText.innerText === 'தமிழ்') {
                langText.innerText = 'English';
            } else {
                langText.innerText = 'தமிழ்';
            }
        });
    }

    // Initialize History
    renderHistory();
});
