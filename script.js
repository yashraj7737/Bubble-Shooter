
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const W = canvas.width;
const H = canvas.height;

const R = 16;
const STEP = 34;
const COLS = 13;

const COLORS = [
    "#ff4d6d",
    "#ffd166",
    "#06d6a0",
    "#4cc9f0",
    "#b517e8"
];

let grid = [];
let score = 0;
let shots = 0;
let level = 1;

let currentColor;
let nextColor;

let projectile = null;
let particles = [];

let gameOver = false;
let won = false;

let animationId;
let lastMouse = { x: W / 2, y: 0 };

const shooter = {
    x: W / 2,
    y: H - 35
};

// Random bubble color
function randomColor() {
    return COLORS[Math.floor(Math.random() * COLORS.length)];
}

// Bubble position
function getBubblePosition(row, col) {
    return {
        x: R + col * STEP + (row % 2 ? STEP / 2 : 0),
        y: R + row * (STEP * 0.86) + 8
    };
}

// Create starting bubbles
function createGrid() {
    grid = [];

    for (let r = 0; r < 6; r++) {
        grid[r] = [];

        for (let c = 0; c < COLS; c++) {
            grid[r][c] = {
                color: randomColor()
            };
        }
    }
}

// Draw glossy bubble
function drawBubble(x, y, color, radius = R) {
    const gradient = ctx.createRadialGradient(
        x - radius / 3,
        y - radius / 3,
        2,
        x,
        y,
        radius
    );

    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(0.2, color);
    gradient.addColorStop(1, "#17152d");

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(
        x - radius / 3,
        y - radius / 3,
        radius / 5,
        0,
        Math.PI * 2
    );

    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fill();
}

// Draw bubble grid
function drawGrid() {
    grid.forEach((row, r) => {
        row.forEach((bubble, c) => {
            if (!bubble) return;

            const p = getBubblePosition(r, c);
            drawBubble(p.x, p.y, bubble.color);
        });
    });
}

// Draw shooter
function drawShooter() {
    ctx.beginPath();
    ctx.arc(shooter.x, shooter.y, 23, 0, Math.PI * 2);

    ctx.fillStyle = "#334155";
    ctx.fill();

    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2;
    ctx.stroke();

    drawBubble(shooter.x, shooter.y, currentColor);
}

// Aim guide
function drawAim() {
    if (projectile || gameOver || won) return;

    const dx = lastMouse.x - shooter.x;
    const dy = lastMouse.y - shooter.y;

    const angle = Math.atan2(dy, dx);

    if (angle > -0.1) return;

    const endX = shooter.x + Math.cos(angle) * 80;
    const endY = shooter.y + Math.sin(angle) * 80;

    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(shooter.x, shooter.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    ctx.setLineDash([]);
}

// Draw moving bubble
function drawProjectile() {
    if (!projectile) return;

    drawBubble(
        projectile.x,
        projectile.y,
        projectile.color
    );
}

// Particle effect
function drawParticles() {
    particles.forEach(p => {
        ctx.globalAlpha = p.life / 25;
        ctx.fillStyle = p.color;

        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
    });
}

function updateParticles() {
    particles = particles.filter(p => p.life > 0);

    particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
    });
}

function explodeBubble(x, y, color) {
    for (let i = 0; i < 9; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 3;

        particles.push({
            x,
            y,
            color,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 25
        });
    }
}

// Find neighboring bubbles
function getNeighbors(r, c) {
    const even = [
        [0, -1], [0, 1],
        [-1, -1], [-1, 0],
        [1, -1], [1, 0]
    ];

    const odd = [
        [0, -1], [0, 1],
        [-1, 0], [-1, 1],
        [1, 0], [1, 1]
    ];

    return (r % 2 ? odd : even)
        .map(([dr, dc]) => [r + dr, c + dc])
        .filter(([nr, nc]) =>
            nr >= 0 &&
            nr < 30 &&
            nc >= 0 &&
            nc < COLS &&
            grid[nr] &&
            grid[nr][nc]
        );
}

// Find same-color bubbles
function findMatches(startR, startC) {
    const target = grid[startR][startC].color;

    const visited = new Set();
    const stack = [[startR, startC]];
    const matches = [];

    while (stack.length) {
        const [r, c] = stack.pop();
        const key = `${r},${c}`;

        if (visited.has(key)) continue;

        visited.add(key);

        const bubble = grid[r]?.[c];

        if (!bubble || bubble.color !== target) continue;

        matches.push([r, c]);

        getNeighbors(r, c).forEach(([nr, nc]) => {
            stack.push([nr, nc]);
        });
    }

    return matches;
}

// Remove bubbles not connected to ceiling
function removeFloatingBubbles() {
    const connected = new Set();
    const stack = [];

    grid.forEach((row, r) => {
        row.forEach((bubble, c) => {
            if (bubble && r === 0) {
                stack.push([r, c]);
            }
        });
    });

    while (stack.length) {
        const [r, c] = stack.pop();
        const key = `${r},${c}`;

        if (connected.has(key)) continue;

        connected.add(key);

        getNeighbors(r, c).forEach(([nr, nc]) => {
            stack.push([nr, nc]);
        });
    }

    grid.forEach((row, r) => {
        row.forEach((bubble, c) => {
            if (bubble && !connected.has(`${r},${c}`)) {
                const p = getBubblePosition(r, c);

                explodeBubble(p.x, p.y, bubble.color);

                grid[r][c] = null;
                updateScore(10);
            }
        });
    });
}

// Update score
function updateScore(points) {
    score += points;

    document.getElementById("score").textContent = score;
}

// Update next bubble preview
function updateNextBubble() {
    document.getElementById("nextBubble").style.background =
        `radial-gradient(circle at 30% 30%, white, ${nextColor} 45%, #17152d)`;
}

// SWAP CURRENT AND NEXT BUBBLE
function swapBubble() {
    if (projectile || gameOver || won) return;

    const temp = currentColor;

    currentColor = nextColor;
    nextColor = temp;

    updateNextBubble();
}

// Check whether all bubbles are removed
function checkWin() {
    const remaining = grid.some(row =>
        row.some(bubble => bubble !== null)
    );

    if (!remaining) {
        won = true;
        showMessage("You Win! 🎉", "Amazing shooting!");
    }
}

// Display end screen
function showMessage(title, text) {
    document.getElementById("messageTitle").textContent = title;
    document.getElementById("messageText").textContent = text;

    document.getElementById("message").classList.remove("hidden");
}

// Check bottom danger line
function checkGameOver() {
    let danger = false;

    grid.forEach((row, r) => {
        row.forEach((bubble, c) => {
            if (!bubble) return;

            const p = getBubblePosition(r, c);

            if (p.y > H - 100) {
                danger = true;
            }
        });
    });

    if (danger) {
        gameOver = true;
        showMessage("Game Over!", "Your score: " + score);
    }
}

// Place bubble in nearest available position
function attachBubble(x, y, color) {
    let best = null;
    let minDistance = Infinity;

    for (let r = 0; r < 30; r++) {
        if (!grid[r]) grid[r] = [];

        for (let c = 0; c < COLS; c++) {
            if (grid[r][c]) continue;

            const p = getBubblePosition(r, c);

            if (
                p.x < R ||
                p.x > W - R ||
                p.y > H - 80
            ) continue;

            const d = Math.hypot(x - p.x, y - p.y);

            if (d < minDistance) {
                minDistance = d;
                best = [r, c];
            }
        }
    }

    if (!best) {
        gameOver = true;
        showMessage("Game Over!", "Try Again!");
        return;
    }

    const [r, c] = best;

    grid[r][c] = { color };

    const matches = findMatches(r, c);

    if (matches.length >= 3) {

        matches.forEach(([mr, mc]) => {
            const p = getBubblePosition(mr, mc);

            explodeBubble(
                p.x,
                p.y,
                grid[mr][mc].color
            );

            grid[mr][mc] = null;
        });

        updateScore(matches.length * 20);

        removeFloatingBubbles();
    }

    checkWin();

    if (!won) {
        checkGameOver();
    }
}

// Shoot bubble
function shoot(targetX, targetY) {
    if (projectile || gameOver || won) return;

    const angle = Math.atan2(
        targetY - shooter.y,
        targetX - shooter.x
    );

    if (angle > -0.1) return;

    projectile = {
        x: shooter.x,
        y: shooter.y,
        vx: Math.cos(angle) * 9,
        vy: Math.sin(angle) * 9,
        color: currentColor
    };

    shots++;

    document.getElementById("shots").textContent = shots;

    // Load next bubble
    currentColor = nextColor;
    nextColor = randomColor();

    updateNextBubble();
}

// Update projectile movement
function updateProjectile() {
    if (!projectile) return;

    projectile.x += projectile.vx;
    projectile.y += projectile.vy;

    // Wall bounce
    if (projectile.x < R || projectile.x > W - R) {
        projectile.vx *= -1;
    }

    // Ceiling collision
    if (projectile.y < R) {
        attachBubble(
            projectile.x,
            projectile.y,
            projectile.color
        );

        projectile = null;
        return;
    }

    let collision = false;

    grid.forEach((row, r) => {
        row.forEach((bubble, c) => {
            if (!bubble || collision) return;

            const p = getBubblePosition(r, c);

            if (
                Math.hypot(
                    projectile.x - p.x,
                    projectile.y - p.y
                ) < R * 2 - 1
            ) {
                collision = true;
            }
        });
    });

    if (collision) {
        attachBubble(
            projectile.x,
            projectile.y,
            projectile.color
        );

        projectile = null;
    }
}

// Main game loop
function draw() {
    ctx.clearRect(0, 0, W, H);

    drawGrid();
    drawAim();
    drawShooter();
    drawProjectile();
    drawParticles();

    updateParticles();
    updateProjectile();

    animationId = requestAnimationFrame(draw);
}

// Get accurate mouse/touch position
function getCanvasPosition(e) {
    const rect = canvas.getBoundingClientRect();

    return {
        x: (e.clientX - rect.left) * W / rect.width,
        y: (e.clientY - rect.top) * H / rect.height
    };
}

// Mouse and touch movement
canvas.addEventListener("pointermove", e => {
    lastMouse = getCanvasPosition(e);
});

// Mouse click or mobile tap to shoot
canvas.addEventListener("pointerdown", e => {
    if (gameOver || won) return;

    const p = getCanvasPosition(e);

    lastMouse = p;

    shoot(p.x, p.y);
});

// Restart game
function restartGame() {
    cancelAnimationFrame(animationId);

    score = 0;
    shots = 0;
    level = 1;

    projectile = null;
    particles = [];

    gameOver = false;
    won = false;

    currentColor = randomColor();
    nextColor = randomColor();

    document.getElementById("score").textContent = "0";
    document.getElementById("shots").textContent = "0";
    document.getElementById("level").textContent = "1";

    document.getElementById("message").classList.add("hidden");

    createGrid();
    updateNextBubble();

    draw();
}

// Start game
restartGame();
