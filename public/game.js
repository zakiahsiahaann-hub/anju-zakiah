const gate = document.querySelector('#gate');
const lobby = document.querySelector('#lobby');
const game = document.querySelector('#game');
const canvas = document.querySelector('#world');
const ctx = canvas.getContext('2d');
const passwordForm = document.querySelector('#password-form');
const passwordInput = document.querySelector('#password');
const passwordError = document.querySelector('#password-error');
const startButton = document.querySelector('#start-game');
const lobbyError = document.querySelector('#lobby-error');
const playerList = document.querySelector('#player-list');
const joystick = document.querySelector('#joystick');
const joystickKnob = document.querySelector('#joystick-knob');
const toast = document.querySelector('#toast');
const WORLD = { width: 1800, height: 1200 };
const crystals = [
  { x: 480, y: 390, color: '#bff4ef' }, { x: 1250, y: 310, color: '#ffd796' },
  { x: 1420, y: 770, color: '#d9bcff' }, { x: 500, y: 910, color: '#ffb8d7' },
  { x: 930, y: 190, color: '#bde0ff' }
];
let selectedGender = 'female';
let socket = null;
let myId = null;
let players = [];
let myPlayer = { x: 900, y: 600, name: 'Explorer', gender: 'female' };
let collected = new Set();
let pressed = new Set();
let lastFrame = 0;
let lastSend = 0;
let running = false;
let joystickVector = { x: 0, y: 0 };
let toastTimer;
let audioContext = null;
let musicTimer = null;
let musicOn = false;
let audioNodes = [];

passwordForm.addEventListener('submit', (event) => {
  event.preventDefault();
  if (passwordInput.value === '7700') {
    passwordError.textContent = '';
    gate.classList.add('hidden');
    lobby.classList.remove('hidden');
    document.querySelector('#player-name').focus();
  } else {
    passwordError.textContent = 'Password belum tepat. Coba lagi.';
    passwordInput.select();
  }
});

for (const card of document.querySelectorAll('.character-card')) {
  card.addEventListener('click', () => {
    document.querySelectorAll('.character-card').forEach((item) => {
      item.classList.remove('selected');
      item.setAttribute('aria-pressed', 'false');
    });
    card.classList.add('selected');
    card.setAttribute('aria-pressed', 'true');
    selectedGender = card.dataset.gender;
  });
}

startButton.addEventListener('click', connectGame);
document.querySelector('#back-to-lobby').addEventListener('click', leaveGame);
document.querySelector('#music-toggle').addEventListener('click', toggleMusic);
document.querySelector('#interact-button').addEventListener('pointerdown', (event) => {
  event.preventDefault();
  interact();
});

function connectGame() {
  lobbyError.textContent = '';
  const room = document.querySelector('#room-code').value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
  if (!room) { lobbyError.textContent = 'Masukkan kode room terlebih dahulu.'; return; }
  myPlayer.name = document.querySelector('#player-name').value.trim().slice(0, 16) || 'Explorer';
  myPlayer.gender = selectedGender;
  startButton.disabled = true;
  startButton.textContent = 'Menghubungkan…';
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(`${protocol}//${location.host}/ws`);
  socket.addEventListener('open', () => socket.send(JSON.stringify({ type: 'join', room, name: myPlayer.name, gender: selectedGender })));
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.type === 'error') {
      lobbyError.textContent = message.message;
      startButton.disabled = false;
      startButton.innerHTML = 'Masuk ke Enchanted Forest <span>→</span>';
      socket.close();
      return;
    }
    if (message.type === 'joined') {
      myId = message.id;
      document.querySelector('#room-label').textContent = `ROOM ${message.room}`;
      const me = message.players.find((player) => player.id === myId);
      if (me) { myPlayer.x = me.x; myPlayer.y = me.y; }
      enterGame();
      updatePlayers(message.players);
    }
    if (message.type === 'players') updatePlayers(message.players);
  });
  socket.addEventListener('error', () => {
    lobbyError.textContent = 'Server multiplayer belum tersedia. Jalankan npm install lalu npm start.';
    startButton.disabled = false;
    startButton.innerHTML = 'Masuk ke Enchanted Forest <span>→</span>';
  });
  socket.addEventListener('close', () => {
    if (running) showToast('Koneksi terputus', 'Coba masuk kembali ke room.');
    if (!running) {
      startButton.disabled = false;
      startButton.innerHTML = 'Masuk ke Enchanted Forest <span>→</span>';
    }
  });
}

function enterGame() {
  lobby.classList.add('hidden');
  game.classList.remove('hidden');
  startButton.disabled = false;
  startButton.innerHTML = 'Masuk ke Enchanted Forest <span>→</span>';
  resizeCanvas();
  running = true;
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}

function leaveGame() {
  running = false;
  stopMusic();
  if (socket) { socket.close(); socket = null; }
  myId = null;
  players = [];
  game.classList.add('hidden');
  lobby.classList.remove('hidden');
  document.querySelector('#music-toggle').setAttribute('aria-pressed', 'false');
  document.querySelector('#music-label').textContent = 'Musik: mati';
  musicOn = false;
}

function updatePlayers(nextPlayers) {
  players = nextPlayers || [];
  document.querySelector('#player-count').textContent = `${players.length}/4`;
  playerList.innerHTML = players.map((player) => `<div class="player-chip">${player.id === myId ? '✦ ' : '✧ '}${escapeHtml(player.name)}${player.id === myId ? ' <em>(kamu)</em>' : ''}</div>`).join('');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);

function frame(now) {
  if (!running) return;
  const dt = Math.min((now - lastFrame) / 1000, 0.04);
  lastFrame = now;
  movePlayer(dt);
  drawWorld(now);
  if (socket?.readyState === WebSocket.OPEN && now - lastSend > 55) {
    socket.send(JSON.stringify({ type: 'move', x: myPlayer.x, y: myPlayer.y }));
    lastSend = now;
  }
  requestAnimationFrame(frame);
}

function movePlayer(dt) {
  let x = joystickVector.x;
  let y = joystickVector.y;
  if (pressed.has('w') || pressed.has('arrowup')) y -= 1;
  if (pressed.has('s') || pressed.has('arrowdown')) y += 1;
  if (pressed.has('a') || pressed.has('arrowleft')) x -= 1;
  if (pressed.has('d') || pressed.has('arrowright')) x += 1;
  const length = Math.hypot(x, y);
  if (length > 0) {
    x /= length; y /= length;
    const speed = pressed.has('shift') ? 300 : 205;
    myPlayer.x = Math.max(28, Math.min(WORLD.width - 28, myPlayer.x + x * speed * dt));
    myPlayer.y = Math.max(28, Math.min(WORLD.height - 28, myPlayer.y + y * speed * dt));
  }
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
  pressed.add(key);
  if (key === 'e' && !event.repeat && running) interact();
});
window.addEventListener('keyup', (event) => pressed.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => pressed.clear());

joystick.addEventListener('pointerdown', (event) => {
  joystick.setPointerCapture(event.pointerId);
  updateJoystick(event);
});
joystick.addEventListener('pointermove', (event) => {
  if (joystick.hasPointerCapture(event.pointerId)) updateJoystick(event);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  joystick.addEventListener(type, () => {
    joystickVector = { x: 0, y: 0 };
    joystickKnob.style.transform = 'translate(0,0)';
  });
}
function updateJoystick(event) {
  const rect = joystick.getBoundingClientRect();
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const max = 37;
  const distance = Math.min(Math.hypot(dx, dy), max);
  const angle = Math.atan2(dy, dx);
  const ox = Math.cos(angle) * distance;
  const oy = Math.sin(angle) * distance;
  joystickKnob.style.transform = `translate(${ox}px,${oy}px)`;
  joystickVector = { x: ox / max, y: oy / max };
}

function interact() {
  const nearest = crystals.map((crystal, index) => ({ crystal, index, distance: Math.hypot(crystal.x - myPlayer.x, crystal.y - myPlayer.y) }))
    .filter((item) => !collected.has(item.index)).sort((a, b) => a.distance - b.distance)[0];
  if (!nearest || nearest.distance > 85) {
    showToast('Kristal belum terlihat', 'Jelajahi hutan untuk menemukan cahaya ajaib.');
    return;
  }
  collected.add(nearest.index);
  document.querySelector('#crystal-progress').textContent = `${collected.size} dari 5 ditemukan`;
  showToast('Kristal ajaib ditemukan!', `${collected.size === 5 ? 'Koleksi lengkap — luar biasa!' : 'Sebuah hadiah kecil dari Gifterra ✨'}`);
}

function showToast(title, text) {
  toast.innerHTML = `<strong>${escapeHtml(title)}</strong><br>${escapeHtml(text)}`;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
}

let trees = [];
let seed = 7521;
function random() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
for (let i = 0; i < 145; i++) {
  const x = random() * WORLD.width;
  const y = random() * WORLD.height;
  if (Math.hypot(x - 900, y - 600) > 160) trees.push({ x, y, size: 22 + random() * 31, hue: Math.floor(random() * 25) });
}

function drawWorld(now) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const cameraX = Math.max(0, Math.min(WORLD.width - width, myPlayer.x - width / 2));
  const cameraY = Math.max(0, Math.min(WORLD.height - height, myPlayer.y - height / 2));
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(-cameraX, -cameraY);
  const ground = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  ground.addColorStop(0, '#587453'); ground.addColorStop(.48, '#476648'); ground.addColorStop(1, '#344d43');
  ctx.fillStyle = ground; ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  drawPath();
  drawPond(now);
  for (const tree of trees) drawTree(tree);
  drawFlowers(now);
  crystals.forEach((crystal, index) => { if (!collected.has(index)) drawCrystal(crystal, now); });
  const visible = players.filter((player) => player.id !== myId);
  for (const player of visible) drawCharacter(player, now, false);
  drawCharacter({ ...myPlayer, id: myId }, now, true);
  ctx.restore();
  drawVignette(width, height);
}

function drawPath() {
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-50, 660); ctx.bezierCurveTo(320, 520, 390, 790, 710, 645); ctx.bezierCurveTo(1040, 500, 1010, 360, 1320, 500); ctx.bezierCurveTo(1530, 590, 1650, 420, 1880, 470);
  ctx.strokeStyle = '#bda879'; ctx.lineWidth = 94; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-50, 660); ctx.bezierCurveTo(320, 520, 390, 790, 710, 645); ctx.bezierCurveTo(1040, 500, 1010, 360, 1320, 500); ctx.bezierCurveTo(1530, 590, 1650, 420, 1880, 470);
  ctx.strokeStyle = '#d6c494'; ctx.lineWidth = 72; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(908, 600, 165, 116, -.2, 0, Math.PI * 2); ctx.fillStyle = '#c9b486'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(908, 600, 143, 94, -.2, 0, Math.PI * 2); ctx.fillStyle = '#dcc89b'; ctx.fill();
}
function drawPond(now) {
  ctx.beginPath(); ctx.ellipse(290, 260, 145, 83, -.3, 0, Math.PI * 2);
  const water = ctx.createLinearGradient(180, 190, 400, 340); water.addColorStop(0, '#73b9b0'); water.addColorStop(1, '#438c8a'); ctx.fillStyle = water; ctx.fill();
  ctx.strokeStyle = '#c1e6c688'; ctx.lineWidth = 5; ctx.stroke();
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(270 + i * 36, 255 + Math.sin(now / 900 + i) * 5, 28, 4, -.2, 0, Math.PI * 2); ctx.strokeStyle = '#d1f6df55'; ctx.lineWidth = 2; ctx.stroke(); }
}
function drawTree(tree) {
  const { x, y, size, hue } = tree;
  ctx.fillStyle = '#213a35aa'; ctx.beginPath(); ctx.ellipse(x + 5, y + size * .72, size * .62, size * .2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#795e46'; ctx.fillRect(x - 5, y - 2, 10, size * .9);
  ctx.fillStyle = `hsl(${111 + hue}, 29%, ${31 + hue / 5}%)`;
  ctx.beginPath(); ctx.arc(x, y - size * .36, size * .66, 0, Math.PI * 2); ctx.arc(x - size * .38, y - size * .1, size * .48, 0, Math.PI * 2); ctx.arc(x + size * .39, y - size * .07, size * .51, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b2c47d38'; ctx.beginPath(); ctx.arc(x - size * .18, y - size * .48, size * .25, 0, Math.PI * 2); ctx.fill();
}
function drawFlowers(now) {
  for (let i = 0; i < 90; i++) {
    const x = (i * 193 + 51) % WORLD.width;
    const y = (i * 307 + 95) % WORLD.height;
    const pulse = .5 + Math.sin(now / 700 + i) * .3;
    ctx.fillStyle = i % 3 === 0 ? `rgba(255,215,146,${pulse})` : i % 3 === 1 ? `rgba(208,177,255,${pulse})` : `rgba(235,193,221,${pulse})`;
    ctx.beginPath(); ctx.arc(x, y, 2.2 + pulse * 1.5, 0, Math.PI * 2); ctx.fill();
  }
}
function drawCrystal(crystal, now) {
  const pulse = 1 + Math.sin(now / 260) * .11;
  ctx.save(); ctx.translate(crystal.x, crystal.y); ctx.scale(pulse, pulse);
  ctx.shadowColor = crystal.color; ctx.shadowBlur = 27;
  ctx.fillStyle = `${crystal.color}55`; ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(13, -2); ctx.lineTo(0, 17); ctx.lineTo(-13, -2); ctx.closePath(); ctx.fillStyle = crystal.color; ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(1, 8); ctx.lineTo(-13, -2); ctx.closePath(); ctx.fillStyle = '#ffffffa8'; ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = '#fff6'; ctx.beginPath(); ctx.ellipse(0, 18, 19, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function drawCharacter(player, now, isMe) {
  const x = player.x; const y = player.y;
  ctx.fillStyle = '#172a2d66'; ctx.beginPath(); ctx.ellipse(x, y + 13, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = player.gender === 'female' ? '#be83c8' : '#6da3b4';
  ctx.beginPath(); ctx.moveTo(x - 13, y + 7); ctx.quadraticCurveTo(x - 16, y - 11, x, y - 12); ctx.quadraticCurveTo(x + 17, y - 10, x + 13, y + 7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#efc9aa'; ctx.beginPath(); ctx.arc(x, y - 14, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = player.gender === 'female' ? '#624264' : '#393342';
  ctx.beginPath(); ctx.arc(x, y - 18, 9, Math.PI, Math.PI * 2); ctx.lineTo(x + 8, y - 12); ctx.quadraticCurveTo(x, y - 16, x - 8, y - 12); ctx.fill();
  ctx.fillStyle = '#f9f2da'; ctx.font = '600 11px DM Sans, sans-serif'; ctx.textAlign = 'center'; ctx.shadowColor = '#1b2931'; ctx.shadowBlur = 5;
  ctx.fillText(player.name || 'Explorer', x, y - 32);
  if (isMe) { ctx.fillStyle = '#ffe8aa'; ctx.font = '12px sans-serif'; ctx.fillText('✦', x, y - 43 + Math.sin(now / 260) * 2); }
  ctx.shadowBlur = 0;
}
function drawVignette(width, height) {
  const gradient = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * .26, width / 2, height / 2, Math.max(width, height) * .72);
  gradient.addColorStop(0, 'transparent'); gradient.addColorStop(1, '#10192638'); ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
}

async function toggleMusic() {
  if (musicOn) { stopMusic(); return; }
  try {
    audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
    await audioContext.resume();
    musicOn = true;
    document.querySelector('#music-toggle').setAttribute('aria-pressed', 'true');
    document.querySelector('#music-label').textContent = 'Musik: nyala';
    playAmbientNotes();
    musicTimer = setInterval(playAmbientNotes, 4200);
  } catch {
    showToast('Audio belum tersedia', 'Coba buka game melalui browser yang mendukung audio.');
  }
}
function playAmbientNotes() {
  if (!audioContext || !musicOn) return;
  const now = audioContext.currentTime;
  const notes = [261.63, 329.63, 392, 523.25, 392, 329.63];
  for (let i = 0; i < 4; i++) {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine'; oscillator.frequency.value = notes[Math.floor(Math.random() * notes.length)];
    gain.gain.setValueAtTime(.0001, now + i * .9);
    gain.gain.exponentialRampToValueAtTime(.035, now + i * .9 + .18);
    gain.gain.exponentialRampToValueAtTime(.0001, now + i * .9 + 2.5);
    oscillator.connect(gain); gain.connect(audioContext.destination);
    oscillator.start(now + i * .9); oscillator.stop(now + i * .9 + 2.6);
    audioNodes.push(oscillator);
  }
}
function stopMusic() {
  musicOn = false;
  clearInterval(musicTimer);
  for (const node of audioNodes) { try { node.stop(); } catch {} }
  audioNodes = [];
  document.querySelector('#music-toggle').setAttribute('aria-pressed', 'false');
  document.querySelector('#music-label').textContent = 'Musik: mati';
}
