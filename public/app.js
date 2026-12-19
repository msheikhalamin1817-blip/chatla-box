const $ = id => document.getElementById(id);
const sections = ['home', 'setup', 'chat'];
function show(id) { sections.forEach(s => $(s).classList.toggle('hidden', s !== id)); }
const socket = io();
let region = 'world', interests = [], matchInterests = false, sound = false, dark = true, typingTimer = null, isTyping = false, nextPending = false;
const interestOptions = ['🏏 Cricket','⚽ Football','🌸 Anime','📱 K-Drama','🎬 Movies and series','🎸 Bangla bands and music','😂 Memes','🎮 Gaming','💻 Coding and tech','💼 Freelancing','🌙 Adda and late-night chat','☕ Coffee and street food','🍵 Cha lovers','✈️ Traveling','📷 Photography','💪 Gym and fitness','📚 Books and literature','🎨 Art and sketching','🗣 Debate','📈 Business','💚 Mental health and ranting'];
function toast(msg) { $('toast').textContent = msg; $('toast').classList.remove('hidden'); setTimeout(() => $('toast').classList.add('hidden'), 2600); }
function openSetup() { show('setup'); }
$('startOpen').onclick = openSetup;
$('backHome').onclick = () => show('home');
$('ageAgree').onchange = e => $('startChat').disabled = !e.target.checked;
document.querySelectorAll('[data-region]').forEach(b => b.onclick = () => {
  region = b.dataset.region;
  document.querySelectorAll('[data-region]').forEach(x => x.classList.toggle('selected', x === b));
});
function updateCount() {
  $('selectedCount').textContent = `${interests.length}/6 selected · ${Math.max(0, 3 - interests.length)} more to pick`;
  $('useInterests').disabled = interests.length > 0 && interests.length < 3;
}
$('interestList').innerHTML = interestOptions.map(x => `<button class="interest-chip" data-interest="${x}">${x}</button>`).join('');
document.querySelectorAll('[data-interest]').forEach(b => b.onclick = () => {
  const v = b.dataset.interest;
  if (interests.includes(v)) interests = interests.filter(x => x !== v);
  else if (interests.length < 6) interests.push(v);
  b.classList.toggle('active', interests.includes(v)); updateCount();
});
$('interestOpen').onclick = () => $('interestModal').classList.remove('hidden');
['interestClose', 'interestCancel'].forEach(id => $(id).onclick = () => $('interestModal').classList.add('hidden'));
$('useInterests').onclick = () => {
  matchInterests = interests.length >= 3;
  $('interestModal').classList.add('hidden');
  $('interestOpen').textContent = matchInterests ? `${interests.length} selected` : 'Add';
};
updateCount();
$('startChat').onclick = () => {
  if (!$('ageAgree').checked) return;
  show('chat'); $('chatMessages').innerHTML = '<p class="system">Looking for someone to chat with…</p>';
  $('status').textContent = 'Finding someone…'; $('messageInput').disabled = true; $('sendBtn').disabled = true;
  socket.emit('join-chat', { region, interests, matchInterests });
};
function setOnlineCount(value) {
  const count = Math.max(0, Number(value) || 0);
  $('onlineCount').textContent = count.toLocaleString();
  $('onlineCountChat').textContent = count.toLocaleString();
}
socket.on('online-count', setOnlineCount);
socket.on('connect', () => {
  socket.emit('get-online-count');
  fetch('/api/status', { cache: 'no-store' }).then(r => r.json()).then(d => setOnlineCount(d.online)).catch(() => {});
});
socket.on('connect_error', () => toast('Connection problem. Please refresh and try again.'));
socket.on('searching', data => {
  $('status').textContent = data?.fallback ? 'Expanding your match…' : 'Looking for a stranger…';
  $('messageInput').disabled = true; $('sendBtn').disabled = true;
});
socket.on('matched', () => {
  $('typingIndicator').classList.add('hidden'); $('status').textContent = 'online'; $('messageInput').disabled = false; $('sendBtn').disabled = false;
  $('chatMessages').innerHTML = '<p class="system">You are now chatting with a stranger. Say hi!</p>';
  $('messageInput').focus();
});
socket.on('message', m => {
  addMessage(m.text, false);
  // Mark as seen only when the chat tab is visible and the message is displayed.
  if (document.visibilityState === 'visible') socket.emit('message-seen', { id: m.id });
  if (sound) beep();
});
socket.on('message-status', data => {
  const status = document.querySelector(`[data-message-id="${CSS.escape(String(data.id))}"] .message-status`);
  if (status) status.textContent = data.status === 'seen' ? 'Seen' : 'Sent';
});
socket.on('typing', active => $('typingIndicator').classList.toggle('hidden', !active));
socket.on('partner-left', m => {
  $('status').textContent = 'Stranger disconnected'; $('messageInput').disabled = true; $('sendBtn').disabled = true;
  addSystem(m.reason);
});
socket.on('chat-ended', () => { show('home'); toast('Chat ended.'); });
socket.on('report-received', () => toast('Report received. Thank you.'));
socket.on('blocked', () => toast('Stranger blocked for this session.'));
socket.on('slow-down', () => toast('Please wait a moment before sending another message.'));
function addSystem(t) { const p = document.createElement('p'); p.className = 'system'; p.textContent = t; $('chatMessages').append(p); }
function addMessage(t, mine, id = '') {
  const d = document.createElement('div'); d.className = 'bubble' + (mine ? ' mine' : '');
  if (id) d.dataset.messageId = id;
  const text = document.createElement('span'); text.textContent = t; d.append(text);
  if (mine) { const status = document.createElement('small'); status.className = 'message-status'; status.textContent = 'Sent'; d.append(status); }
  $('chatMessages').append(d); $('chatMessages').scrollTop = $('chatMessages').scrollHeight;
}
function sendTyping(active) {
  if (isTyping === active) return;
  isTyping = active; socket.emit('typing', active);
}
$('messageInput').addEventListener('input', () => {
  if ($('messageInput').disabled) return;
  sendTyping(!!$('messageInput').value.trim());
  clearTimeout(typingTimer);
  if ($('messageInput').value.trim()) typingTimer = setTimeout(() => sendTyping(false), 1300);
});
function send() {
  const v = $('messageInput').value.trim(); if (!v || $('messageInput').disabled) return;
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; addMessage(v, true, id); socket.emit('message', { text: v, id }); $('messageInput').value = ''; sendTyping(false);
}
$('sendBtn').onclick = send;
$('messageInput').addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
function startNextChat() {
  sendTyping(false); $('chatMessages').innerHTML = '<p class="system">Finding a new stranger…</p>';
  $('status').textContent = 'Finding someone…'; $('messageInput').disabled = true; $('sendBtn').disabled = true;
  $('typingIndicator').classList.add('hidden'); socket.emit('next');
}
$('nextBtn').onclick = () => { nextPending = true; $('shareModal').classList.remove('hidden'); };
$('shareClose').onclick = () => $('shareModal').classList.add('hidden');
$('continueNext').onclick = () => { $('shareModal').classList.add('hidden'); if (nextPending) { nextPending = false; startNextChat(); } };
const inviteText = 'Join me on Chatla Box — talk to someone new: https://chatla-box.onrender.com/';
$('shareWhatsApp').href = 'https://wa.me/?text=' + encodeURIComponent(inviteText);
$('shareMessenger').href = 'https://www.messenger.com/';
$('shareFacebook').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent('https://chatla-box.onrender.com/');
$('shareMessenger').onclick = async e => { e.preventDefault(); try { await navigator.clipboard.writeText(inviteText); } catch (err) {} window.open('https://www.messenger.com/', '_blank', 'noopener'); toast('Invite link copied. Paste it into your Messenger chat.'); };
$('shareInstagram').onclick = e => { e.preventDefault(); navigator.clipboard?.writeText(inviteText).then(() => toast('Link copied. Paste it into an Instagram DM.')).catch(() => toast('Copy the link and paste it into an Instagram DM.')); window.open('https://www.instagram.com/direct/inbox/', '_blank', 'noopener'); };
$('shareMore').onclick = async () => { if (navigator.share) { try { await navigator.share({ title: 'Chatla Box', text: 'Talk to someone new on Chatla Box', url: 'https://chatla-box.onrender.com/' }); } catch (e) {} } else toast('Use Copy link to share with other apps.'); };
$('copyShare').onclick = async () => { try { await navigator.clipboard.writeText('https://chatla-box.onrender.com/'); toast('Link copied!'); } catch (e) { $('shareUrl').select(); document.execCommand('copy'); toast('Link copied!'); } };
$('menuToggle').onclick = () => $('menu').classList.toggle('hidden');
$('endBtn').onclick = () => { $('menu').classList.add('hidden'); socket.emit('end-chat'); };
$('reportBtn').onclick = () => { socket.emit('report', { reason: 'Reported by user' }); $('menu').classList.add('hidden'); };
$('blockBtn').onclick = () => { socket.emit('block'); $('menu').classList.add('hidden'); };
$('soundBtn').onclick = () => { sound = !sound; $('soundBtn').textContent = `♬  Sound: ${sound ? 'on' : 'off'}`; };
$('darkBtn').onclick = toggleTheme; $('themeToggle').onclick = toggleTheme;
function toggleTheme() {
  dark = !dark; document.body.classList.toggle('light', !dark);
  $('darkBtn').textContent = `☾  Dark mode: ${dark ? 'on' : 'off'}`;
}
function beep() {
  try { const C = window.AudioContext || window.webkitAudioContext; const c = new C(), o = c.createOscillator(), g = c.createGain();
    o.connect(g); g.connect(c.destination); o.frequency.value = 660; g.gain.value = .025; o.start(); o.stop(c.currentTime + .08);
  } catch (e) {}
}
