/* login.js — WipeChat Entry Screen v2 */
(function () {
    'use strict';

    const form = document.getElementById('login-form');
    const userInput = document.getElementById('username');
    const ipInput = document.getElementById('ip-address');
    const connectBtn = document.getElementById('connect-btn');
    const userError = document.getElementById('username-error');
    const ipError = document.getElementById('ip-error');
    const spotlight = document.getElementById('spotlight');

    // ---- Mouse Spotlight (ReactBits aurora follow) ----
    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let currentX = mouseX;
    let currentY = mouseY;
    let rafId;

    document.addEventListener('mousemove', (e) => {
        mouseX = e.clientX;
        mouseY = e.clientY;
    });

    function animateSpotlight() {
        currentX += (mouseX - currentX) * 0.08;
        currentY += (mouseY - currentY) * 0.08;
        if (spotlight) {
            spotlight.style.left = currentX + 'px';
            spotlight.style.top = currentY + 'px';
        }
        rafId = requestAnimationFrame(animateSpotlight);
    }

    animateSpotlight();

    // ---- Animated Particle Canvas ----
    const canvas = document.getElementById('bg-canvas');
    const ctx = canvas.getContext('2d');

    const particles = [];

    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }

    function initParticles() {
        particles.length = 0;
        const count = Math.min(70, Math.floor((canvas.width * canvas.height) / 16000));
        for (let i = 0; i < count; i++) {
            particles.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                vx: (Math.random() - 0.5) * 0.35,
                vy: (Math.random() - 0.5) * 0.35,
                size: Math.random() * 1.8 + 0.4,
                hue: Math.random() < 0.65 ? 270 : 187, // purple or cyan
                opacity: Math.random() * 0.5 + 0.15
            });
        }
    }

    function drawGrid() {
        const spacing = 70;
        ctx.lineWidth = 0.5;
        for (let x = 0; x < canvas.width; x += spacing) {
            ctx.strokeStyle = '#a855f706';
            ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
        }
        for (let y = 0; y < canvas.height; y += spacing) {
            ctx.strokeStyle = '#06b6d406';
            ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
        }
    }

    function animateParticles() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawGrid();

        particles.forEach(p => {
            p.x += p.vx;
            p.y += p.vy;
            if (p.x < 0) p.x = canvas.width;
            if (p.x > canvas.width) p.x = 0;
            if (p.y < 0) p.y = canvas.height;
            if (p.y > canvas.height) p.y = 0;

            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fillStyle = `hsla(${p.hue}, 80%, 70%, ${p.opacity})`;
            ctx.fill();
        });

        // Draw connection lines
        for (let i = 0; i < particles.length; i++) {
            for (let j = i + 1; j < particles.length; j++) {
                const dx = particles[i].x - particles[j].x;
                const dy = particles[i].y - particles[j].y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 100) {
                    ctx.beginPath();
                    ctx.moveTo(particles[i].x, particles[i].y);
                    ctx.lineTo(particles[j].x, particles[j].y);
                    const alpha = 0.07 * (1 - dist / 100);
                    ctx.strokeStyle = `rgba(168, 85, 247, ${alpha})`;
                    ctx.lineWidth = 0.5;
                    ctx.stroke();
                }
            }
        }

        requestAnimationFrame(animateParticles);
    }

    function startCanvas() {
        resizeCanvas();
        initParticles();
        animateParticles();
    }

    window.addEventListener('resize', () => { resizeCanvas(); initParticles(); });
    startCanvas();

    // ---- Magnetic button effect ----
    connectBtn.addEventListener('mousemove', (e) => {
        const rect = connectBtn.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const dx = (e.clientX - centerX) * 0.15;
        const dy = (e.clientY - centerY) * 0.15;
        connectBtn.style.transform = `translateY(-2px) scale(1.01) translate(${dx}px, ${dy}px)`;
    });

    connectBtn.addEventListener('mouseleave', () => {
        connectBtn.style.transform = '';
    });

    // ---- Validation ----
    const USERNAME_RE = /^[a-zA-Z0-9]{1,20}$/;
    const IPV4_RE = /^(25[0-5]|2[0-4]\d|[01]?\d\d?)\.(25[0-5]|2[0-4]\d|[01]?\d\d?)\.(25[0-5]|2[0-4]\d|[01]?\d\d?)\.(25[0-5]|2[0-4]\d|[01]?\d\d?)$/;

    function setError(input, errorEl, msg) {
        errorEl.textContent = msg;
        input.classList.add('error');
        input.setAttribute('aria-invalid', 'true');
        // Shake animation
        input.style.animation = 'none';
        input.offsetHeight; // reflow
        input.style.animation = 'shake 0.4s ease';
    }

    function clearError(input, errorEl) {
        errorEl.textContent = '';
        input.classList.remove('error');
        input.removeAttribute('aria-invalid');
    }

    // Add shake keyframes dynamically
    const shakeStyle = document.createElement('style');
    shakeStyle.textContent = `
    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      20% { transform: translateX(-6px); }
      40% { transform: translateX(6px); }
      60% { transform: translateX(-4px); }
      80% { transform: translateX(4px); }
    }
  `;
    document.head.appendChild(shakeStyle);

    function validateForm() {
        let valid = true;
        const username = userInput.value.trim();
        const ip = ipInput.value.trim();

        if (!username) {
            setError(userInput, userError, '⚠ Username is required');
            valid = false;
        } else if (!USERNAME_RE.test(username)) {
            setError(userInput, userError, '⚠ Alphanumeric only, 1–20 characters');
            valid = false;
        } else {
            clearError(userInput, userError);
        }

        if (!ip) {
            setError(ipInput, ipError, '⚠ IP address is required');
            valid = false;
        } else if (!IPV4_RE.test(ip)) {
            setError(ipInput, ipError, '⚠ Enter a valid IPv4 (e.g. 192.168.1.1)');
            valid = false;
        } else {
            clearError(ipInput, ipError);
        }

        return valid;
    }

    userInput.addEventListener('input', () => clearError(userInput, userError));
    ipInput.addEventListener('input', () => clearError(ipInput, ipError));

    form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!validateForm()) return;

        const username = userInput.value.trim();
        const ip = ipInput.value.trim();

        sessionStorage.setItem('wc_username', username);
        sessionStorage.setItem('wc_room', ip);

        connectBtn.classList.add('loading');
        connectBtn.disabled = true;

        setTimeout(() => { window.location.href = 'chat.html'; }, 500);
    });

    // Pre-fill
    const savedUser = sessionStorage.getItem('wc_username');
    const savedIP = sessionStorage.getItem('wc_room');
    if (savedUser) userInput.value = savedUser;
    if (savedIP) ipInput.value = savedIP;
})();
