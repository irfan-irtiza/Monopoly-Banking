// Web NFC API integration for Monopoly Digital Banking
// Features continuous ambient NFC scanning: tapping any player's card opens Send Money to that cardholder!
// Also supports linking physical cards, unlinking, and read-only card UID fallbacks.

class NFCManager {
    constructor() {
        this.reader = null;
        this.abortController = null;
        this.isScanning = false;
        this.scanMode = 'inactive'; // 'ambient', 'link_card', 'inactive'
        
        this.ambientCallback = null;
        this.linkCardCallbacks = null;
        this.linkCardData = null;
    }

    isSupported() {
        return 'NDEFReader' in window;
    }

    getSupportStatus() {
        if (!window.isSecureContext) {
            return {
                supported: false,
                reason: 'Web NFC requires a secure HTTPS connection or localhost.'
            };
        }
        if (!('NDEFReader' in window)) {
            return {
                supported: false,
                reason: 'Web NFC is supported on Chrome for Android. On other devices, use the 6-digit player code.'
            };
        }
        return {
            supported: true,
            reason: 'Web NFC is available on this device.'
        };
    }

    // Cancel any active NFC session
    stopScan() {
        if (this.abortController) {
            try {
                this.abortController.abort();
            } catch (e) {
                // Ignore abort
            }
            this.abortController = null;
        }
        this.reader = null;
        this.isScanning = false;
        this.scanMode = 'inactive';
        this.linkCardCallbacks = null;
        this.linkCardData = null;
    }

    // Ensure the underlying NDEFReader is actively scanning
    async ensureScanning() {
        if (this.isScanning && this.reader) {
            return true;
        }

        if (!this.isSupported()) return false;

        try {
            this.abortController = new AbortController();
            this.reader = new NDEFReader();
            
            await this.reader.scan({ signal: this.abortController.signal });
            this.isScanning = true;

            this.reader.onreading = async (event) => {
                await this.handleNfcReading(event);
            };

            this.reader.onreadingerror = (error) => {
                console.warn('NFC read error:', error);
                if (this.scanMode === 'link_card' && this.linkCardCallbacks?.onError) {
                    this.linkCardCallbacks.onError(new Error('Cannot read NFC card. Hold steadily against back of phone.'));
                }
            };

            return true;
        } catch (err) {
            this.stopScan();
            if (err.name === 'AbortError') return false;
            console.warn('NDEFReader.scan error:', err);
            return false;
        }
    }

    // Central dispatcher for all NFC card encounters
    async handleNfcReading(event) {
        const serial = event.serialNumber || ('NFC_' + Math.random().toString(36).substr(2, 9).toUpperCase());
        let payload = '';

        if (event.message && event.message.records) {
            for (const record of event.message.records) {
                if (record.recordType === 'text') {
                    try {
                        const textDecoder = new TextDecoder(record.encoding || 'utf-8');
                        payload = textDecoder.decode(record.data);
                    } catch (e) {
                        console.warn('Text decode error', e);
                    }
                }
            }
        }

        let parsed = null;
        if (payload && payload.startsWith('MONO:')) {
            const parts = payload.split(':');
            parsed = {
                roomCode: parts[1],
                playerId: parts[2],
                playerCode: parts[3]
            };
        }

        // Mode 1: Currently explicitly linking a card
        if (this.scanMode === 'link_card' && this.linkCardCallbacks) {
            const callbacks = this.linkCardCallbacks;
            const data = this.linkCardData;

            // Try to write our Monopoly payload if writable
            let writeSucceeded = false;
            if (data && data.roomCode && data.playerId && data.playerCode) {
                const writePayload = `MONO:${data.roomCode}:${data.playerId}:${data.playerCode}`;
                try {
                    await this.reader.write({
                        records: [{ recordType: 'text', data: writePayload }]
                    });
                    writeSucceeded = true;
                } catch (writeErr) {
                    console.log('NFC tag is read-only, linking by unique serial:', serial);
                }
            }

            // Revert mode back to ambient
            this.scanMode = 'ambient';
            this.linkCardCallbacks = null;
            this.linkCardData = null;

            if (callbacks.onReading) {
                callbacks.onReading({
                    serialNumber: serial,
                    parsedPayload: parsed,
                    readOnly: !writeSucceeded,
                    tagText: payload
                });
            }
            return;
        }

        // Mode 2: Ambient background mode (Tap-to-Pay)
        if (this.ambientCallback) {
            this.ambientCallback({
                serialNumber: serial,
                parsedPayload: parsed,
                rawText: payload
            });
        }
    }

    // Start background ambient scan: tapping any card fires onTagFound
    async startAmbientScan({ onTagFound, onError } = {}) {
        if (!this.isSupported()) {
            if (onError) onError(new Error('Web NFC not supported'));
            return false;
        }

        if (onTagFound) {
            this.ambientCallback = onTagFound;
        }

        this.scanMode = 'ambient';

        const started = await this.ensureScanning();
        if (!started && onError) {
            onError(new Error('Could not start ambient NFC scan.'));
        }
        return started;
    }

    // Switch temporarily to card-linking mode
    async startLinkCardScan({ roomCode, playerId, playerCode, onStart, onReading, onError }) {
        if (!this.isSupported()) {
            if (onError) onError(new Error('Web NFC is not supported on this browser or platform.'));
            return false;
        }

        this.scanMode = 'link_card';
        this.linkCardData = { roomCode, playerId, playerCode };
        this.linkCardCallbacks = { onReading, onError };

        const started = await this.ensureScanning();
        if (started && onStart) {
            onStart();
        } else if (!started && onError) {
            onError(new Error('Could not activate NFC reader. Check device permissions.'));
        }
        return started;
    }

    // Cancel card linking and revert to ambient mode
    cancelLinkCardScan() {
        if (this.scanMode === 'link_card') {
            this.scanMode = 'ambient';
            this.linkCardCallbacks = null;
            this.linkCardData = null;
        }
    }
}

window.nfcManager = new NFCManager();