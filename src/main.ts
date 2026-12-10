import Phaser from 'phaser';
import { HeistScene } from './scene';
import {
  COLORS, HEIGHT, LEVELS, MAX_PLAYERS, SPECIALISTS, WIDTH, circuitPorts, createState, emptyInput, haulReady, inExit, knownCode,
  knockoutTarget, levelOf, nextObjective, objective, puzzlePanel, score, specialist, type Color, type State,
} from './shared/game';
import { portrait } from './portraits';
import './compact.css';

const diamond = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m3 8 4-5h10l4 5-9 13L3 8Z M3 8h18M7 3l5 18 5-18"/></svg>';
const lock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>';
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <header class="masthead">
    <a class="brand" href="/" aria-label="Tiny Heist home">${diamond}<span>TINY<span class="brand-light">HEIST</span></span></a>
    <select id="jobs" aria-label="Choose a heist"></select>
    <nav><button class="quiet" id="sound" aria-pressed="false">Sound off</button><button class="quiet" id="fullscreen">Expand ↗</button><button class="quiet" id="help">Controls</button></nav>
  </header>
  <main>
    <section class="workspace" aria-label="Heist operation">
      <div class="field">
        <div class="field-top"><span><i class="live-dot"></i> <b id="venue">NIGHTJAR MUSEUM</b></span><div id="floors" class="floor-tabs" aria-label="Floor plan"></div><span id="connection">OFF THE RECORD</span></div>
        <div class="stage">
          <div id="game" role="img" aria-label="Heist floor plan. Gold pedestals are valuables, mint screens are camera terminals, blue steps are stairs. Find intel to unlock the steel vault door."></div>
          <div id="hunt-banner" class="hunt-banner hidden" role="alert"><span class="hunt-dot"></span><strong>LIGHTS OUT</strong><span>All security is hunting. One tag and you're out.</span></div>
          <div id="overlay" class="overlay">
            <section class="brief-card" id="briefing">
              <span class="eyebrow">1–8 PLAYERS / INVITE-LINK CO-OP</span>
              <h2 id="brief-title">Nightjar</h2><p id="brief-description"></p>
              <button class="primary" id="create">Create crew →</button><button class="text-button" id="practice">Play solo</button>
            </section>
            <section class="brief-card loadout-card hidden" id="lobby">
              <div class="loadout-heading"><h2>Choose your edge.</h2><span class="lobby-count" id="lobby-count">1 / 8</span></div>
              <label class="name-field">Your name<input id="player-name" maxlength="36" autocomplete="off" placeholder="Thief name" /></label>
              <div id="specialists" class="specialist-grid" aria-label="Choose your specialist"></div>
              <div class="loadout-detail" id="loadout-detail"></div>
              <div class="loadout-actions"><button class="primary" id="start">Begin the job <span>→</span></button><button class="quiet" id="copy-lobby">Copy invite link ↗</button></div>
              <span class="small-note">Duplicate specialists welcome. Host chooses the job above.</span>
            </section>
            <section class="brief-card result-card hidden" id="result">
              <span class="eyebrow" id="result-kicker"></span><h2 id="result-title"></h2><p id="result-reason"></p><div class="result-score" id="result-score"></div>
              <button class="primary" id="next-job">The next impossible job <span>→</span></button><button class="text-button" id="rematch">Return to briefing ↗</button><button class="quiet" id="new-room">Leave this crew</button>
            </section>
          </div>
          <div id="action" class="action hidden" aria-live="polite"></div>
          <div id="capture-flash" class="capture-flash hidden" role="status"><strong>TAGGED OUT</strong><span id="capture-message"></span></div>
        </div>
        <div class="touch-controls" aria-label="Touch game controls"><div class="dpad"><button data-key="ArrowUp" aria-label="Move up">↑</button><button data-key="ArrowLeft" aria-label="Move left">←</button><button data-key="ArrowDown" aria-label="Move down">↓</button><button data-key="ArrowRight" aria-label="Move right">→</button></div><button data-key="e" class="touch-action">HOLD<br>INTERACT</button><button data-key="Shift" class="touch-sprint">SPRINT</button></div>
      </div>
      <aside>
        <section class="side-section situation"><div class="timer-line"><div class="clock" id="clock">05:30</div><span class="status-tag" id="status-tag">UNDETECTED</span></div><div class="meter"><div id="time-meter"></div></div><span id="camera-status">Cameras live</span></section>
        <section class="side-section mission"><div class="status-heading"><strong id="haul">$0</strong><span id="loot-count" class="muted"></span></div><div class="loot-track" id="loot-track"></div><p id="next-objective"></p></section>
        <section class="side-section intel-section"><div class="status-heading"><span class="eyebrow">YOUR POCKETS</span><span class="muted">PRIVATE</span></div><div id="intel" class="intel-list"></div></section>
        <section class="side-section crew-section"><div class="status-heading"><span class="eyebrow">CREW</span><span class="muted" id="crew-count">0 / 8</span></div><div id="crew"></div><button class="invite" id="invite" disabled>+ Invite friend ↗</button><label class="hidden share-label" id="share-label">Invite link<input id="share-url" readonly aria-label="Invite link" /></label></section>
        <section class="ability-panel"><div id="ability-portrait" class="ability-portrait"></div><div class="ability-copy"><div class="eyebrow" id="ability-owner">WISP</div><strong id="ability-name">Ghost protocol</strong></div><button id="ability" class="ability-button" disabled><kbd>Q</kbd><span id="ability-status">READY</span></button><div class="ability-meter"><span id="ability-meter"></span></div></section>
        <button id="knockout" class="knockout-button" disabled><kbd>SPACE</kbd><span id="knockout-status">Rear knockout</span></button>
      </aside>
    </section>
    <div class="below"><div class="controls"><span><kbd>WASD</kbd> Move</span><span><kbd>E</kbd> Interact / stairs / panel</span><span><kbd>SPACE</kbd> Knockout</span><span><kbd>Q</kbd> Ability</span><span><kbd>G</kbd> Drop key</span><span><kbd>SHIFT</kbd> Sprint</span></div><button class="quiet hidden" id="leave">Leave ↗</button><span id="radio" aria-live="polite"></span></div>
    <p id="notice" role="status" class="notice hidden"></p>
  </main>
  <dialog id="help-dialog"><button class="dialog-close quiet" id="close-help" aria-label="Close instructions">✕</button><span class="eyebrow">THE PLAN, ALLEGEDLY</span><h2>Know your way out.</h2>
    <p>Choose a specialist and enter your name. Crews support eight thieves and duplicate specialists. <kbd>WASD</kbd> / arrows move, <kbd>Shift</kbd> sprints, and <kbd>Q</kbd> uses your ability. Hold <kbd>E</kbd> for valuables, intel, terminals, or inserting a key. Tap E on stairs for an immediate floor change; release before tapping again.</p>
    <p><strong>Wisp</strong> cloaks for 5 seconds (contact is still dangerous). <strong>Circuit</strong> loops every camera remotely for 8 seconds. <strong>Rook</strong> blocks one tag with a 6-second shield and stuns nearby guards. <strong>Zip</strong> bursts forward for 3 seconds. Abilities recharge; holding Q does not repeat them.</p>
    <p><strong>Keys and clue contents are private.</strong> Only the finder sees them in their pockets. Tell your crew what you found. Press <kbd>G</kbd> or a pocket's Drop button to leave a key for someone else; hold E to pick it up. Keys fall when you are tagged or disconnect. Tagged thieves can still read their notes and call out clues. Disconnected thieves' notes return to their original locations.</p>
    <p><strong>Vaults have separate locks.</strong> Hold E to insert a carried key. Press E at a keypad and type the code your crew communicates. Aster needs both. Prism needs a color sequence; Switchyard needs a rotated wire path plus a key; Clockwork needs two thieves holding the matching west/east station keys simultaneously for two seconds, then a code at the ground-floor vault. All jobs except Clockwork work solo. Security keeps moving while a small panel is open; Escape or clicking outside closes it.</p>
    <p><strong>Pulse</strong> stuns nearby visible guards for 3 seconds. <strong>Echo</strong> leaves a 7-second decoy that diverts nearby guards. No specialist is required for any puzzle.</p>
    <p><strong>Space knocks out a guard for five seconds</strong> when you are close behind them (23–42 map units away). It works during a hunt too, but not from the front, through walls, across floors, or once you are inside tagging distance. Knocked-out guards cannot move, see, or tag until they recover. A front-on rush still gets you caught.</p>
    <p>Walls and closed vault doors block vision. Suspicion fades when you break sight. If the ring fills, <strong>every guard cuts their light and hunts the crew</strong>, navigating walls and stairs. A tag eliminates you for the rest of the job—<strong>there are no revives</strong>. Tagged players can spectate different floors.</p>
    <p>Get <strong>every surviving thief</strong> to the green van zone on F1 to escape. Caught teammates don't block a getaway. Everyone tagged, or either timer reaching zero, loses the job. Guard count, sight, speed, and vault complexity increase with each job.</p>
    <p class="side-copy">The host selects jobs, starts, retries, and advances after a win. Join before starting. Refresh disconnects your character; rooms are temporary. Pick any job to practice—there are no progression gates.</p>
    <button class="primary" id="got-it">Good plan. Let's ruin it. <span>→</span></button>
  </dialog>
  <dialog id="keypad-dialog" class="puzzle-popover" aria-labelledby="keypad-title" aria-modal="false"><button id="close-keypad" class="dialog-close quiet" aria-label="Close panel">✕</button><h2 id="keypad-title">Vault keypad</h2><p id="keypad-intel"></p>
    <form id="keypad-form"><label for="vault-code">Four-digit code</label><input id="vault-code" type="text" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required aria-describedby="keypad-error" /><div class="keypad-buttons">${['1','2','3','4','5','6','7','8','9','Clear','0','⌫'].map(key => `<button type="button" data-digit="${key}" aria-label="${key === '⌫' ? 'Delete digit' : key}">${key}</button>`).join('')}</div><button id="submit-code" class="primary" type="submit">Unlock</button></form>
    <div id="colors-panel" class="hidden"><div id="color-entry" aria-live="polite"></div><div class="color-buttons">${COLORS.map(color => `<button data-color="${color}" class="color-${color}">${color}</button>`).join('')}</div><div class="panel-actions"><button id="clear-colors" class="quiet">Clear</button><button id="submit-colors" class="primary">Unlock</button></div></div>
    <div id="circuit-panel" class="hidden"><p>IN → connect the wires → OUT</p><div id="circuit-grid">${Array.from({ length: 9 }, (_, i) => `<button data-tile="${i}" aria-label="Rotate wire ${i + 1}"></button>`).join('')}</div><small>Click a tile to turn it clockwise.</small></div>
    <p id="keypad-error" role="status"></p><small>Live security · Esc to close</small>
  </dialog>
`;

function el<T extends HTMLElement = HTMLElement>(id: string) { return document.getElementById(id) as T; }
let previewLevel = 0;
const scene = new HeistScene();
scene.state = createState();
function renderWidth() {
  const rect = el('game').getBoundingClientRect();
  const fitted = Math.min(rect.width, rect.height * WIDTH / HEIGHT);
  return Math.round(Math.min(3840, Math.max(1440, fitted * window.devicePixelRatio)));
}
let backingWidth = renderWidth();
let pixelRatio = window.devicePixelRatio;
const game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: backingWidth, height: backingWidth * HEIGHT / WIDTH,
  backgroundColor: '#101a1d', scene: [scene],
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, roundPixels: false },
  audio: { noAudio: true },
});
function resizeGame() {
  if (!game.isBooted) return;
  pixelRatio = window.devicePixelRatio;
  const parentChanged = game.scale.getParentBounds();
  const width = renderWidth();
  if (width !== backingWidth) {
    backingWidth = width;
    game.scale.setGameSize(width, width * HEIGHT / WIDTH);
  } else if (parentChanged) game.scale.refresh();
  positionPanel();
}
new ResizeObserver(resizeGame).observe(el('game'));
window.addEventListener('resize', resizeGame);
game.events.on(Phaser.Core.Events.PRE_STEP, () => {
  if (pixelRatio !== window.devicePixelRatio) resizeGame();
});
let socket: WebSocket | undefined;
let state: State | undefined;
let playerId = '';
let connecting = false;
let lastMessage = '';
let priorAlarm = false;
let sound = false;
let audio: AudioContext | undefined;
let connectionTimeout: ReturnType<typeof setTimeout>;
let prepSignature = '', floorSignature = '', abilityPortrait = '';
let captureTimer: ReturnType<typeof setTimeout>;
const keys = new Set<string>();
const money = (value: number) => '$' + value.toLocaleString('en-US');
const escapeText = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
const hide = (id: string, value: boolean) => el(id).classList.toggle('hidden', value);
function notice(message: string) {
  el('notice').textContent = message;
  hide('notice', false);
}
function beep(alarm = false) {
  if (!sound) return;
  audio ??= new AudioContext();
  void audio.resume();
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = 'sine'; osc.frequency.value = alarm ? 180 : 740;
  gain.gain.setValueAtTime(0.06, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.3);
  osc.connect(gain); gain.connect(audio.destination);
  osc.start(); osc.stop(audio.currentTime + 0.3);
}
function send(message: object) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}
function setBusy(value: boolean) {
  connecting = value;
  el<HTMLButtonElement>('create').disabled = value;
  el<HTMLButtonElement>('practice').disabled = value;
}
function showPanel(panel: 'briefing' | 'lobby' | 'result' | null) {
  hide('overlay', panel === null);
  for (const id of ['briefing', 'lobby', 'result']) hide(id, panel !== id);
}
function connect(room: string, creator = false) {
  if (connecting || socket) return;
  setBusy(true); hide('notice', true);
  el('connection').textContent = 'CONNECTING…';
  const url = new URL(`/api/rooms/${room}`, location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const connection = new WebSocket(url);
  socket = connection;
  connectionTimeout = setTimeout(() => {
    if (!playerId) {
      notice('The room did not respond. Start npm run dev:server, then try again.');
      connection.close();
    }
  }, 10000);
  connection.addEventListener('message', event => {
    const message = JSON.parse(event.data) as { type: string; id?: string; state?: State; message?: string; ok?: boolean };
    if (message.type === 'circuit') {
      el('keypad-error').textContent = message.ok ? '' : message.message ?? 'Wire rotation rejected.';
      return;
    }
    if (message.type === 'keypad') {
      el<HTMLButtonElement>('submit-code').disabled = false;
      if (message.ok) { keypad.close(); notice(message.message ?? 'Vault unlocked.'); }
      else {
        el('keypad-error').textContent = message.message ?? 'The sequence was rejected.';
        if (activePanel === 'code') el<HTMLInputElement>('vault-code').select();
      }
      return;
    }
    if (message.type === 'error') { notice(message.message ?? 'The room is unavailable.'); return; }
    if (message.type === 'welcome' && message.id) {
      playerId = message.id; scene.playerId = playerId;
      clearTimeout(connectionTimeout); setBusy(false);
      history.replaceState(null, '', `?room=${room}`);
      if (creator && previewLevel !== 0) send({ type: 'level', level: previewLevel });
    }
    if (message.type === 'state' && message.state) {
      const previous = state;
      state = message.state; previewLevel = state.level;
      if (state.players.some(p => p.id === playerId && p.caught) && !previous?.players.find(p => p.id === playerId)?.caught) {
        el('capture-message').textContent = state.players.some(p => !p.caught) ? 'Your crew can still escape.' : 'No thieves left. Return to briefing to retry.';
        hide('capture-flash', false);
        clearTimeout(captureTimer);
        captureTimer = setTimeout(() => hide('capture-flash', true), 2400);
      }
      if (!previous || previous.level !== state.level || previous.round !== state.round) scene.floor = 0;
      scene.state = state;
      render();
    }
  });
  connection.addEventListener('error', () => notice('Connection failed. Make sure the game server is running, then try again.'));
  connection.addEventListener('close', () => {
    clearTimeout(connectionTimeout);
    if (socket !== connection) return;
    socket = undefined; playerId = ''; state = undefined; keys.clear();
    setBusy(false); el('connection').textContent = 'OFFLINE';
    scene.state = createState(previewLevel); scene.playerId = ''; scene.floor = 0;
    prepSignature = ''; floorSignature = ''; lastMessage = ''; priorAlarm = false;
    hide('share-label', true); showPanel('briefing'); render();
    if (el('notice').classList.contains('hidden')) notice('The crew connection closed. Create a fresh room to play again.');
  });
}
async function create() {
  if (connecting || socket) return;
  setBusy(true); hide('notice', true);
  try {
    const response = await fetch('/api/rooms', { method: 'POST' });
    if (!response.ok) throw new Error(`Room creation failed (${response.status}).`);
    const data = await response.json() as { room: string };
    setBusy(false);
    connect(data.room, true);
  } catch (error) {
    setBusy(false);
    notice(error instanceof Error ? error.message + ' Is npm run dev:server running?' : 'Could not create a room.');
  }
}
async function invite() {
  if (!playerId) return;
  hide('share-label', false);
  el<HTMLInputElement>('share-url').value = location.href;
  try {
    await navigator.clipboard.writeText(location.href);
    notice('Invite copied. Send it to your partners in crime.');
  } catch {
    el<HTMLInputElement>('share-url').select();
    notice('Copy the invite link shown in the crew panel.');
  }
}
function renderPreparation(s: State) {
  const me = s.players.find(p => p.id === playerId);
  const canSelect = !state || (s.phase === 'lobby' && s.host === playerId);
  const signature = JSON.stringify([s.level, s.phase, playerId, s.host, s.players.map(p => [p.id, p.character])]);
  if (prepSignature === signature) return;
  prepSignature = signature;
  el('jobs').innerHTML = LEVELS.map((l, i) => `<option value="${i}" ${i === s.level ? 'selected' : ''}>${i + 1}. ${l.name}${l.minPlayers > 1 ? ' · 2+ players' : ''}</option>`).join('');
  const jobs = document.querySelector('select')!;
  jobs.disabled = !canSelect;
  jobs.onchange = event => {
    const level = Number((event.target as HTMLSelectElement).value);
    if (state) send({ type: 'level', level });
    else { previewLevel = level; scene.state = createState(level); scene.floor = 0; render(); }
  };
  el('specialists').innerHTML = SPECIALISTS.map(c =>
    `<button class="specialist-card ${me?.character === c.id ? 'selected' : ''}" data-character="${c.id}" style="--specialist:${c.color}" aria-pressed="${me?.character === c.id}">${portrait(c.id)}<span class="specialist-name">${c.name}</span><span class="specialist-skill">${c.short}</span></button>`
  ).join('');
  for (const button of el('specialists').querySelectorAll<HTMLButtonElement>('[data-character]'))
    button.onclick = () => send({ type: 'character', character: button.dataset.character });
  const spec = specialist(me?.character ?? 'wisp');
  el('loadout-detail').innerHTML = `<span class="loadout-key">Q</span><div><strong>${spec.ability} <small>${spec.cooldown}s recharge</small></strong><p>${spec.detail} <em>${spec.passive}</em></p></div>`;
}
function render() {
  const s = state ?? scene.state ?? createState(previewLevel);
  const plan = levelOf(s), me = s.players.find(p => p.id === playerId), host = s.host === playerId;
  const exposedGuard = me && knockoutTarget(s, me);
  if (keypad.open && (!me || puzzlePanel(s, me)?.kind !== activePanel)) keypad.close();
  if (keypad.open) {
    el('keypad-intel').textContent = activePanel === 'code' ? `Your scraps: ${knownCode(s, playerId)}`
      : activePanel === 'colors' ? 'Use the order from the crew’s private scraps.' : 'Route power from the left of tile 1 to the right of tile 9.';
    if (activePanel === 'circuit') renderCircuit(s);
    positionPanel();
  }
  if (!me?.caught) hide('capture-flash', true);
  el<HTMLButtonElement>('knockout').disabled = !exposedGuard;
  el('knockout-status').textContent = exposedGuard ? 'Guard exposed · knock out for 5s' : 'Get close behind a guard · 5s knockout';
  const taken = s.loot.filter(l => l.taken).length;
  document.body.classList.toggle('playing', s.phase === 'playing');
  document.body.classList.toggle('hunting', s.alarm && s.phase === 'playing');
  document.documentElement.style.setProperty('--job-accent', plan.accent);
  el('brief-title').textContent = plan.name;
  el<HTMLButtonElement>('practice').disabled = connecting || plan.minPlayers > 1;
  el('practice').title = plan.minPlayers > 1 ? 'Clockwork needs two thieves. Create a crew and invite a friend.' : '';
  el('brief-description').textContent = plan.description;
  el('venue').textContent = plan.venue;
  renderPreparation(s);
  if (me && !me.caught && s.phase === 'playing') scene.floor = me.floor;
  const freeFloorView = s.phase !== 'playing' || !me || me.caught;
  const floorKey = `${s.level}:${scene.floor}:${freeFloorView}`;
  if (floorKey !== floorSignature) {
    floorSignature = floorKey;
    el('floors').innerHTML = plan.floorNames.map((name, i) => `<button data-floor="${i}" aria-label="${freeFloorView ? 'View' : 'Current'} floor ${i + 1}: ${name}" aria-pressed="${scene.floor === i}" class="${scene.floor === i ? 'selected' : ''}" ${freeFloorView ? '' : 'disabled'}>F${i + 1}</button>`).join('');
    for (const button of el('floors').querySelectorAll<HTMLButtonElement>('[data-floor]'))
      button.onclick = () => { scene.floor = Number(button.dataset.floor); render(); };
  }
  el('haul').textContent = money(score(s));
  el('loot-count').textContent = `${taken} / ${plan.requiredLoot} · ${s.loot.filter(l => l.taken && l.secured).length} / ${plan.requiredSecured} VAULT`;
  el('loot-track').innerHTML = s.loot.map(l => `<span class="${l.taken ? 'taken' : ''} ${l.secured ? 'secured' : ''}" title="${l.name} · F${l.floor + 1} · ${money(l.value)}${l.secured ? ' · Secured vault' : ''}">${l.secured ? lock : diamond}</span>`).join('');
  el('next-objective').textContent = nextObjective(s);
  const seconds = Math.ceil(s.alarm ? Math.min(s.time, s.alarmTime) : s.time);
  el('clock').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  el('clock').classList.toggle('danger', s.alarm);
  el('status-tag').textContent = s.alarm ? 'HUNT ACTIVE' : 'UNDETECTED';
  el('status-tag').classList.toggle('alarm', s.alarm);
  el('time-meter').style.width = `${seconds / (s.alarm ? plan.huntDuration : plan.duration) * 100}%`;
  el('time-meter').classList.toggle('alarm', s.alarm);
  el('camera-status').textContent = s.blackout > 0 ? `All cameras looped · ${Math.ceil(s.blackout)}s` : s.cooldown > 0 ? `Cameras live · terminal reset ${Math.ceil(s.cooldown)}s` : 'Cameras live on all floors';
  hide('hunt-banner', !s.alarm || s.phase !== 'playing');
  const inventorySignature = JSON.stringify([me?.keys, me?.notes, me?.caught, s.phase]);
  if (el('intel').dataset.signature !== inventorySignature) {
    el('intel').dataset.signature = inventorySignature;
    el('intel').innerHTML = [
      ...(me?.keys ?? []).map(key => `<div class="pocket-key"><span>${escapeText(plan.pickups.find(item => item.id === key)!.label)}</span><button data-drop="${key}" ${s.phase !== 'playing' || me?.caught ? 'disabled' : ''}>Drop</button></div>`),
      ...(me?.notes ?? []).map(note => `<div class="private-note"><span>${escapeText(note.label)}</span><strong>${escapeText(note.value)}</strong></div>`),
    ].join('') || '<p class="muted">No keys or clues yet.</p>';
    for (const button of el('intel').querySelectorAll<HTMLButtonElement>('[data-drop]'))
      button.onclick = () => send({ type: 'drop', key: button.dataset.drop });
  }
  el('crew-count').textContent = `${s.players.length} / ${MAX_PLAYERS}`;
  el('crew').innerHTML = s.players.map(p => {
    const spec = specialist(p.character);
    return `<div class="crew-member ${p.caught ? 'eliminated' : ''}" title="${escapeText(p.name)} / ${spec.name}"><span class="crew-portrait" style="--specialist:${spec.color}">${portrait(p.character)}</span><span><strong>${escapeText(p.name)} ${p.id === playerId ? '<small>YOU</small>' : ''}</strong><span class="crew-role">${spec.name} · ${p.caught ? 'OUT' : s.phase === 'lobby' ? 'ready' : inExit(p) ? 'getaway' : `F${p.floor + 1}`}</span></span><span class="crew-indicator ${p.caught ? 'down' : ''}"></span></div>`;
  }).join('');
  const spec = specialist(me?.character ?? 'wisp');
  if (abilityPortrait !== spec.id) {
    abilityPortrait = spec.id; el('ability-portrait').innerHTML = portrait(spec.id);
  }
  el('ability-portrait').style.setProperty('--specialist', spec.color);
  el('ability-name').textContent = spec.ability;
  el('ability-owner').textContent = `${spec.name} / ${spec.role.toUpperCase()}`;
  el('ability').title = spec.detail;
  el('ability-status').textContent = !me || s.phase !== 'playing' ? 'BRIEFING' : me.caught ? 'TAGGED OUT' : me.abilityTime > 0 ? `${spec.short.toUpperCase()} ${Math.ceil(me.abilityTime)}s` : me.abilityCooldown > 0 ? `${Math.ceil(me.abilityCooldown)}s RECHARGE` : 'ACTIVATE';
  el<HTMLButtonElement>('ability').disabled = !me || s.phase !== 'playing' || me.caught || me.abilityCooldown > 0;
  el('ability-meter').style.width = `${me?.abilityTime ? me.abilityTime / spec.duration * 100 : me ? (1 - me.abilityCooldown / spec.cooldown) * 100 : 100}%`;
  el('ability-meter').style.background = spec.color;
  el<HTMLButtonElement>('invite').disabled = !me;
  hide('leave', !me); hide('action', true);
  if (!me) return;
  el('connection').textContent = `● CREW ${new URLSearchParams(location.search).get('room')?.slice(0, 6).toUpperCase() ?? ''}`;
  el('lobby-count').textContent = `${s.players.length} / ${MAX_PLAYERS}`;
  if (document.activeElement !== el('player-name')) el<HTMLInputElement>('player-name').value = me.name;
  el<HTMLButtonElement>('start').disabled = !host || s.players.length < plan.minPlayers;
  el('start').textContent = !host ? 'Waiting for host…' : s.players.length < plan.minPlayers ? 'Needs two thieves' : 'Start heist →';
  el<HTMLButtonElement>('rematch').disabled = !host;
  el('rematch').textContent = host ? 'Return to briefing ↗' : 'Waiting for host to return to briefing…';
  el<HTMLButtonElement>('next-job').disabled = !host;
  hide('next-job', s.phase !== 'won');
  el('next-job').textContent = s.level < LEVELS.length - 1 ? 'Next job →' : 'Back to Nightjar →';
  if (s.phase === 'lobby') showPanel('lobby');
  else if (s.phase === 'playing') {
    showPanel(null);
    const action = objective(s, me);
    const atVault = !s.vaultOpen && me.floor === plan.vault.panel.floor && Math.hypot(me.x - plan.vault.panel.x, me.y - plan.vault.panel.y) < 43;
    const panel = puzzlePanel(s, me);
    if (me.caught || action || haulReady(s) || atVault || panel) {
      hide('action', false);
      el('action').textContent = me.caught ? 'TAGGED OUT · Spectate with floor tabs. Call out your private clues.' : action ? `[ ${action.destination ? 'TAP' : 'HOLD'} E ] ${action.label}` : panel ? `[ E ] Open ${panel.kind === 'code' ? 'keypad' : panel.kind + ' panel'}` : atVault ? nextObjective(s) : inExit(me) ? 'Waiting for the surviving crew.' : 'Get the crew to the van on F1!';
    }
  } else {
    showPanel('result');
    el('result-kicker').textContent = s.phase === 'won' ? 'SOMEONE IS HAVING A VERY BAD MORNING' : 'THE HOUSE ALWAYS HAS A BACKUP PLAN';
    el('result-title').innerHTML = s.phase === 'won' ? 'An unreasonable<br><em>payday.</em>' : 'A good crew.<br><em>A bad night.</em>';
    el('result-reason').textContent = s.reason;
    el('result-score').textContent = s.phase === 'won' ? `${money(score(s))} / ${taken} pieces` : `${taken} bagged / $0 escaped`;
  }
  if (s.message !== lastMessage) {
    if (lastMessage) beep();
    lastMessage = s.message; el('radio').textContent = `“${s.message}”`;
  }
  if (s.alarm && !priorAlarm) beep(true);
  priorAlarm = s.alarm;
}

el('create').onclick = el('practice').onclick = () => void create();
function saveName() {
  const input = el<HTMLInputElement>('player-name');
  if (!input.value.trim() || [...input.value.trim()].length > 18) {
    notice('Choose a name of 1–18 characters.');
    return false;
  }
  send({ type: 'name', name: input.value });
  return true;
}
el('player-name').onchange = saveName;
el('start').onclick = () => { if (saveName()) { el<HTMLInputElement>('player-name').blur(); send({ type: 'start' }); } };
el('rematch').onclick = () => send({ type: 'rematch' });
el('next-job').onclick = () => send({ type: 'next' });
el('ability').onclick = () => send({ type: 'ability' });
el('knockout').onclick = () => send({ type: 'knockout' });
el('invite').onclick = el('copy-lobby').onclick = () => void invite();
el('new-room').onclick = el('leave').onclick = () => location.assign(location.pathname);
const dialog = el<HTMLDialogElement>('help-dialog');
const keypad = el<HTMLDialogElement>('keypad-dialog');
document.querySelector<HTMLDivElement>('.stage')!.appendChild(keypad);
el('game').tabIndex = 0;
let activePanel: 'code' | 'colors' | 'circuit' = 'code';
let colorEntry: Color[] = [];
function positionPanel() {
  if (!keypad.open || !state) return;
  const me = state.players.find(p => p.id === playerId);
  const panel = me && puzzlePanel(state, me);
  const canvas = el('game').querySelector('canvas');
  if (!panel || !canvas) return;
  const stage = document.querySelector('.stage')!.getBoundingClientRect(), map = canvas.getBoundingClientRect();
  const x = map.left - stage.left + panel.position.x / WIDTH * map.width;
  const y = map.top - stage.top + panel.position.y / HEIGHT * map.height;
  keypad.style.left = `${Math.max(8, Math.min(x + 18, stage.width - keypad.offsetWidth - 8))}px`;
  keypad.style.top = `${Math.max(8, Math.min(y - keypad.offsetHeight / 2, stage.height - keypad.offsetHeight - 8))}px`;
}
function renderCircuit(s: State) {
  for (const button of el('circuit-grid').querySelectorAll<HTMLButtonElement>('[data-tile]')) {
    const tile = Number(button.dataset.tile), rotation = s.circuit[tile];
    if (button.dataset.rotation === String(rotation)) continue;
    button.dataset.rotation = String(rotation);
    const ends = [[20, 0], [40, 20], [20, 40], [0, 20]];
    button.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">${circuitPorts(tile, rotation).map(port => `<path d="M20 20L${ends[port].join(' ')}"/>`).join('')}<circle cx="20" cy="20" r="3"/></svg>`;
  }
}
function openKeypad() {
  if (!state || keypad.open) return;
  const me = state.players.find(p => p.id === playerId);
  const panel = me && puzzlePanel(state, me);
  if (!panel) return;
  activePanel = panel.kind;
  keys.clear(); send({ type: 'input', ...emptyInput() });
  el('keypad-error').textContent = '';
  el<HTMLInputElement>('vault-code').value = '';
  el<HTMLButtonElement>('submit-code').disabled = false;
  colorEntry = []; el('color-entry').textContent = '— — — —';
  hide('keypad-form', panel.kind !== 'code');
  hide('colors-panel', panel.kind !== 'colors');
  hide('circuit-panel', panel.kind !== 'circuit');
  el('keypad-title').textContent = panel.kind === 'code' ? 'Vault keypad' : panel.kind === 'colors' ? 'Color lock' : 'Power routing';
  keypad.show();
  render();
  if (panel.kind === 'code') el('vault-code').focus({ preventScroll: true });
}
el('close-keypad').onclick = () => keypad.close();
keypad.addEventListener('close', () => el('game').focus({ preventScroll: true }));
document.addEventListener('pointerdown', event => {
  if (keypad.open && event.target instanceof Node && !keypad.contains(event.target)) keypad.close();
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-color]')) {
  button.onclick = () => {
    if (colorEntry.length < 4) colorEntry.push(button.dataset.color as Color);
    el('color-entry').textContent = colorEntry.join(' → ');
  };
}
el('clear-colors').onclick = () => { colorEntry = []; el('color-entry').textContent = '— — — —'; };
el('submit-colors').onclick = () => send({ type: 'colors', colors: colorEntry });
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-tile]'))
  button.onclick = () => send({ type: 'rotate', tile: Number(button.dataset.tile) });
el<HTMLFormElement>('keypad-form').onsubmit = event => {
  event.preventDefault();
  if (socket?.readyState !== WebSocket.OPEN) { el('keypad-error').textContent = 'Connection lost. Rejoin a fresh room.'; return; }
  el<HTMLButtonElement>('submit-code').disabled = true;
  send({ type: 'vault-code', code: el<HTMLInputElement>('vault-code').value });
};
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-digit]')) {
  button.onclick = () => {
    const input = el<HTMLInputElement>('vault-code'), digit = button.dataset.digit!;
    input.value = digit === 'Clear' ? '' : digit === '⌫' ? input.value.slice(0, -1) : (input.value + digit).slice(0, 4);
    input.focus();
  };
}
function beginInteract() {
  const me = state?.players.find(p => p.id === playerId);
  if (state && me && puzzlePanel(state, me)) { openKeypad(); return; }
  if (state && me && objective(state, me)?.destination) send({ type: 'stairs' });
  keys.add('e'); sendInput();
}
el('help').onclick = () => { keys.clear(); send({ type: 'input', ...emptyInput() }); dialog.showModal(); };
el('close-help').onclick = el('got-it').onclick = () => dialog.close();
el('fullscreen').onclick = () => {
  const operation = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  void operation.catch(() => notice('Your browser blocked full screen. You can still play in the current window.'));
};
el('sound').onclick = () => {
  sound = !sound;
  el('sound').textContent = sound ? 'Sound on' : 'Sound off';
  el('sound').setAttribute('aria-pressed', String(sound));
  beep();
};
const controls = new Set(['w', 'a', 's', 'd', 'e', 'q', 'g', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Shift']);
function normalize(key: string) { return key.length === 1 ? key.toLowerCase() : key; }
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && keypad.open) { event.preventDefault(); keypad.close(); return; }
  if (dialog.open || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = normalize(event.key);
  if (controls.has(key)) {
    event.preventDefault();
    if (key === 'q') { if (!event.repeat) send({ type: 'ability' }); }
    else if (key === ' ') { if (!event.repeat) send({ type: 'knockout' }); }
    else if (key === 'g') {
      const keyId = state?.players.find(p => p.id === playerId)?.keys[0];
      if (!event.repeat && keyId) send({ type: 'drop', key: keyId });
    }
    else if (key === 'e') { if (!event.repeat) beginInteract(); }
    else keys.add(key);
  }
});
window.addEventListener('keyup', event => { const key = normalize(event.key); keys.delete(key); if (key === 'e') sendInput(); });
window.addEventListener('blur', () => { keys.clear(); send({ type: 'input', ...emptyInput() }); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { keys.clear(); send({ type: 'input', ...emptyInput() }); }
});
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
  const key = button.dataset.key!;
  button.onpointerdown = event => {
    if (key === 'e') { event.preventDefault(); beginInteract(); if (keypad.open) return; }
    event.preventDefault(); button.setPointerCapture(event.pointerId); keys.add(key);
  };
  button.onpointerup = button.onpointercancel = () => { keys.delete(key); sendInput(); };
  button.onlostpointercapture = () => { keys.delete(key); sendInput(); };
}
function sendInput() {
  if (!playerId || state?.phase !== 'playing') return;
  send({
    type: 'input',
    x: Number(keys.has('d') || keys.has('ArrowRight')) - Number(keys.has('a') || keys.has('ArrowLeft')),
    y: Number(keys.has('s') || keys.has('ArrowDown')) - Number(keys.has('w') || keys.has('ArrowUp')),
    interact: keys.has('e'), sprint: keys.has('Shift'),
  });
}
setInterval(sendInput, 80);
render();
const room = new URLSearchParams(location.search).get('room');
if (room) {
  if (/^[a-f0-9]{12}$/.test(room)) connect(room);
  else notice('That invite link is invalid. Assemble a new crew to get a fresh link.');
}
