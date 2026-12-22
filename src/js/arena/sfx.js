const preferenceKey = 'rpgArenaSound';

function readPreference() {
  try {
    return window.localStorage.getItem(preferenceKey) !== 'off';
  } catch {
    return true;
  }
}

function writePreference(value) {
  try {
    window.localStorage.setItem(preferenceKey, value ? 'on' : 'off');
    return true;
  } catch {
    return false;
  }
}

function applyMasterGain(masterNode, value) {
  if (!masterNode) {
    return false;
  }

  try {
    masterNode.gain.value = value;
    return true;
  } catch {
    return false;
  }
}

function createNoiseBuffer(context, durationSeconds) {
  const sampleCount = Math.ceil(context.sampleRate * durationSeconds);
  const buffer = context.createBuffer(1, sampleCount, context.sampleRate);
  const channel = buffer.getChannelData(0);

  for (let i = 0; i < channel.length; i += 1) {
    channel[i] = Math.random() * 2 - 1;
  }

  return buffer;
}

function createHallImpulse(context, durationSeconds) {
  const sampleCount = Math.ceil(context.sampleRate * durationSeconds);
  const buffer = context.createBuffer(2, sampleCount, context.sampleRate);

  for (let side = 0; side < 2; side += 1) {
    const channel = buffer.getChannelData(side);
    let smoothed = 0;

    for (let i = 0; i < sampleCount; i += 1) {
      const progress = i / sampleCount;
      const decay = Math.pow(1 - progress, 2.7);
      const raw = (Math.random() * 2 - 1) * decay;
      smoothed = smoothed * 0.72 + raw * 0.28;
      channel[i] = smoothed;
    }
  }

  return buffer;
}

function createVoiceKit(context, dryBus, wetBus, noiseBuffer) {
  const now = context.currentTime;

  function connectOutput(node, wetLevel) {
    node.connect(dryBus);

    if (wetLevel > 0) {
      const send = context.createGain();
      send.gain.value = wetLevel;
      node.connect(send);
      send.connect(wetBus);
    }
  }

  function applyEnvelope(source, output, config) {
    const {
      start,
      attack = 0.008,
      duration,
      volume,
      wet = 0.35,
    } = config;
    const gain = context.createGain();

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    output.connect(gain);
    connectOutput(gain, wet);

    source.start(start);
    source.stop(start + duration + 0.03);
  }

  function playTone(config) {
    const {
      type = 'sine',
      from,
      to = from,
      duration,
      volume,
      delay = 0,
      attack = 0.008,
      wet = 0.35,
      cutoff = 0,
    } = config;

    const oscillator = context.createOscillator();
    const start = now + delay;

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);

    let output = oscillator;
    if (cutoff > 0) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, start);
      oscillator.connect(filter);
      output = filter;
    }

    applyEnvelope(oscillator, output, {
      start,
      attack,
      duration,
      volume,
      wet,
    });
  }

  function playNoise(config) {
    const {
      filterType = 'bandpass',
      from,
      to = from,
      mid = 0,
      quality = 1.4,
      duration,
      volume,
      delay = 0,
      attack = 0.01,
      wet = 0.3,
    } = config;

    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const start = now + delay;

    source.buffer = noiseBuffer;
    filter.type = filterType;
    filter.Q.value = quality;
    filter.frequency.setValueAtTime(from, start);

    if (mid > 0) {
      filter.frequency.exponentialRampToValueAtTime(mid, start + duration * 0.45);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + duration);
    } else {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), start + duration);
    }

    source.connect(filter);
    applyEnvelope(source, filter, {
      start,
      attack,
      duration,
      volume,
      wet,
    });
  }

  function playBrassVoice(pitch, delay, duration, volume) {
    const start = now + delay;
    const filter = context.createBiquadFilter();
    const detunes = [
      -5,
      5,
    ];

    filter.type = 'lowpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(280, start);
    filter.frequency.exponentialRampToValueAtTime(1450, start + 0.09);
    filter.frequency.exponentialRampToValueAtTime(840, start + duration);

    detunes.forEach((detune) => {
      const oscillator = context.createOscillator();
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(pitch, start);
      oscillator.detune.value = detune;
      oscillator.connect(filter);

      applyEnvelope(oscillator, filter, {
        start,
        attack: 0.06,
        duration,
        volume: volume * 0.5,
        wet: 0.62,
      });
    });
  }

  return {
    playTone,
    playNoise,
    playBrassVoice,
  };
}

function createAudioRig() {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) {
    return null;
  }

  const context = new AudioCtor();
  const master = context.createGain();
  const compressor = context.createDynamicsCompressor();
  const dryBus = context.createGain();
  const wetBus = context.createGain();
  const convolver = context.createConvolver();

  master.gain.value = 0.28;
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.14;

  dryBus.gain.value = 0.88;
  wetBus.gain.value = 0.28;
  convolver.buffer = createHallImpulse(context, 1.2);

  dryBus.connect(compressor);
  wetBus.connect(convolver);
  convolver.connect(compressor);
  compressor.connect(master);
  master.connect(context.destination);

  return {
    context,
    master,
    dryBus,
    wetBus,
    noiseBuffer: createNoiseBuffer(context, 1.0),
  };
}

export function createSoundEngine() {
  let enabled = readPreference();
  let rig = null;
  let pending = null;

  function play(effect) {
    if (!enabled) {
      return;
    }

    try {
      if (!rig || rig.context.state === 'closed') {
        rig = createAudioRig();
        if (!rig) {
          return;
        }
      }

      if (rig.context.state !== 'running') {
        const request = {};
        pending = request;
        rig.context.resume().then(() => {
          if (pending === request && enabled && rig && rig.context.state === 'running') {
            effect(createVoiceKit(rig.context, rig.dryBus, rig.wetBus, rig.noiseBuffer));
          }
        }).catch(() => {});
        return;
      }

      pending = null;
      effect(createVoiceKit(rig.context, rig.dryBus, rig.wetBus, rig.noiseBuffer));
    } catch {
      pending = null;
    }
  }

  return {
    isEnabled() {
      return enabled;
    },

    setEnabled(value) {
      enabled = Boolean(value);
      writePreference(enabled);
      pending = null;

      if (rig) {
        applyMasterGain(rig.master, enabled ? 0.28 : 0);
      }

      if (enabled) {
        play(() => {});
      }
    },

    playStep() {
      play(({ playTone, playNoise }) => {
        playTone({
          from: 112,
          to: 44,
          duration: 0.11,
          volume: 0.42,
          wet: 0.25,
        });
        playNoise({
          from: 680,
          to: 240,
          quality: 1.8,
          duration: 0.08,
          volume: 0.22,
          wet: 0.22,
        });
      });
    },

    playSlash(isHeavy = false) {
      play(({ playTone, playNoise }) => {
        playNoise({
          from: isHeavy ? 1850 : 2500,
          to: isHeavy ? 220 : 360,
          quality: isHeavy ? 1.1 : 1.5,
          duration: isHeavy ? 0.34 : 0.2,
          volume: isHeavy ? 0.65 : 0.5,
          attack: 0.018,
          wet: 0.38,
        });
        playTone({
          from: isHeavy ? 165 : 210,
          to: isHeavy ? 42 : 64,
          duration: isHeavy ? 0.28 : 0.16,
          volume: 0.34,
          wet: 0.3,
        });
        playTone({
          from: isHeavy ? 2180 : 2840,
          to: isHeavy ? 1480 : 2160,
          duration: 0.14,
          volume: 0.07,
          delay: 0.02,
          wet: 0.5,
        });
      });
    },

    playArrow() {
      play(({ playTone, playNoise }) => {
        playTone({
          type: 'triangle',
          from: 185,
          to: 112,
          duration: 0.14,
          volume: 0.36,
          cutoff: 920,
          wet: 0.28,
        });
        playTone({
          type: 'triangle',
          from: 370,
          to: 220,
          duration: 0.11,
          volume: 0.18,
          cutoff: 1200,
          wet: 0.28,
        });
        playNoise({
          from: 3800,
          to: 1600,
          quality: 4.2,
          duration: 0.22,
          volume: 0.34,
          delay: 0.02,
          attack: 0.012,
          wet: 0.38,
        });
      });
    },

    playMagic(isStorm = false) {
      play(({ playTone, playNoise }) => {
        const chord = [
          294,
          440,
          587,
          880,
        ];

        chord.forEach((pitch, index) => {
          playTone({
            from: pitch,
            to: pitch * 1.03,
            duration: 0.42,
            volume: 0.12 - index * 0.018,
            delay: index * 0.032,
            attack: 0.03,
            cutoff: 1800,
            wet: 0.68,
          });
        });

        playNoise({
          filterType: 'lowpass',
          from: 1800,
          to: 640,
          duration: 0.36,
          volume: 0.18,
          attack: 0.04,
          wet: 0.62,
        });

        if (isStorm) {
          playNoise({
            filterType: 'highpass',
            from: 2400,
            to: 900,
            duration: 0.11,
            volume: 0.56,
            attack: 0.004,
            wet: 0.45,
          });
          playNoise({
            filterType: 'lowpass',
            from: 1400,
            to: 110,
            duration: 0.68,
            volume: 0.72,
            delay: 0.04,
            attack: 0.025,
            wet: 0.78,
          });
          playTone({
            from: 74,
            to: 32,
            duration: 0.58,
            volume: 0.48,
            delay: 0.04,
            attack: 0.02,
            wet: 0.6,
          });
        }
      });
    },

    playHit(isCrit = false) {
      play(({ playTone, playNoise }) => {
        playTone({
          from: isCrit ? 158 : 145,
          to: isCrit ? 30 : 40,
          duration: isCrit ? 0.3 : 0.19,
          volume: isCrit ? 0.76 : 0.58,
          wet: 0.38,
        });
        playNoise({
          filterType: 'lowpass',
          from: isCrit ? 2200 : 1500,
          to: 190,
          duration: isCrit ? 0.22 : 0.13,
          volume: isCrit ? 0.6 : 0.44,
          attack: 0.004,
          wet: 0.36,
        });

        if (isCrit) {
          const overtones = [
            420,
            635,
            1180,
          ];

          overtones.forEach((pitch, index) => {
            playTone({
              from: pitch,
              to: pitch * 0.94,
              duration: 0.42,
              volume: 0.11 - index * 0.02,
              delay: 0.015,
              wet: 0.7,
            });
          });
        }
      });
    },

    playBlock() {
      play(({ playTone, playNoise }) => {
        const partials = [
          690,
          1904,
          3726,
        ];

        playNoise({
          filterType: 'highpass',
          from: 3400,
          to: 1400,
          duration: 0.07,
          volume: 0.46,
          attack: 0.003,
          wet: 0.4,
        });

        partials.forEach((pitch, index) => {
          playTone({
            from: pitch,
            to: pitch * 0.985,
            duration: 0.38 - index * 0.07,
            volume: 0.22 - index * 0.06,
            wet: 0.62,
          });
        });
      });
    },

    playDodge() {
      play(({ playNoise }) => {
        playNoise({
          from: 380,
          mid: 1450,
          to: 420,
          quality: 1.9,
          duration: 0.24,
          volume: 0.44,
          attack: 0.03,
          wet: 0.35,
        });
      });
    },

    playAbility() {
      play(({ playTone }) => {
        const chime = [
          294,
          440,
          740,
        ];

        chime.forEach((pitch, index) => {
          playTone({
            from: pitch,
            to: pitch * 1.005,
            duration: 0.56,
            volume: 0.18 - index * 0.03,
            delay: index * 0.045,
            attack: 0.035,
            wet: 0.75,
          });
        });
      });
    },

    playWeaponBreak() {
      play(({ playTone, playNoise }) => {
        const shards = [
          1420,
          2190,
          1780,
          2860,
        ];

        playNoise({
          filterType: 'highpass',
          from: 2900,
          to: 850,
          duration: 0.22,
          volume: 0.52,
          attack: 0.004,
          wet: 0.48,
        });

        shards.forEach((pitch, index) => {
          playTone({
            from: pitch,
            to: pitch * 0.88,
            duration: 0.22,
            volume: 0.16,
            delay: 0.03 + index * 0.048,
            wet: 0.62,
          });
        });
      });
    },

    playDeath() {
      play(({ playTone, playNoise }) => {
        const bellPartials = [
          147,
          220,
          348,
          587,
        ];

        bellPartials.forEach((pitch, index) => {
          playTone({
            from: pitch,
            to: pitch * 0.992,
            duration: 0.82 - index * 0.08,
            volume: 0.24 - index * 0.045,
            attack: 0.015,
            wet: 0.8,
          });
        });

        playNoise({
          filterType: 'lowpass',
          from: 520,
          to: 140,
          duration: 0.62,
          volume: 0.26,
          delay: 0.05,
          attack: 0.08,
          wet: 0.65,
        });
      });
    },

    playVictory() {
      play(({ playTone, playBrassVoice }) => {
        const firstChord = [
          146.8,
          220,
          293.7,
        ];
        const secondChord = [
          185,
          220,
          293.7,
          370,
        ];

        playTone({
          from: 92,
          to: 68,
          duration: 0.55,
          volume: 0.52,
          wet: 0.55,
        });

        firstChord.forEach((pitch) => {
          playBrassVoice(pitch, 0.04, 0.48, 0.13);
        });

        secondChord.forEach((pitch) => {
          playBrassVoice(pitch, 0.46, 0.92, 0.14);
        });

        playTone({
          from: 92,
          to: 73.4,
          duration: 0.72,
          volume: 0.46,
          delay: 0.44,
          wet: 0.62,
        });
      });
    },
  };
}
