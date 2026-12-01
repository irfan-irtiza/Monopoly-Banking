// Web Audio Synthesizer for Monopoly Banking
// Provides responsive audio feedback without relying on external mp3 files

class SoundManager {
    constructor() {
        this.ctx = null;
        this.enabled = true;
        this.initOnFirstInteraction();
    }

    initOnFirstInteraction() {
        const unlock = () => {
            if (!this.ctx) {
                const AudioContext = window.AudioContext || window.webkitAudioContext;
                if (AudioContext) {
                    this.ctx = new AudioContext();
                }
            }
            if (this.ctx && this.ctx.state === 'suspended') {
                this.ctx.resume();
            }
            document.removeEventListener('click', unlock);
            document.removeEventListener('touchstart', unlock);
            document.removeEventListener('keydown', unlock);
        };
        document.addEventListener('click', unlock, { once: true });
        document.addEventListener('touchstart', unlock, { once: true });
        document.addEventListener('keydown', unlock, { once: true });
    }

    ensureContext() {
        if (!this.ctx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                this.ctx = new AudioContext();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        return this.ctx;
    }

    toggle() {
        this.enabled = !this.enabled;
        return this.enabled;
    }

    haptic(pattern = [30]) {
        if (navigator.vibrate) {
            try {
                navigator.vibrate(pattern);
            } catch (e) {
                // Ignore vibration errors
            }
        }
    }

    // Quick subtle button click
    playClick() {
        if (!this.enabled) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            const now = ctx.currentTime;

            osc.type = 'sine';
            osc.frequency.setValueAtTime(800, now);
            osc.frequency.exponentialRampToValueAtTime(400, now + 0.04);

            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(now);
            osc.stop(now + 0.04);
            this.haptic([15]);
        } catch (e) {
            console.warn('Audio error', e);
        }
    }

    // Pass GO fanfare: satisfying bright ascending arpeggio with coin chime
    playGoFanfare() {
        if (!this.enabled) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        try {
            const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51]; // C5, E5, G5, C6, E6
            const now = ctx.currentTime;

            notes.forEach((freq, idx) => {
                const startTime = now + idx * 0.07;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, startTime);

                gain.gain.setValueAtTime(0.2, startTime);
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);

                osc.connect(gain);
                gain.connect(ctx.destination);

                osc.start(startTime);
                osc.stop(startTime + 0.35);
            });

            // Add cash register bell ding at the end
            setTimeout(() => {
                this.playCashDing();
            }, 250);

            this.haptic([40, 50, 60, 100]);
        } catch (e) {
            console.warn('Audio error', e);
        }
    }

    // Classic cash register chime
    playCashDing() {
        if (!this.enabled) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        try {
            const now = ctx.currentTime;
            
            // Bright chime
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();

            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(1760, now); // A6
            osc2.type = 'triangle';
            osc2.frequency.setValueAtTime(2637, now); // E7

            gain.gain.setValueAtTime(0.22, now);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);

            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + 0.7);
            osc2.stop(now + 0.7);
            this.haptic([30, 40, 50]);
        } catch (e) {
            console.warn('Audio error', e);
        }
    }

    // Transfer sent whoosh & clink
    playTransferSent() {
        if (!this.enabled) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        try {
            const now = ctx.currentTime;
            
            // Sweep down
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(900, now);
            osc.frequency.exponentialRampToValueAtTime(300, now + 0.18);

            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(now);
            osc.stop(now + 0.2);

            setTimeout(() => {
                this.playCashDing();
            }, 120);

            this.haptic([25, 40]);
        } catch (e) {
            console.warn('Audio error', e);
        }
    }

    // Transfer received celebratory double beep
    playTransferReceived() {
        if (!this.enabled) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        try {
            const now = ctx.currentTime;
            const chords = [880, 1174.66]; // A5, D6

            chords.forEach((freq, idx) => {
                const startTime = now + idx * 0.1;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, startTime);

                gain.gain.setValueAtTime(0.2, startTime);
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.3);

                osc.connect(gain);
                gain.connect(ctx.destination);

                osc.start(startTime);
                osc.stop(startTime + 0.3);
            });
            this.haptic([50, 50, 80]);
        } catch (e) {
            console.warn('Audio error', e);
        }
    }

    // NFC tag recognized chime
    playNfcSuccess() {
        if (!this.enabled) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        try {
            const now = ctx.currentTime;
            const notes = [659.25, 880, 1318.51]; // E5, A5, E6
            notes.forEach((freq, idx) => {
                const startTime = now + idx * 0.08;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();

                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, startTime);

                gain.gain.setValueAtTime(0.18, startTime);
                gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.25);

                osc.connect(gain);
                gain.connect(ctx.destination);

                osc.start(startTime);
                osc.stop(startTime + 0.25);
            });
            this.haptic([40, 30, 60]);
        } catch (e) {
            console.warn('Audio error', e);
        }
    }

    // Error or insufficient funds buzz
    playError() {
        if (!this.enabled) return;
        const ctx = this.ensureContext();
        if (!ctx) return;

        try {
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(140, now);
            osc.frequency.setValueAtTime(110, now + 0.1);

            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(now);
            osc.stop(now + 0.25);
            this.haptic([100, 50, 100]);
        } catch (e) {
            console.warn('Audio error', e);
        }
    }
}

window.soundManager = new SoundManager();
