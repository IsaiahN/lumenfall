/** CC0 ambient playlist (HTMLAudioElement, offline ./music/*.mp3 — PICO WebView friendly).
 *  Track credits & license: CREDITS_MUSIC.md. Graceful fallback if audio is unavailable. */
const TRACKS = [
  './music/refraction.mp3',
  './music/dreams_of_utopian_clouds.mp3',
  './music/led_twilight.mp3',
];

export class Music {
  constructor() {
    this.tracks = TRACKS;
    this.volume = 0.28;
    this.muted = false;
    this.index = 0;
    this.unlocked = false;
    this.available = true;
    this.onState = null;
    this.el = document.createElement('audio');
    this.el.preload = 'auto';
    this.el.volume = this.volume;
    this.el.muted = this.muted;
    this.el.setAttribute('aria-hidden', 'true');
    this.el.style.display = 'none';
    this.el.src = this.tracks[0];
    this.el.addEventListener('ended', () => this._next());
    this.el.addEventListener('error', () => this._onError());
    document.body.appendChild(this.el);

    // Browsers (and PICO WebView) block playback until a real user gesture.
    for (const type of ['pointerdown', 'keydown', 'touchstart']) {
      window.addEventListener(type, e => {
        if (e.type === 'keydown' && e.code === 'KeyM') return; // M toggles mute on its own
        this.unlock();
      }, { capture: true, passive: true });
    }
  }

  _emit() {
    if (this.onState) this.onState(this.state());
  }

  state() {
    if (!this.available) return 'unavailable';
    return this.muted ? 'off' : 'on';
  }

  _load(i) {
    if (!this.available) return;
    this.index = i % this.tracks.length;
    this.el.src = this.tracks[this.index];
    this.el.load();
    if (this.unlocked && !this.muted) this._play();
  }

  _next() {
    // Try the next track, skipping any that failed to load.
    for (let step = 1; step <= this.tracks.length; step++) {
      const i = (this.index + step) % this.tracks.length;
      this.index = i;
      this.el.src = this.tracks[i];
      this.el.load();
      if (this.unlocked && !this.muted) {
        const p = this.el.play();
        if (p && typeof p.then === 'function') {
          p.then(() => { this.failed = 0; }).catch(() => this._onError());
          return;
        }
        return;
      }
      return; // paused/muted: leave next src ready
    }
    this._onError();
  }

  _onError() {
    if (!this.unlocked) return; // defer failures until playback is allowed, then retry
    this.failed = (this.failed || 0) + 1;
    if (this.failed > this.tracks.length) {
      this.available = false;
      this._emit();
      return;
    }
    this._next();
  }

  _play() {
    try {
      const p = this.el.play();
      if (p && typeof p.catch === 'function') {
        p.then(() => {
          this.failed = 0;
          this._emit();
        }).catch(err => {
          if (err && err.name === 'NotAllowedError') {
            // Autoplay still blocked: retry on the next gesture.
            this.unlocked = false;
          } else if (err && err.name !== 'AbortError') {
            this._onError();
          }
        });
      }
    } catch {
      this._onError();
    }
  }

  unlock() {
    if (this.unlocked || !this.available) return;
    this.unlocked = true;
    if (this.el.error) this.el.load();
    if (!this.muted) this._play();
    else this._emit();
  }

  toggleMute() {
    if (!this.available) return;
    this.muted = !this.muted;
    this.el.muted = this.muted;
    if (!this.muted && this.unlocked && this.el.paused) this._play();
    this._emit();
    return this.muted;
  }
}
