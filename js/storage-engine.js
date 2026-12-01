// Dual-Mode Sync Engine: Firebase Realtime Database + Local Broadcast Sync
// Provides real-time synchronization across phones via Firebase
// Fallbacks to BroadcastChannel / LocalStorage for instant zero-config multi-tab testing

class StorageEngine {
    constructor() {
        this.mode = 'offline'; // 'firebase' or 'broadcast'
        this.firebaseApp = null;
        this.firebaseDb = null;
        this.firebaseModules = null;
        this.roomCode = null;
        this.broadcastChannel = null;
        this.roomListener = null;
        this.onRoomUpdateCallback = null;
        this.onStatusChangeCallback = null;
    }

    async init(roomCode, onRoomUpdate, onStatusChange) {
        this.roomCode = roomCode;
        this.onRoomUpdateCallback = onRoomUpdate;
        this.onStatusChangeCallback = onStatusChange;

        // Try initializing Firebase if config exists
        const config = window.FirebaseConfigManager.getStoredConfig();
        if (config && window.FirebaseConfigManager.isValid(config)) {
            try {
                const firebaseLoaded = await Promise.race([
                    this.initFirebase(config),
                    new Promise(res => setTimeout(() => res(false), 3000))
                ]);
                if (firebaseLoaded) {
                    this.mode = 'firebase';
                    this.notifyStatus('connected_firebase', 'Firebase Realtime Database Connected');
                    this.listenFirebase();
                    return;
                }
            } catch (e) {
                console.warn('Firebase init failed or timed out:', e);
            }
        }

        // Fallback to BroadcastChannel & LocalStorage
        this.initBroadcast();
    }

    notifyStatus(status, message) {
        if (this.onStatusChangeCallback) {
            this.onStatusChangeCallback({ status, message, mode: this.mode });
        }
    }

    async initFirebase(config) {
        try {
            this.notifyStatus('connecting', 'Connecting to Firebase Realtime Database...');
            
            // Dynamic import of official Firebase SDK modules
            const [appModule, dbModule] = await Promise.all([
                import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
                import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js')
            ]);

            this.firebaseModules = {
                initializeApp: appModule.initializeApp,
                getDatabase: dbModule.getDatabase,
                ref: dbModule.ref,
                set: dbModule.set,
                get: dbModule.get,
                update: dbModule.update,
                onValue: dbModule.onValue,
                push: dbModule.push,
                remove: dbModule.remove
            };

            this.firebaseApp = this.firebaseModules.initializeApp(config);
            this.firebaseDb = this.firebaseModules.getDatabase(this.firebaseApp);
            return true;
        } catch (err) {
            console.error('Firebase initialization error:', err);
            this.notifyStatus('error', 'Firebase connection error. Falling back to local sync.');
            return false;
        }
    }

    listenFirebase() {
        if (!this.firebaseDb || !this.firebaseModules || !this.roomCode) return;
        const { ref, onValue } = this.firebaseModules;
        const roomRef = ref(this.firebaseDb, `monopoly_rooms/${this.roomCode}`);

        try {
            this.roomListener = onValue(roomRef, (snapshot) => {
                const data = snapshot.val();
                if (data && this.onRoomUpdateCallback) {
                    this.onRoomUpdateCallback(data);
                }
            }, (error) => {
                console.error('Firebase listener error:', error);
                this.notifyStatus('error', 'Sync interrupted: ' + error.message);
            });
        } catch (e) {
            console.warn('listenFirebase error:', e);
        }
    }

    initBroadcast() {
        this.mode = 'broadcast';
        this.notifyStatus('local_sync', 'Local / Multi-Tab Sync Active');

        if (this.broadcastChannel) {
            try { this.broadcastChannel.close(); } catch(e){}
        }

        try {
            this.broadcastChannel = new BroadcastChannel(`monopoly_room_${this.roomCode}`);
            this.broadcastChannel.onmessage = (event) => {
                if (event.data) {
                    if (event.data.type === 'ROOM_UPDATE' && this.onRoomUpdateCallback) {
                        this.onRoomUpdateCallback(event.data.room);
                    } else if (event.data.type === 'ROOM_CLOSED' && this.onRoomUpdateCallback) {
                        this.onRoomUpdateCallback({ meta: { status: 'closed' } });
                    }
                }
            };
        } catch (e) {
            console.warn('BroadcastChannel unsupported, using storage event fallback', e);
        }

        // Storage event fallback across windows
        window.addEventListener('storage', (e) => {
            if (e.key === `monopoly_room_${this.roomCode}`) {
                if (!e.newValue && this.onRoomUpdateCallback) {
                    this.onRoomUpdateCallback({ meta: { status: 'closed' } });
                    return;
                }
                try {
                    const data = JSON.parse(e.newValue);
                    if (this.onRoomUpdateCallback) {
                        this.onRoomUpdateCallback(data);
                    }
                } catch (err) {}
            }
        });

        // Trigger initial load from localStorage
        const stored = localStorage.getItem(`monopoly_room_${this.roomCode}`);
        if (stored) {
            try {
                const parsed = JSON.parse(stored);
                if (this.onRoomUpdateCallback) {
                    setTimeout(() => this.onRoomUpdateCallback(parsed), 50);
                }
            } catch (e) {}
        }
    }

    async getRoom(roomCode = this.roomCode) {
        let room = null;

        // Try Firebase with a quick 2.5s timeout
        if (this.mode === 'firebase' && this.firebaseDb && this.firebaseModules) {
            try {
                const { ref, get } = this.firebaseModules;
                const getPromise = get(ref(this.firebaseDb, `monopoly_rooms/${roomCode}`));
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2500));
                const snapshot = await Promise.race([getPromise, timeoutPromise]);
                if (snapshot && snapshot.exists()) {
                    room = snapshot.val();
                }
            } catch (err) {
                console.warn('Firebase getRoom fallback to local:', err);
            }
        }

        // Fallback to localStorage
        if (!room) {
            const stored = localStorage.getItem(`monopoly_room_${roomCode}`);
            room = stored ? JSON.parse(stored) : null;
        }

        return room;
    }

    async saveRoom(roomData) {
        if (!roomData || !this.roomCode) return false;

        // Truncate transaction log to latest 40 items to ensure ultra-low payload and handle heavy load
        if (roomData.transactions && Array.isArray(roomData.transactions)) {
            if (roomData.transactions.length > 40) {
                roomData.transactions = roomData.transactions.slice(0, 40);
            }
        }

        // Always save locally first for instant offline responsiveness
        try {
            localStorage.setItem(`monopoly_room_${this.roomCode}`, JSON.stringify(roomData));
            if (this.broadcastChannel) {
                this.broadcastChannel.postMessage({
                    type: 'ROOM_UPDATE',
                    room: roomData
                });
            }
        } catch (e) {
            console.error('LocalStorage saveRoom error:', e);
        }

        // Save to Firebase asynchronously
        if (this.mode === 'firebase' && this.firebaseDb && this.firebaseModules) {
            try {
                const { ref, set } = this.firebaseModules;
                const setPromise = set(ref(this.firebaseDb, `monopoly_rooms/${this.roomCode}`), roomData);
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Firebase timeout')), 3000));
                await Promise.race([setPromise, timeoutPromise]);
                return true;
            } catch (err) {
                console.warn('Firebase saveRoom non-fatal error:', err);
                return true;
            }
        }

        return true;
    }

    async updatePlayer(playerId, updates) {
        if (this.mode === 'firebase' && this.firebaseDb && this.firebaseModules) {
            try {
                const { ref, update } = this.firebaseModules;
                await update(ref(this.firebaseDb, `monopoly_rooms/${this.roomCode}/players/${playerId}`), updates);
            } catch (e) {}
        }
        const room = await this.getRoom();
        if (room && room.players && room.players[playerId]) {
            Object.assign(room.players[playerId], updates);
            await this.saveRoom(room);
        }
    }

    async removePlayer(playerId) {
        if (!this.roomCode || !playerId) return;

        // Remove from Firebase Realtime Database
        if (this.mode === 'firebase' && this.firebaseDb && this.firebaseModules) {
            try {
                const { ref, remove } = this.firebaseModules;
                await remove(ref(this.firebaseDb, `monopoly_rooms/${this.roomCode}/players/${playerId}`));
            } catch (err) {
                console.warn('Firebase removePlayer error:', err);
            }
        }

        // Remove from LocalStorage and broadcast
        const room = await this.getRoom();
        if (room && room.players && room.players[playerId]) {
            delete room.players[playerId];
            await this.saveRoom(room);
        }
    }

    async addTransaction(transaction) {
        if (this.mode === 'firebase' && this.firebaseDb && this.firebaseModules) {
            try {
                const { ref, push } = this.firebaseModules;
                const txRef = ref(this.firebaseDb, `monopoly_rooms/${this.roomCode}/transactions`);
                await push(txRef, transaction);
            } catch (e) {}
        }
        const room = await this.getRoom();
        if (room) {
            if (!room.transactions) room.transactions = [];
            if (!Array.isArray(room.transactions)) {
                room.transactions = Object.values(room.transactions);
            }
            room.transactions.unshift(transaction);
            if (room.transactions.length > 150) {
                room.transactions = room.transactions.slice(0, 150);
            }
            await this.saveRoom(room);
        }
    }

    // Delete ALL room data permanently from Firebase & Local Storage
    async deleteRoom(roomCode = this.roomCode) {
        if (!roomCode) return false;

        // 1. Remove from Firebase Realtime Database
        if (this.mode === 'firebase' && this.firebaseDb && this.firebaseModules) {
            try {
                const { ref, remove } = this.firebaseModules;
                await remove(ref(this.firebaseDb, `monopoly_rooms/${roomCode}`));
            } catch (err) {
                console.warn('Firebase deleteRoom error:', err);
            }
        }

        // 2. Clear LocalStorage and broadcast termination
        try {
            localStorage.removeItem(`monopoly_room_${roomCode}`);
            if (this.broadcastChannel) {
                this.broadcastChannel.postMessage({
                    type: 'ROOM_CLOSED',
                    roomCode: roomCode
                });
            }
        } catch (e) {}

        this.disconnect();
        return true;
    }

    disconnect() {
        if (this.broadcastChannel) {
            try { this.broadcastChannel.close(); } catch(e){}
            this.broadcastChannel = null;
        }
        if (typeof this.roomListener === 'function') {
            try { this.roomListener(); } catch (e) {}
        }
        this.roomListener = null;
    }
}

window.storageEngine = new StorageEngine();
