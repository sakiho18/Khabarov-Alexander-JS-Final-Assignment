import { play } from '../game.js';
import { setConsoleLogging, setLogListener } from '../logger.js';
import { getRoleKey, getWeaponKey } from '../arena/roles.js';
import { createSoundEngine } from '../arena/sfx.js';
import { ArenaCanvasRenderer } from '../arena/renderer.js';

import { createPresetPlayers, getWeaponDamage } from './formatters.js';
import { playSfxForBeat } from './playback.js';
import {
  findNextRoundEndIndex,
  recordBattleTimeline,
} from './timeline.js';
import { createChronicleView } from './chronicle.js';
import { createRosterView } from './roster.js';

function clampGaugePercent(rawPercent) {
  return Math.max(5, Math.min(100, rawPercent));
}

function collectArenaElements() {
  return {
    roundCounter: document.getElementById('round-counter'),
    btnToggle: document.getElementById('btn-toggle'),
    btnStep: document.getElementById('btn-step'),
    btnInstant: document.getElementById('btn-instant'),
    btnReset: document.getElementById('btn-reset'),

    btnRules: document.getElementById('btn-rules'),
    rulesDialog: document.getElementById('rules-dialog'),
    btnRulesClose: document.getElementById('btn-rules-close'),
    btnSound: document.getElementById('btn-sound'),

    btnPrevStep: document.getElementById('btn-prev-step'),
    btnNextStep: document.getElementById('btn-next-step'),
    timelineSlider: document.getElementById('timeline-slider'),
    timelinePosition: document.getElementById('timeline-position'),

    arenaCanvas: document.getElementById('arena-canvas'),
    arenaFocusInfo: document.getElementById('arena-focus-info'),
    btnUnpin: document.getElementById('btn-unpin'),
    luckGauge: document.getElementById('luck-gauge'),
    luckGaugeLabel: document.getElementById('luck-gauge-label'),
    luckGaugeFill: document.getElementById('luck-gauge-fill'),

    winnerBanner: document.getElementById('winner-banner'),
    rosterContainer: document.getElementById('fighter-roster'),
    spotlightContainer: document.getElementById('fighter-spotlight'),
    logList: document.getElementById('battle-log'),
    speedButtons: Array.from(document.querySelectorAll('[data-speed]')),
    presetButtons: Array.from(document.querySelectorAll('[data-preset]')),
  };
}

function createInitialState() {
  return {
    players: [],
    playerIds: new WeakMap(),
    nextPlayerId: 1,
    preset: 'all',
    speedMultiplier: 1,

    timeline: null,
    currentIndex: 0,
    displayedRound: 0,
    isFinished: false,
    winner: null,

    isAutoPlaying: false,
    isAnimating: false,
    isSteppingSingle: false,
    playbackToken: 0,
    displayedSnapshot: [],
    activeActorId: null,
    damagedActorId: null,

    logEntries: [],
    isCapturingLogs: false,
    captureTarget: null,

    hoveredCanvasId: null,
    hoveredCardId: null,
    pinnedPlayerId: null,
    lastRendererFocusId: null,
  };
}

function createFighterSnapshots(players, resolvePlayerId) {
  return players.map((player) => {
    const weapon = player.weapon;

    return {
      id: resolvePlayerId(player),
      name: player.name,
      description: player.description,
      roleKey: getRoleKey(player),

      weaponKey: getWeaponKey(weapon),
      weaponName: weapon.name,
      weaponRange: weapon.range,
      weaponDamage: getWeaponDamage(weapon),
      weaponDurability: weapon.durability,
      weaponInitDurability: weapon.initDurability,

      position: player.position,
      life: player.life,
      initLife: player.initLife,
      magic: player.magic,
      initMagic: player.initMagic,

      speed: player.speed,
      attack: player.attack,
      agility: player.agility,
      luck: player.luck,
      isDead: player.isDead(),
    };
  });
}

function findSnapshotById(snapshot, fighterId) {
  if (!fighterId) {
    return null;
  }

  for (let i = 0; i < snapshot.length; i += 1) {
    if (snapshot[i].id === fighterId) {
      return snapshot[i];
    }
  }

  return null;
}

function selectSpotlightFighter(snapshot, focusFighter, activeActorId) {
  if (focusFighter) {
    return focusFighter;
  }

  const activeFighter = findSnapshotById(snapshot, activeActorId);
  if (activeFighter) {
    return activeFighter;
  }

  for (let i = 0; i < snapshot.length; i += 1) {
    if (!snapshot[i].isDead) {
      return snapshot[i];
    }
  }

  return snapshot[0] || null;
}

function renderLuckGauge(elements, telemetry) {
  const { luckRoll, luckThreshold } = telemetry || {};
  const isRoll = Number.isFinite(luckRoll);
  const value = isRoll ? luckRoll : luckThreshold;
  elements.luckGauge.hidden = !Number.isFinite(value);

  if (!elements.luckGauge.hidden) {
    const label = isRoll ? 'Оценка удачи: ' : 'Порог удачи: > ';
    elements.luckGaugeLabel.textContent = label + value.toFixed(2);
    elements.luckGaugeFill.style.width = `${clampGaugePercent(value / 1.2 * 100)}%`;
    elements.luckGaugeFill.classList.toggle('is-threshold', !isRoll);
  }
}

function renderTimelineControls(elements, hasTimelineRecord, currentIndex, lastIndex) {
  const hasSteps = hasTimelineRecord && lastIndex > 0;

  if (elements.timelineSlider) {
    elements.timelineSlider.min = '0';
    elements.timelineSlider.max = String(lastIndex);
    elements.timelineSlider.value = String(currentIndex);
    elements.timelineSlider.disabled = !hasSteps;
    const percent = hasSteps ? currentIndex / lastIndex * 100 : 0;
    elements.timelineSlider.style.setProperty('--progress', `${percent}%`);
  }

  if (elements.timelinePosition) {
    elements.timelinePosition.textContent = `${currentIndex} / ${lastIndex}`;
  }

  if (elements.btnPrevStep) {
    elements.btnPrevStep.disabled = !hasSteps || currentIndex <= 0;
  }

  if (elements.btnNextStep) {
    elements.btnNextStep.disabled = hasTimelineRecord && currentIndex >= lastIndex;
  }
}

function renderSoundButton(btnSound, enabled) {
  if (!btnSound) {
    return;
  }

  btnSound.setAttribute('aria-pressed', String(enabled));
  btnSound.title = enabled ? 'Выключить звук (M)' : 'Включить звук (M)';
}

function syncPresetButtons(presetButtons, activePreset) {
  for (let i = 0; i < presetButtons.length; i += 1) {
    const button = presetButtons[i];
    const isSelected = button.dataset.preset === activePreset;
    button.classList.toggle('is-active', isSelected);
    button.setAttribute('aria-pressed', String(isSelected));
  }
}

function syncSpeedButtons(speedButtons, selectedButton) {
  for (let i = 0; i < speedButtons.length; i += 1) {
    const currentBtn = speedButtons[i];
    const isSelected = currentBtn === selectedButton;
    currentBtn.classList.toggle('is-active', isSelected);
    currentBtn.setAttribute('aria-pressed', String(isSelected));
  }
}

function isInteractiveSpaceTarget(target) {
  const tagName = target ? target.tagName : '';

  return (
    tagName === 'BUTTON'
    || tagName === 'SUMMARY'
    || tagName === 'A'
    || Boolean(target && target.classList && target.classList.contains('roster-tile'))
  );
}

function closeRulesDialog(dialog) {
  if (!dialog || !dialog.open) {
    return;
  }

  if (typeof dialog.close === 'function') {
    dialog.close();
  } else {
    dialog.removeAttribute('open');
  }
}

function wireRulesDialog(elements) {
  const dialog = elements.rulesDialog;
  if (!dialog) {
    return;
  }

  if (elements.btnRules) {
    elements.btnRules.addEventListener('click', () => {
      if (dialog.open) {
        return;
      }

      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    });
  }

  if (elements.btnRulesClose) {
    elements.btnRulesClose.addEventListener('click', () => {
      closeRulesDialog(dialog);
    });
  }

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      closeRulesDialog(dialog);
    }
  });
}

function bindControlEvents(elements, handlers) {
  elements.btnToggle.addEventListener('click', handlers.onTogglePlay);
  elements.btnStep.addEventListener('click', handlers.onStepClick);
  elements.btnInstant.addEventListener('click', handlers.onInstantBattle);
  elements.btnReset.addEventListener('click', handlers.onReset);

  if (elements.btnPrevStep) {
    elements.btnPrevStep.addEventListener('click', handlers.onPrevStep);
  }

  if (elements.btnNextStep) {
    elements.btnNextStep.addEventListener('click', handlers.onNextStep);
  }

  if (elements.timelineSlider) {
    elements.timelineSlider.addEventListener('input', handlers.onSliderInput);
  }

  if (elements.btnSound) {
    elements.btnSound.addEventListener('click', handlers.onSoundToggle);
  }

  if (elements.btnUnpin) {
    elements.btnUnpin.addEventListener('click', handlers.onUnpin);
  }

  for (let i = 0; i < elements.speedButtons.length; i += 1) {
    const button = elements.speedButtons[i];
    button.addEventListener('click', () => handlers.onSpeedSelect(button));
  }

  for (let i = 0; i < elements.presetButtons.length; i += 1) {
    const button = elements.presetButtons[i];
    button.addEventListener('click', () => handlers.onPresetSelect(button.dataset.preset));
  }

  wireRulesDialog(elements);
  document.addEventListener('keydown', handlers.onKeyDown);
  window.addEventListener('beforeunload', handlers.onBeforeUnload);
}

export function initArenaUI() {
  const elements = collectArenaElements();
  if (!elements.arenaCanvas || !elements.rosterContainer || !elements.logList) {
    return;
  }

  const sfx = createSoundEngine();
  const chronicle = createChronicleView(elements.logList);
  const state = createInitialState();

  const rosterView = createRosterView(
    elements.rosterContainer,
    elements.spotlightContainer,
    elements.winnerBanner,
    {
      onHover(fighterId) {
        state.hoveredCardId = fighterId;
        syncFocusUI();
      },

      onLeave(fighterId) {
        if (state.hoveredCardId === fighterId) {
          state.hoveredCardId = null;
          syncFocusUI();
        }
      },

      onPinToggle(fighterId) {
        state.pinnedPlayerId = state.pinnedPlayerId === fighterId ? null : fighterId;
        syncFocusUI();
      },
    },
  );

  const renderer = new ArenaCanvasRenderer(elements.arenaCanvas, {
    onHoverFighter(fighterId) {
      state.hoveredCanvasId = fighterId || null;
      syncFocusUI();
    },

    onSelectFighter(fighterId) {
      state.pinnedPlayerId = state.pinnedPlayerId === fighterId ? null : fighterId;
      syncFocusUI();
    },
  });

  function getPlayerId(player) {
    if (!state.playerIds.has(player)) {
      const assignedId = `fighter-${state.nextPlayerId}`;
      state.nextPlayerId += 1;
      state.playerIds.set(player, assignedId);
    }

    return state.playerIds.get(player);
  }

  function getLastFrameIndex() {
    if (!state.timeline || state.timeline.frames.length === 0) {
      return 0;
    }

    return state.timeline.frames.length - 1;
  }

  function getCurrentFrame() {
    if (!state.timeline || state.timeline.frames.length === 0) {
      return null;
    }

    return state.timeline.frames[state.currentIndex] || null;
  }

  function isTimelineAtEnd() {
    if (!state.timeline) {
      return false;
    }

    return state.currentIndex >= getLastFrameIndex();
  }

  function isContinuousPlayback() {
    return state.isAutoPlaying || (state.isAnimating && !state.isSteppingSingle);
  }

  function getActiveFocusId() {
    if (state.hoveredCanvasId && findSnapshotById(state.displayedSnapshot, state.hoveredCanvasId)) {
      return state.hoveredCanvasId;
    }

    if (state.hoveredCardId && findSnapshotById(state.displayedSnapshot, state.hoveredCardId)) {
      return state.hoveredCardId;
    }

    if (state.pinnedPlayerId && findSnapshotById(state.displayedSnapshot, state.pinnedPlayerId)) {
      return state.pinnedPlayerId;
    }

    return null;
  }

  function getViewState() {
    return {
      activeActorId: state.activeActorId,
      damagedActorId: state.damagedActorId,
      focusId: getActiveFocusId(),
      pinnedId: state.pinnedPlayerId,
    };
  }

  function handleLogEntry(entry) {
    if (!state.isCapturingLogs || !entry || state.captureTarget === null) {
      return;
    }

    state.captureTarget.push({
      entry,
      snapshot: createFighterSnapshots(state.players, getPlayerId),
    });
  }

  function renderPlaybackControls() {
    const playing = isContinuousPlayback();
    const ended = isTimelineAtEnd();
    const startLabel = state.currentIndex > 0 ? 'Продолжить' : 'Начать бой';

    elements.roundCounter.textContent = String(state.displayedRound);
    elements.btnToggle.textContent = playing ? 'Пауза' : ended ? 'Повтор боя' : startLabel;
    elements.btnToggle.classList.toggle('is-playing', playing);
    elements.btnStep.disabled = playing || ended;
    elements.btnInstant.disabled = ended && !playing;
  }

  function renderFocusInfo(fighter) {
    elements.arenaFocusInfo.hidden = !fighter;
    elements.arenaFocusInfo.textContent = '';
    if (fighter) {
      const { position, weaponRange } = fighter;
      elements.arenaFocusInfo.textContent = `Радиус: клетки ${position - weaponRange}..${position + weaponRange}`;
    }

    renderLuckGauge(elements, fighter ? null : getCurrentFrame()?.telemetry);
  }

  function syncFocusUI() {
    const snapshot = state.displayedSnapshot;
    const focusId = getActiveFocusId();
    const focusFighter = findSnapshotById(snapshot, focusId);
    const spotlightFighter = selectSpotlightFighter(snapshot, focusFighter, state.activeActorId);
    const pinnedId = state.pinnedPlayerId;
    const rendererFocusId = state.hoveredCardId || pinnedId;
    const stickToBottom = chronicle.isNearBottom();

    rosterView.syncSelection(focusId, pinnedId);
    rosterView.renderSpotlight(spotlightFighter);
    elements.btnUnpin.hidden = !pinnedId || pinnedId !== focusId;
    renderFocusInfo(focusFighter);

    if (rendererFocusId !== state.lastRendererFocusId) {
      state.lastRendererFocusId = rendererFocusId;
      renderer.setFocusedFighter(rendererFocusId);
    }

    if (stickToBottom) {
      chronicle.scrollToBottom();
    }
  }

  function ensureTimelineRecorded() {
    if (state.timeline) {
      return state.timeline;
    }

    const initialSnapshot = state.displayedSnapshot.length > 0
      ? state.displayedSnapshot
      : createFighterSnapshots(state.players, getPlayerId);

    const timeline = recordBattleTimeline(initialSnapshot, () => {
      const rawEvents = [];
      let winner = null;

      state.captureTarget = rawEvents;
      state.isCapturingLogs = true;
      setConsoleLogging(false);

      try {
        winner = play(state.players);
      } finally {
        setConsoleLogging(true);
        state.isCapturingLogs = false;
        state.captureTarget = null;
      }

      return {
        winner: winner || null,
        rawEvents,
      };
    });

    state.timeline = timeline;
    state.currentIndex = 0;

    renderTimelineControls(elements, true, 0, getLastFrameIndex());
    return timeline;
  }

  function applyFrameState(frame, isFinalFrame) {
    const lastIndex = getLastFrameIndex();

    state.currentIndex = frame.index;
    state.displayedSnapshot = frame.snapshot;
    state.displayedRound = frame.round;
    state.activeActorId = frame.activeActorId || null;
    state.damagedActorId = frame.damagedActorId || null;
    state.isFinished = isFinalFrame;
    state.winner = isFinalFrame && state.timeline ? state.timeline.winner : null;

    rosterView.sync(frame.snapshot, getViewState());
    rosterView.renderWinner(state.winner, state.displayedRound, isFinalFrame);
    renderTimelineControls(elements, state.timeline !== null, frame.index, lastIndex);
    renderPlaybackControls();
  }

  function pausePlayback() {
    state.playbackToken += 1;
    state.isAutoPlaying = false;
    state.isAnimating = false;
    state.isSteppingSingle = false;

    const frame = getCurrentFrame();
    if (frame) {
      const isFinalFrame = frame.index === getLastFrameIndex();
      applyFrameState(frame, isFinalFrame);
      renderer.flushAnimations(frame.snapshot, frame.tacticalCue || null);

      if (isFinalFrame && state.winner) {
        renderer.triggerVictory(getPlayerId(state.winner), state.winner.name);
      }
    } else {
      state.activeActorId = null;
      state.damagedActorId = null;

      renderer.flushAnimations(state.displayedSnapshot, null);
      rosterView.sync(state.displayedSnapshot, getViewState());
      renderPlaybackControls();
    }

    syncFocusUI();
  }

  function seekToFrame(targetIndex) {
    if (!state.timeline || state.timeline.frames.length === 0) {
      return;
    }

    state.playbackToken += 1;
    state.isAutoPlaying = false;
    state.isAnimating = false;
    state.isSteppingSingle = false;

    const lastIndex = getLastFrameIndex();
    const clampedIndex = Math.max(0, Math.min(lastIndex, targetIndex));
    const frame = state.timeline.frames[clampedIndex];
    const isFinalFrame = clampedIndex === lastIndex;

    state.logEntries = state.timeline.entries.slice(0, frame.logEndIndex);
    applyFrameState(frame, isFinalFrame);

    renderer.flushAnimations(frame.snapshot, frame.tacticalCue || null);
    if (isFinalFrame && state.winner) {
      renderer.triggerVictory(getPlayerId(state.winner), state.winner.name);
    }

    chronicle.render(state.logEntries, frame.entry || null);
    syncFocusUI();

    if (frame.index > 0) {
      chronicle.scrollToBottom();
    }
  }

  async function playRange(stopAtIndex, autoContinue) {
    if (!state.timeline || state.timeline.frames.length === 0) {
      return;
    }

    const lastIndex = getLastFrameIndex();
    const targetEnd = Math.max(state.currentIndex, Math.min(lastIndex, stopAtIndex));
    if (state.currentIndex >= targetEnd) {
      return;
    }

    state.playbackToken += 1;
    const activeToken = state.playbackToken;
    const isSingleStep = !autoContinue && targetEnd - state.currentIndex === 1;
    state.isAnimating = true;
    state.isAutoPlaying = autoContinue;
    state.isSteppingSingle = isSingleStep;
    renderPlaybackControls();

    for (let nextIndex = state.currentIndex + 1; nextIndex <= targetEnd; nextIndex += 1) {
      if (activeToken !== state.playbackToken) {
        return;
      }

      const frame = state.timeline.frames[nextIndex];
      const isFinalFrame = nextIndex === lastIndex;
      const prevLogCount = state.logEntries.length;
      const canAppendSingle = (
        frame.logEndIndex === prevLogCount + 1
        && frame.entry
        && state.timeline.entries[prevLogCount] === frame.entry
      );
      let shouldScrollChronicle = false;

      if (canAppendSingle) {
        shouldScrollChronicle = chronicle.append(frame.entry, state.logEntries);
      } else {
        state.logEntries = state.timeline.entries.slice(0, frame.logEndIndex);
        shouldScrollChronicle = frame.index > 0;
        chronicle.render(state.logEntries, frame.entry || null);
      }

      applyFrameState(frame, isFinalFrame);
      syncFocusUI();

      if (shouldScrollChronicle) {
        chronicle.scrollToBottom();
      }

      renderer.setTacticalCue(frame.tacticalCue || null);

      if (frame.beat) {
        playSfxForBeat(sfx, frame.beat);
        await renderer.playBeat(frame.beat, state.speedMultiplier);
      } else {
        renderer.syncRoster(frame.snapshot, frame.tacticalCue || null);
      }

      if (activeToken !== state.playbackToken) {
        return;
      }
    }

    if (activeToken !== state.playbackToken) {
      return;
    }

    state.isAnimating = false;
    state.isAutoPlaying = false;
    state.isSteppingSingle = false;

    const finalReached = state.currentIndex === lastIndex;
    const endFrame = getCurrentFrame();

    if (finalReached && state.winner) {
      renderer.triggerVictory(getPlayerId(state.winner), state.winner.name);
    }

    if (endFrame) {
      applyFrameState(endFrame, finalReached);
    } else {
      renderPlaybackControls();
    }

    syncFocusUI();
  }

  function handleTogglePlay() {
    if (isContinuousPlayback()) {
      pausePlayback();
      return;
    }

    if (state.timeline && isTimelineAtEnd()) {
      const lastIndex = getLastFrameIndex();
      seekToFrame(0);
      playRange(lastIndex, true);
      return;
    }

    const timeline = ensureTimelineRecorded();
    const lastIndex = timeline.frames.length - 1;
    if (state.currentIndex < lastIndex) {
      playRange(lastIndex, true);
    }
  }

  function handleStepClick() {
    if (isContinuousPlayback()) {
      return;
    }

    const timeline = ensureTimelineRecorded();
    const lastIndex = timeline.frames.length - 1;

    if (state.currentIndex >= lastIndex) {
      return;
    }

    const nextRoundEnd = findNextRoundEndIndex(timeline.frames, state.currentIndex);
    const stopIndex = Number.isInteger(nextRoundEnd) && nextRoundEnd > state.currentIndex
      ? nextRoundEnd
      : Math.min(lastIndex, state.currentIndex + 1);

    playRange(stopIndex, false);
  }

  function handlePrevStep() {
    if (state.isAutoPlaying || state.isAnimating) {
      pausePlayback();
    }

    if (state.timeline && state.currentIndex > 0) {
      seekToFrame(state.currentIndex - 1);
    }
  }

  function handleNextStep() {
    if (state.isAutoPlaying || state.isAnimating) {
      pausePlayback();
    }

    const timeline = ensureTimelineRecorded();
    const lastIndex = timeline.frames.length - 1;

    if (state.currentIndex < lastIndex) {
      playRange(state.currentIndex + 1, false);
    }
  }

  function handleSliderInput() {
    if (!state.timeline || !elements.timelineSlider) {
      return;
    }

    const targetIndex = Number(elements.timelineSlider.value);
    if (Number.isFinite(targetIndex)) {
      seekToFrame(targetIndex);
    }
  }

  function handleInstantBattle() {
    if (state.isAutoPlaying || state.isAnimating) {
      pausePlayback();
    }

    const timeline = ensureTimelineRecorded();
    const lastIndex = timeline.frames.length - 1;

    seekToFrame(lastIndex);

    if (state.winner) {
      sfx.playVictory();
    }
  }

  function resetArena(nextPreset) {
    state.playbackToken += 1;
    state.isAutoPlaying = false;
    state.isAnimating = false;
    state.isSteppingSingle = false;

    if (nextPreset) {
      state.preset = nextPreset;
    }

    state.players = createPresetPlayers(state.preset);
    state.timeline = null;
    state.currentIndex = 0;
    state.displayedRound = 0;
    state.isFinished = false;
    state.winner = null;
    state.activeActorId = null;
    state.damagedActorId = null;

    state.hoveredCanvasId = null;
    state.hoveredCardId = null;
    state.pinnedPlayerId = null;
    state.lastRendererFocusId = null;
    state.logEntries = [];

    syncPresetButtons(elements.presetButtons, state.preset);

    const initialSnapshot = createFighterSnapshots(state.players, getPlayerId);
    state.displayedSnapshot = initialSnapshot;

    renderer.flushAnimations(initialSnapshot, null);
    renderer.syncRoster(initialSnapshot, null);
    renderer.setFocusedFighter(null);

    renderTimelineControls(elements, false, 0, 0);
    chronicle.render(state.logEntries, null);
    rosterView.rebuild(initialSnapshot, getViewState());
    rosterView.renderWinner(state.winner, state.displayedRound, state.isFinished);
    renderPlaybackControls();
    syncFocusUI();
  }

  function handleSpeedSelection(button) {
    const chosenMultiplier = Number(button.dataset.speed);
    if (!Number.isFinite(chosenMultiplier) || chosenMultiplier <= 0) {
      return;
    }

    state.speedMultiplier = chosenMultiplier;
    syncSpeedButtons(elements.speedButtons, button);
  }

  function handleSoundToggle() {
    sfx.setEnabled(!sfx.isEnabled());
    renderSoundButton(elements.btnSound, sfx.isEnabled());
  }

  function handleKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (event.code === 'Escape') {
      if (elements.rulesDialog && elements.rulesDialog.open) {
        event.preventDefault();
        closeRulesDialog(elements.rulesDialog);
        return;
      }

      if (state.pinnedPlayerId) {
        state.pinnedPlayerId = null;
        syncFocusUI();
      }

      return;
    }

    if (elements.rulesDialog && elements.rulesDialog.open) {
      return;
    }

    const target = event.target;
    const tagName = target ? target.tagName : '';
    const isTimelineSlider = target === elements.timelineSlider;

    if (tagName === 'SELECT' || tagName === 'TEXTAREA') {
      return;
    }

    if (tagName === 'INPUT') {
      if (!isTimelineSlider) {
        return;
      }

      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        return;
      }
    }

    if (event.code === 'Space') {
      if (isInteractiveSpaceTarget(target)) {
        return;
      }

      event.preventDefault();
      handleTogglePlay();
      return;
    }

    if (event.code === 'ArrowLeft') {
      event.preventDefault();
      handlePrevStep();
      return;
    }

    if (event.code === 'ArrowRight') {
      event.preventDefault();
      handleNextStep();
      return;
    }

    if (event.code === 'KeyR') {
      resetArena();
      return;
    }

    if (event.code === 'KeyM') {
      handleSoundToggle();
    }
  }

  bindControlEvents(elements, {
    onTogglePlay: handleTogglePlay,
    onStepClick: handleStepClick,
    onInstantBattle: handleInstantBattle,
    onReset: () => resetArena(),

    onPrevStep: handlePrevStep,
    onNextStep: handleNextStep,
    onSliderInput: handleSliderInput,
    onSoundToggle: handleSoundToggle,
    onUnpin: () => {
      state.pinnedPlayerId = null;
      syncFocusUI();
    },

    onSpeedSelect: handleSpeedSelection,
    onPresetSelect: (presetName) => resetArena(presetName),
    onKeyDown: handleKeyDown,
    onBeforeUnload: () => {
      state.playbackToken += 1;
      renderer.destroy();
    },
  });

  renderSoundButton(elements.btnSound, sfx.isEnabled());
  setLogListener(handleLogEntry);
  resetArena('all');
}
