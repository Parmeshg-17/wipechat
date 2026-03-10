/* chat.js — WipeChat Room Client Logic */
(function () {
    'use strict';

    // ---- Read session state ----
    const username = sessionStorage.getItem('wc_username');
    const room = sessionStorage.getItem('wc_room');

    if (!username || !room) {
        window.location.href = 'index.html';
        return;
    }

    // ---- DOM refs ----
    const sidebarEl = document.getElementById('sidebar');
    const sidebarOverlay = document.getElementById('sidebar-overlay');
    const hamburgerBtn = document.getElementById('hamburger-btn');
    const sidebarRoomCode = document.getElementById('sidebar-room-code');
    const topbarRoomCode = document.getElementById('topbar-room-code');
    const topbarUsername = document.getElementById('topbar-username');
    const sidebarUsername = document.getElementById('sidebar-username');
    const userCountEl = document.getElementById('user-count');
    const userListEl = document.getElementById('user-list');
    const messageFeed = document.getElementById('message-feed');
    const feedIntro = document.getElementById('feed-intro');
    const messageInput = document.getElementById('message-input');
    const sendBtn = document.getElementById('send-btn');
    const clearBtn = document.getElementById('clear-btn');
    const leaveBtn = document.getElementById('leave-btn');
    const imgUpload = document.getElementById('img-upload');
    const fileUpload = document.getElementById('file-upload');
    const charCount = document.getElementById('msg-char-count');
    const attachBtn = document.getElementById('attach-btn');
    const attachDropdown = document.getElementById('attach-dropdown');
    const attachWrap = document.getElementById('attach-wrap');
    const typingIndicator = document.getElementById('typing-indicator');
    const typingText = document.getElementById('typing-text');

    // Upload modal refs
    const uploadModal = document.getElementById('upload-modal');
    const uploadModalName = document.getElementById('upload-modal-name');
    const uploadModalSize = document.getElementById('upload-modal-size');
    const uploadModalIcon = document.getElementById('upload-modal-icon');
    const uploadProgressBar = document.getElementById('upload-progress-bar');
    const uploadModalPct = document.getElementById('upload-modal-pct');
    const uploadCancelBtn = document.getElementById('upload-cancel-btn');

    // ---- Set initial UI ----
    document.title = `WipeChat — ${room}`;
    sidebarRoomCode.textContent = room;
    topbarRoomCode.textContent = room;
    topbarUsername.textContent = username;
    sidebarUsername.textContent = username;

    // ---- Toast notifications ----
    const toastContainer = document.createElement('div');
    toastContainer.id = 'toast-container';
    document.body.appendChild(toastContainer);

    function showToast(message, type = 'info', duration = 3500) {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        toastContainer.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.3s ease';
            setTimeout(() => toast.remove(), 300);
        }, duration);
    }

    // ---- Socket.io connection ----
    const socket = io({ transports: ['websocket'] });

    socket.on('connect', () => {
        socket.emit('join', { username, room });
    });

    socket.on('connect_error', () => {
        showToast('⚠ Connection error. Retrying…', 'error');
    });

    socket.on('error', ({ message }) => {
        showToast('⚠ ' + message, 'error');
    });

    // ---- Incoming events ----
    socket.on('message', ({ sender, content, timestamp }) => {
        renderMessage(sender, content, timestamp, false);
    });

    socket.on('image', ({ sender, dataUrl, timestamp }) => {
        renderImage(sender, dataUrl, timestamp);
    });

    socket.on('file', ({ sender, filename, size, mimetype, url, timestamp }) => {
        renderFile(sender, filename, size, mimetype, url, timestamp);
    });

    // ---- Typing indicator ----
    const typers = new Set();

    function updateTypingUI() {
        if (typers.size === 0) {
            typingIndicator.classList.remove('visible');
            return;
        }
        typingIndicator.classList.add('visible');
        const names = [...typers];
        if (names.length === 1) {
            typingText.textContent = `${names[0]} is typing`;
        } else if (names.length === 2) {
            typingText.textContent = `${names[0]} and ${names[1]} are typing`;
        } else {
            typingText.textContent = `${names.length} people are typing`;
        }
    }

    socket.on('typing', ({ username: typingUser }) => {
        typers.add(typingUser);
        updateTypingUI();
    });

    socket.on('stopTyping', ({ username: typingUser }) => {
        typers.delete(typingUser);
        updateTypingUI();
    });

    socket.on('system', ({ content, timestamp }) => {
        renderSystem(content, timestamp);
    });

    socket.on('userCount', ({ count, users }) => {
        userCountEl.textContent = count;
        renderUserList(users);
    });

    socket.on('userList', ({ users }) => {
        renderUserList(users);
        userCountEl.textContent = users.length;
    });

    // ---- Render helpers ----
    function formatTime(iso) {
        try {
            const d = new Date(iso);
            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch { return ''; }
    }

    function formatSize(bytes) {
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    function fileIcon(mimetype, filename) {
        if (!mimetype && !filename) return '📄';
        const mt = (mimetype || '').toLowerCase();
        const ext = ((filename || '').split('.').pop() || '').toLowerCase();
        if (mt.startsWith('image/')) return '🖼️';
        if (mt.startsWith('video/')) return '🎬';
        if (mt.startsWith('audio/')) return '🎵';
        if (mt.includes('pdf') || ext === 'pdf') return '📕';
        if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return '🗜️';
        if (['doc', 'docx'].includes(ext)) return '📝';
        if (['xls', 'xlsx', 'csv'].includes(ext)) return '📊';
        if (['ppt', 'pptx'].includes(ext)) return '📊';
        if (['js', 'ts', 'py', 'java', 'cpp', 'c', 'html', 'css', 'json'].includes(ext)) return '💻';
        if (['txt', 'md', 'log'].includes(ext)) return '📃';
        return '📄';
    }

    function removeFeedIntro() {
        if (feedIntro && feedIntro.parentElement) {
            feedIntro.style.opacity = '0';
            feedIntro.style.transition = 'opacity 0.3s ease';
            setTimeout(() => feedIntro.remove(), 300);
        }
    }

    function createMessageWrapper(sender, timestamp, isOwn) {
        const item = document.createElement('div');
        item.className = `message-item ${isOwn ? 'own' : 'other'}`;

        const meta = document.createElement('div');
        meta.className = 'message-meta';

        const senderEl = document.createElement('span');
        senderEl.className = 'message-sender';
        senderEl.textContent = isOwn ? 'You' : sender;

        const timeEl = document.createElement('span');
        timeEl.className = 'message-time';
        timeEl.textContent = formatTime(timestamp);

        meta.appendChild(senderEl);
        meta.appendChild(timeEl);
        item.appendChild(meta);

        return item;
    }

    function renderMessage(sender, content, timestamp, isOwn) {
        removeFeedIntro();
        if (typeof isOwn !== 'boolean') isOwn = (sender === username);

        const item = createMessageWrapper(sender, timestamp, isOwn);

        const bubble = document.createElement('div');
        bubble.className = 'message-bubble';
        bubble.textContent = content;

        item.appendChild(bubble);
        messageFeed.appendChild(item);
        scrollToBottom();
    }

    function renderImage(sender, dataUrl, timestamp) {
        removeFeedIntro();
        const isOwn = sender === username;

        const item = createMessageWrapper(sender, timestamp, isOwn);

        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = `Image shared by ${sender}`;
        img.className = 'message-img';
        img.loading = 'lazy';
        img.addEventListener('click', () => window.open(dataUrl, '_blank'));

        item.appendChild(img);
        messageFeed.appendChild(item);
        scrollToBottom();
    }

    function renderFile(sender, filename, size, mimetype, url, timestamp) {
        removeFeedIntro();
        const isOwn = sender === username;

        const item = createMessageWrapper(sender, timestamp, isOwn);

        const card = document.createElement('div');
        card.className = 'file-card';

        const icon = document.createElement('div');
        icon.className = 'file-card-icon';
        icon.textContent = fileIcon(mimetype, filename);

        const info = document.createElement('div');
        info.className = 'file-card-info';

        const name = document.createElement('div');
        name.className = 'file-card-name';
        name.textContent = filename;
        name.title = filename;

        const sizeBadge = document.createElement('div');
        sizeBadge.className = 'file-card-size';
        sizeBadge.textContent = formatSize(size);

        info.appendChild(name);
        info.appendChild(sizeBadge);

        const dlBtn = document.createElement('a');
        dlBtn.className = 'file-card-dl';
        dlBtn.href = url;
        dlBtn.download = filename;
        dlBtn.setAttribute('aria-label', `Download ${filename}`);
        dlBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;

        card.appendChild(icon);
        card.appendChild(info);
        card.appendChild(dlBtn);

        item.appendChild(card);
        messageFeed.appendChild(item);
        scrollToBottom();
    }

    function renderSystem(content, timestamp) {
        const el = document.createElement('div');
        el.className = 'system-message';
        el.textContent = content;
        el.setAttribute('aria-label', `System: ${content} at ${formatTime(timestamp)}`);
        messageFeed.appendChild(el);
        scrollToBottom();
    }

    function renderUserList(users) {
        userListEl.innerHTML = '';
        users.forEach(uname => {
            const li = document.createElement('li');
            li.className = 'user-list-item' + (uname === username ? ' is-you' : '');
            li.textContent = uname === username ? `${uname} (you)` : uname;
            userListEl.appendChild(li);
        });
    }

    function scrollToBottom() {
        requestAnimationFrame(() => {
            messageFeed.scrollTop = messageFeed.scrollHeight;
        });
    }

    // ---- Send message ----
    function sendMessage() {
        const text = messageInput.value.trim();
        if (!text) return;
        if (text.length > 1000) {
            showToast('⚠ Message too long (max 1000 characters)', 'error');
            return;
        }
        socket.emit('message', { content: text });
        messageInput.value = '';
        updateCharCount();
        messageInput.style.height = 'auto';
        messageInput.focus();
    }

    // ---- Typing emit logic ----
    let typingTimeout = null;
    let isTyping = false;

    function emitTyping() {
        if (!isTyping) {
            isTyping = true;
            socket.emit('typing');
        }
        clearTimeout(typingTimeout);
        typingTimeout = setTimeout(emitStopTyping, 2500);
    }

    function emitStopTyping() {
        if (isTyping) {
            isTyping = false;
            socket.emit('stopTyping');
        }
    }

    sendBtn.addEventListener('click', () => { emitStopTyping(); sendMessage(); });

    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            emitStopTyping();
            sendMessage();
        }
    });

    messageInput.addEventListener('input', () => {
        messageInput.style.height = 'auto';
        messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + 'px';
        updateCharCount();
        if (messageInput.value.trim()) emitTyping();
        else emitStopTyping();
    });

    messageInput.addEventListener('blur', emitStopTyping);

    function updateCharCount() {
        const len = messageInput.value.length;
        if (len === 0) {
            charCount.textContent = '';
            charCount.className = 'char-count';
        } else if (len >= 950) {
            charCount.textContent = `${len}/1000`;
            charCount.className = 'char-count at-limit';
        } else if (len >= 800) {
            charCount.textContent = `${len}/1000`;
            charCount.className = 'char-count near-limit';
        } else {
            charCount.textContent = `${len}`;
            charCount.className = 'char-count';
        }
    }

    // ---- Attachment dropdown toggle ----
    attachBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = attachDropdown.classList.toggle('open');
        attachBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    document.addEventListener('click', (e) => {
        if (!attachWrap.contains(e.target)) {
            attachDropdown.classList.remove('open');
            attachBtn.setAttribute('aria-expanded', 'false');
        }
    });

    // ---- Upload logic ----
    const MAX_SIZE = 50 * 1024 * 1024; // 50 MB
    let activeXHR = null;

    function showUploadModal(file) {
        const isImage = file.type.startsWith('image/');
        uploadModalIcon.textContent = fileIcon(file.type, file.name);
        uploadModalName.textContent = file.name;
        uploadModalSize.textContent = formatSize(file.size);
        uploadProgressBar.style.width = '0%';
        uploadModalPct.textContent = '0%';
        uploadModal.classList.add('visible');
        uploadModal.setAttribute('aria-hidden', 'false');
    }

    function hideUploadModal() {
        uploadModal.classList.remove('visible');
        uploadModal.setAttribute('aria-hidden', 'true');
        uploadProgressBar.style.width = '0%';
        uploadModalPct.textContent = '0%';
    }

    function uploadFile(file) {
        if (file.size > MAX_SIZE) {
            showToast('⚠ File too large — max 50 MB', 'error');
            return;
        }

        showUploadModal(file);

        const formData = new FormData();
        formData.append('file', file);
        formData.append('username', username);
        formData.append('room', room);

        const xhr = new XMLHttpRequest();
        activeXHR = xhr;

        xhr.upload.addEventListener('progress', (e) => {
            if (e.lengthComputable) {
                const pct = Math.round((e.loaded / e.total) * 100);
                uploadProgressBar.style.width = `${pct}%`;
                uploadModalPct.textContent = `${pct}%`;
            }
        });

        xhr.addEventListener('load', () => {
            hideUploadModal();
            activeXHR = null;
            if (xhr.status === 413) {
                showToast('⚠ File too large — max 50 MB', 'error');
            } else if (xhr.status !== 200) {
                showToast('⚠ Upload failed. Try again.', 'error');
            }
            // Server broadcasts the file event — no need to emit separately
        });

        xhr.addEventListener('error', () => {
            hideUploadModal();
            activeXHR = null;
            showToast('⚠ Upload failed — network error', 'error');
        });

        xhr.addEventListener('abort', () => {
            hideUploadModal();
            activeXHR = null;
            showToast('Upload cancelled', 'info');
        });

        xhr.open('POST', '/upload');
        xhr.send(formData);
    }

    uploadCancelBtn.addEventListener('click', () => {
        if (activeXHR) activeXHR.abort();
    });

    // Image upload (still keep old socket path for small images)
    imgUpload.addEventListener('change', () => {
        const file = imgUpload.files[0];
        if (!file) return;
        imgUpload.value = '';
        attachDropdown.classList.remove('open');
        attachBtn.setAttribute('aria-expanded', 'false');

        if (!file.type.startsWith('image/')) {
            showToast('⚠ Please select an image file', 'error');
            return;
        }
        // For small images use HTTP upload too (consistent with file handling)
        uploadFile(file);
    });

    // File upload
    fileUpload.addEventListener('change', () => {
        const file = fileUpload.files[0];
        if (!file) return;
        fileUpload.value = '';
        attachDropdown.classList.remove('open');
        attachBtn.setAttribute('aria-expanded', 'false');
        uploadFile(file);
    });

    // ---- Clear chat (local only) ----
    clearBtn.addEventListener('click', () => {
        const msgs = messageFeed.querySelectorAll('.message-item, .system-message');
        msgs.forEach(m => m.remove());

        if (!document.getElementById('feed-intro')) {
            const intro = document.createElement('div');
            intro.className = 'feed-intro';
            intro.id = 'feed-intro';
            intro.innerHTML = `<div class="feed-intro-logo" aria-hidden="true">[~]</div><p>Chat cleared locally. <em>Others can still see their messages.</em></p>`;
            messageFeed.appendChild(intro);
        }
    });

    // ---- Leave room ----
    function leaveRoom() {
        socket.disconnect();
        sessionStorage.removeItem('wc_username');
        sessionStorage.removeItem('wc_room');
        window.location.href = 'index.html';
    }

    leaveBtn.addEventListener('click', leaveRoom);

    // ---- Mobile sidebar ----
    function openSidebar() {
        sidebarEl.classList.add('open');
        sidebarOverlay.classList.add('visible');
        sidebarOverlay.removeAttribute('aria-hidden');
        hamburgerBtn.setAttribute('aria-expanded', 'true');
    }

    function closeSidebar() {
        sidebarEl.classList.remove('open');
        sidebarOverlay.classList.remove('visible');
        sidebarOverlay.setAttribute('aria-hidden', 'true');
        hamburgerBtn.setAttribute('aria-expanded', 'false');
    }

    hamburgerBtn.addEventListener('click', () => {
        sidebarEl.classList.contains('open') ? closeSidebar() : openSidebar();
    });

    sidebarOverlay.addEventListener('click', closeSidebar);

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebarEl.classList.contains('open')) {
            closeSidebar();
        }
    });

    window.addEventListener('beforeunload', () => {
        socket.disconnect();
    });
})();
