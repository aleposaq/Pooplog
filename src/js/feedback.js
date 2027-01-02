/* Small physical responses: call feedback.tap(), .done() or .warn() anywhere. Each one returns at once, never throws, and does
   nothing where the device has no way to respond.
   Vibration: navigator.vibrate on Android. iPhones have no such call, but clicking a hidden switch control ticks on iOS 17.4 to
   26.4. Apple closed that in 26.5, where only a finger on a real switch ticks, so Settings uses real ones.
   Sound: short synthesized notes, off unless switched on in Settings. */
const feedback = (() => {
  let audio,
    sw,
    idle = 0;
  const loud = () => pref.get('sound', '0') === '1';
  const buzz = pattern => {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (navigator.vibrate) return navigator.vibrate(pattern);
    if (!('switch' in HTMLInputElement.prototype)) return;
    if (!sw) {
      sw = document.createElement('label');
      sw.innerHTML = '<input type="checkbox" switch>';
      sw.style.display = 'none';
      sw.ariaHidden = 'true';
      sw.addEventListener('click', e => e.stopPropagation());
      document.head.append(sw);
    }
    sw.click();
  };
  const wake = () => {
    if (!audio) {
      audio = new AudioContext();
      // Mix with whatever is playing instead of stopping it
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    }
    clearTimeout(idle);
    idle = setTimeout(() => audio.suspend().catch(() => {}), 2e4);
    return audio.state === 'running' ? null : audio.resume();
  };
  // [start, from Hz, to Hz, length, volume]
  const play = async notes => {
    if (!loud()) return;
    const asked = performance.now();
    await wake();
    if (performance.now() - asked > 200) return; // too late to belong to the tap
    for (const [at, from, to, len, vol] of notes) {
      const o = audio.createOscillator(),
        g = audio.createGain(),
        t = audio.currentTime + at;
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + len * 0.6);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + len + 0.02);
    }
  };
  const make = (pattern, notes) => () => {
    try {
      buzz(pattern);
    } catch {}
    play(notes).catch(() => {});
  };
  // A browser only lets sound start from a touch, so get ready on the way down
  addEventListener(
    'pointerdown',
    () => {
      if (loud())
        try {
          Promise.resolve(wake()).catch(() => {});
        } catch {}
    },
    { capture: true, passive: true },
  );
  return {
    tap: make(8, [[0, 900, 620, 0.045, 0.05]]),
    // a drop going in, and the one that jumps back out
    done: make(
      [12, 70, 20],
      [
        [0, 300, 760, 0.12, 0.16],
        [0.13, 520, 1180, 0.1, 0.09],
      ],
    ),
    warn: make(
      [30, 60, 30],
      [
        [0, 240, 190, 0.14, 0.12],
        [0.15, 200, 150, 0.18, 0.12],
      ],
    ),
  };
})();
