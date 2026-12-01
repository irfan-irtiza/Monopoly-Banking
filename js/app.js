// Monopoly Digital Banking - Streamlined Core Logic

(function () {
    'use strict';

    // Application state
    const state = {
        room: null,
        roomCode: null,
        currentPlayer: null,
        playerId: null,
        isHost: false,
        activeTab: 'all', // 'all' or 'mine'
        transferTarget: null,
        selectedToken: null,
        soundMuted: false,
        currentScreen: 'welcome',
        openModals: []
    };

    let isHandlingPopState = false;

    const TOKENS = [
        { id: 'top-hat', name: 'Top Hat', emoji: '🎩', color: '#DB7F8E' },
        { id: 'car', name: 'Race Car', emoji: '🏎️', color: '#F34213' },
        { id: 'battleship', name: 'Battleship', emoji: '🚢', color: '#cad0bf' },
        { id: 'scottie', name: 'Scottie Dog', emoji: '🐕', color: '#E9EDDE' },
        { id: 'thimble', name: 'Thimble', emoji: '🧵', color: '#DB7F8E' },
        { id: 'boot', name: 'Boot', emoji: '🥾', color: '#F34213' },
        { id: 'cat', name: 'Cat', emoji: '🐈', color: '#DB7F8E' },
        { id: 'wheelbarrow', name: 'Wheelbarrow', emoji: '🛒', color: '#E9EDDE' }
    ];

    // DOM Elements Cache
    const el = {
        screens: {
            welcome: document.getElementById('screen-welcome'),
            hostCreate: document.getElementById('screen-host-create'),
            joinRoom: document.getElementById('screen-join-room'),
            lobby: document.getElementById('screen-lobby'),
            dashboard: document.getElementById('screen-dashboard')
        },
        modals: {
            transfer: document.getElementById('modal-transfer'),
            bankOps: document.getElementById('modal-bank-ops'),
            bankerElection: document.getElementById('modal-banker-election'),
            closureApproval: document.getElementById('modal-closure-approval'),
            bankerLinkNfc: document.getElementById('modal-banker-link-nfc')
        }
    };

    // Helper: generate 4-digit room code
    function generateRoomCode() {
        return Math.floor(1000 + Math.random() * 9000).toString();
    }

    // Helper: generate unique 6-digit player code
    function generatePlayerCode() {
        return Math.floor(100000 + Math.random() * 900000).toString();
    }

    // Helper: format money
    function formatMoney(amount) {
        const num = Number(amount) || 0;
        return '$' + num.toLocaleString('en-US');
    }

    function formatPlayerCode(code) {
        if (!code) return '000 000';
        const str = code.toString();
        if (str.length === 6) {
            return `${str.slice(0, 3)} ${str.slice(3)}`;
        }
        return str;
    }

    // Format relative time
    function formatTime(timestamp) {
        if (!timestamp) return '';
        const diff = Math.floor((Date.now() - timestamp) / 1000);
        if (diff < 10) return 'Just now';
        if (diff < 60) return `${diff}s ago`;
        const mins = Math.floor(diff / 60);
        if (mins < 60) return `${mins}m ago`;
        const hours = Math.floor(diff / 60);
        return `${hours}h ago`;
    }

    // Show a specific screen with History API tracking
    function showScreen(screenId, pushHistory = true) {
        state.currentScreen = screenId;
        Object.keys(el.screens).forEach(key => {
            const screen = el.screens[key];
            if (screen) {
                if (key === screenId) {
                    screen.classList.remove('hidden');
                    screen.classList.add('active');
                } else {
                    screen.classList.add('hidden');
                    screen.classList.remove('active');
                }
            }
        });
        window.scrollTo(0, 0);

        if (pushHistory && !isHandlingPopState) {
            if (screenId === 'welcome') {
                history.pushState({ screen: 'welcome', type: 'screen' }, '');
            } else if (screenId === 'hostCreate' || screenId === 'joinRoom') {
                history.pushState({ screen: screenId, type: 'screen' }, '');
            } else if (screenId === 'lobby') {
                history.pushState({ screen: 'lobby', roomCode: state.roomCode, type: 'lobby' }, '');
            } else if (screenId === 'dashboard') {
                history.pushState({ screen: 'dashboard', roomCode: state.roomCode, type: 'game' }, '');
            }
        }
    }

    // Modal helpers with stack & history management
    function openModal(modalEl, pushHistory = true) {
        if (!modalEl) return;
        modalEl.classList.remove('hidden');
        modalEl.classList.add('flex');
        document.body.classList.add('modal-open');

        if (!state.openModals) state.openModals = [];
        if (!state.openModals.includes(modalEl.id)) {
            state.openModals.push(modalEl.id);
        }

        if (pushHistory && !isHandlingPopState) {
            history.pushState({ modalId: modalEl.id, type: 'modal' }, '');
        }
    }

    function closeModal(modalEl, syncHistory = true) {
        if (!modalEl) return;
        modalEl.classList.add('hidden');
        modalEl.classList.remove('flex');

        if (state.openModals) {
            state.openModals = state.openModals.filter(id => id !== modalEl.id);
        }

        if (modalEl.id === 'modal-banker-link-nfc' || modalEl.id === 'modal-transfer') {
            window.nfcManager?.cancelLinkCardScan();
        }

        if (!state.openModals || state.openModals.length === 0) {
            document.body.classList.remove('modal-open');
        }

        // If closed via UI action (✕ or Submit) and NOT from a popstate event,
        // step back in history to keep history stack clean
        if (syncHistory && !isHandlingPopState && history.state && history.state.type === 'modal' && history.state.modalId === modalEl.id) {
            history.back();
        }
    }

    // Toast notification
    function showToast(message, type = 'info') {
        const toastContainer = document.getElementById('toast-container');
        if (!toastContainer) return;

        const toast = document.createElement('div');
        toast.className = `toast toast-${type} animate-slide-up`;
        
        let icon = '🔔';
        if (type === 'success') icon = '✅';
        if (type === 'error') icon = '⚠️';
        if (type === 'go') icon = '🎩';
        if (type === 'nfc') icon = '📡';

        toast.innerHTML = `
            <span class="text-xl">${icon}</span>
            <div class="flex-1 text-sm font-medium">${message}</div>
        `;

        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('toast-exit');
            setTimeout(() => toast.remove(), 300);
        }, 3200);
    }

    // Initialize application
    function init() {
        setupEventListeners();
        setupHistoryNavigation();
        checkUrlParams();
        populateTokenPickers();
    }

    // Professional Mobile & Browser Back Button Management (HTML5 History API)
    function setupHistoryNavigation() {
        // Set initial baseline state
        try {
            history.replaceState({ screen: 'welcome', type: 'screen' }, '');
        } catch (e) {}

        window.addEventListener('popstate', (event) => {
            isHandlingPopState = true;

            try {
                // Priority 1: If any modal is open, close the top-most modal first
                if (state.openModals && state.openModals.length > 0) {
                    const topModalId = state.openModals[state.openModals.length - 1];
                    const topModal = document.getElementById(topModalId);

                    // Prevent closing Banker Election while voting is actively underway
                    if (topModalId === 'modal-banker-election') {
                        const election = state.room?.meta?.bankerElection;
                        if (election && election.status === 'voting') {
                            history.pushState({ modalId: 'modal-banker-election', type: 'modal' }, '');
                            showToast('🏛️ Banker election is in progress. Please vote or wait for host.', 'info');
                            return;
                        }
                    }

                    if (topModal) {
                        closeModal(topModal, false);
                        return;
                    }
                }

                // Fallback check for visible modal overlays
                const visibleModals = Array.from(document.querySelectorAll('.modal-overlay:not(.hidden)'));
                if (visibleModals.length > 0) {
                    const lastModal = visibleModals[visibleModals.length - 1];
                    if (lastModal.id === 'modal-banker-election' && state.room?.meta?.bankerElection?.status === 'voting') {
                        history.pushState({ modalId: 'modal-banker-election', type: 'modal' }, '');
                        showToast('🏛️ Banker election is in progress. Please vote or wait for host.', 'info');
                        return;
                    }
                    closeModal(lastModal, false);
                    return;
                }

                // Priority 2: If on Host Setup or Join screen, navigate back to Welcome
                if (state.currentScreen === 'hostCreate' || state.currentScreen === 'joinRoom') {
                    showScreen('welcome', false);
                    return;
                }

                // Priority 3: If on Game Dashboard or Lobby, protect the live session from accidental exit
                if ((state.currentScreen === 'dashboard' || state.currentScreen === 'lobby') && state.room && state.playerId) {
                    history.pushState({ screen: state.currentScreen, roomCode: state.roomCode, type: 'game' }, '');
                    handleLeaveRoom();
                    return;
                }

                // Priority 4: Navigate to explicit state if available
                if (event.state && event.state.screen) {
                    showScreen(event.state.screen, false);
                }
            } finally {
                setTimeout(() => {
                    isHandlingPopState = false;
                }, 60);
            }
        });
    }

    // Check URL parameters for direct room join
    function checkUrlParams() {
        const urlParams = new URLSearchParams(window.location.search);
        const roomFromUrl = urlParams.get('room');
        if (roomFromUrl && roomFromUrl.length === 4) {
            const joinCodeInput = document.getElementById('join-room-code');
            if (joinCodeInput) {
                joinCodeInput.value = roomFromUrl;
                showScreen('joinRoom');
                showToast(`Loaded Room #${roomFromUrl}`, 'info');
            }
        }
    }

    // Populate token selector avatars
    function populateTokenPickers() {
        const pickers = [
            document.getElementById('host-token-list'),
            document.getElementById('join-token-list')
        ];

        pickers.forEach(picker => {
            if (!picker) return;
            picker.innerHTML = '';
            TOKENS.forEach(token => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'token-option-btn';
                btn.dataset.tokenId = token.id;
                btn.innerHTML = `
                    <span class="token-emoji">${token.emoji}</span>
                    <span class="token-label">${token.name}</span>
                `;
                btn.addEventListener('click', () => {
                    picker.querySelectorAll('.token-option-btn').forEach(b => b.classList.remove('selected'));
                    btn.classList.add('selected');
                    state.selectedToken = token;
                    window.soundManager.playClick();
                });
                picker.appendChild(btn);
            });
            // Select first token by default
            const first = picker.querySelector('.token-option-btn');
            if (first) {
                first.classList.add('selected');
                state.selectedToken = TOKENS[0];
            }
        });
    }

    // Setup Event Listeners
    function setupEventListeners() {
        // Navigation buttons
        document.getElementById('btn-nav-create')?.addEventListener('click', () => {
            window.soundManager.playClick();
            const generated = generateRoomCode();
            const hostRoomCodeDisplay = document.getElementById('host-generated-code');
            if (hostRoomCodeDisplay) hostRoomCodeDisplay.textContent = generated;
            showScreen('hostCreate');
        });

        document.getElementById('btn-nav-join')?.addEventListener('click', () => {
            window.soundManager.playClick();
            showScreen('joinRoom');
        });

        document.querySelectorAll('.btn-back-to-welcome').forEach(btn => {
            btn.addEventListener('click', () => {
                window.soundManager.playClick();
                if (history.state && (history.state.screen === 'hostCreate' || history.state.screen === 'joinRoom')) {
                    history.back();
                } else {
                    showScreen('welcome');
                }
            });
        });

        // Host Form Submission
        document.getElementById('form-host-create')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const nameInput = document.getElementById('host-player-name');
            const name = nameInput ? nameInput.value.trim() : '';
            if (!name) {
                showToast('Please enter your banker/player name', 'error');
                return;
            }

            const roomCode = document.getElementById('host-generated-code')?.textContent || generateRoomCode();
            const startingCash = parseInt(document.getElementById('host-starting-cash')?.value || '1500', 10);
            const goAmount = parseInt(document.getElementById('host-go-amount')?.value || '200', 10);
            const enableFreeParking = document.getElementById('host-enable-free-parking')?.checked !== false;

            const selectedToken = state.selectedToken || TOKENS[0];
            const playerId = 'player_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
            const playerCode = generatePlayerCode();

            const initialRoom = {
                meta: {
                    code: roomCode,
                    createdAt: Date.now(),
                    hostId: playerId,
                    startingCash: startingCash,
                    goAmount: goAmount,
                    enableFreeParking: enableFreeParking,
                    freeParkingPot: 0,
                    status: 'lobby',
                    bankerElection: {
                        status: 'pending',
                        votes: {
                            [playerId]: playerId
                        },
                        electedBankerId: null,
                        autoApproveP2P: false
                    }
                },
                pendingTransactions: {},
                players: {
                    [playerId]: {
                        id: playerId,
                        name: name,
                        token: selectedToken.id,
                        tokenEmoji: selectedToken.emoji,
                        tokenColor: selectedToken.color,
                        playerCode: playerCode,
                        nfcId: null,
                        balance: startingCash,
                        isHost: true,
                        joinedAt: Date.now(),
                        bankrupt: false
                    }
                },
                transactions: [
                    {
                        id: 'tx_' + Date.now(),
                        timestamp: Date.now(),
                        type: 'system',
                        fromId: 'system',
                        fromName: 'Bank',
                        toId: playerId,
                        toName: name,
                        amount: startingCash,
                        note: 'Room opened. Starting funds issued.'
                    }
                ]
            };

            state.isHost = true;
            state.playerId = playerId;
            state.roomCode = roomCode;

            // Enter game waiting lobby immediately
            enterGame(initialRoom, playerId);
            window.soundManager.playCashDing();
            showToast(`Room #${roomCode} created! Waiting in lobby.`, 'success');

            // Initialize storage and sync room data
            window.storageEngine.init(roomCode, handleRoomUpdate, () => {}).then(() => {
                window.storageEngine.saveRoom(initialRoom);
            }).catch(err => {
                console.warn('Storage init background error:', err);
            });
        });

        // Join Form Submission with DUPLICATE NAME PREVENTION
        document.getElementById('form-join-room')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const codeInput = document.getElementById('join-room-code');
            const nameInput = document.getElementById('join-player-name');

            const roomCode = codeInput ? codeInput.value.trim() : '';
            const name = nameInput ? nameInput.value.trim() : '';

            if (!roomCode || roomCode.length !== 4) {
                showToast('Please enter a valid 4-digit room code', 'error');
                window.soundManager.playError();
                return;
            }

            if (!name) {
                showToast('Please enter your name', 'error');
                return;
            }

            // Connect and inspect room
            await window.storageEngine.init(roomCode, handleRoomUpdate, () => {});
            const existingRoom = await window.storageEngine.getRoom(roomCode);

            if (!existingRoom || !existingRoom.meta) {
                showToast(`Room #${roomCode} was not found. Please check the 4-digit code.`, 'error');
                window.soundManager.playError();
                return;
            }

            // PREVENT SAME NAME IN ROOM (Case-insensitive check)
            const trimmedName = name.trim();
            const existingPlayers = Object.values(existingRoom.players || {});
            const isNameTaken = existingPlayers.some(
                p => p.name.trim().toLowerCase() === trimmedName.toLowerCase()
            );

            if (isNameTaken) {
                showToast(`The name "${trimmedName}" is already taken in this room. Please choose another name!`, 'error');
                window.soundManager.playError();
                return;
            }

            const selectedToken = state.selectedToken || TOKENS[1];
            const playerId = 'player_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
            const playerCode = generatePlayerCode();
            const startingCash = existingRoom.meta.startingCash || 1500;

            if (!existingRoom.players) existingRoom.players = {};

            const newPlayer = {
                id: playerId,
                name: trimmedName,
                token: selectedToken.id,
                tokenEmoji: selectedToken.emoji,
                tokenColor: selectedToken.color,
                playerCode: playerCode,
                nfcId: null,
                balance: startingCash,
                isHost: false,
                joinedAt: Date.now(),
                bankrupt: false
            };

            existingRoom.players[playerId] = newPlayer;

            // Ensure election and pending queue structure
            if (!existingRoom.meta.bankerElection) {
                existingRoom.meta.bankerElection = {
                    status: 'voting',
                    votes: {},
                    electedBankerId: null,
                    autoApproveP2P: false
                };
            }
            if (!existingRoom.pendingTransactions) {
                existingRoom.pendingTransactions = {};
            }

            // Log join transaction
            const joinTx = {
                id: 'tx_' + Date.now(),
                timestamp: Date.now(),
                type: 'join',
                fromId: 'bank',
                fromName: 'Bank',
                toId: playerId,
                toName: trimmedName,
                amount: startingCash,
                note: `${trimmedName} joined with ${selectedToken.emoji} ${selectedToken.name}`
            };

            if (!existingRoom.transactions) existingRoom.transactions = [];
            if (!Array.isArray(existingRoom.transactions)) {
                existingRoom.transactions = Object.values(existingRoom.transactions);
            }
            existingRoom.transactions.unshift(joinTx);

            state.isHost = false;
            state.playerId = playerId;
            state.roomCode = roomCode;

            enterGame(existingRoom, playerId);
            window.soundManager.playCashDing();
            if (existingRoom.meta?.status === 'lobby') {
                showToast(`Joined Room #${roomCode} Lobby! Waiting for host to start.`, 'success');
            } else {
                showToast(`Joined Room #${roomCode}!`, 'success');
            }

            window.storageEngine.saveRoom(existingRoom).catch(e => console.warn(e));
        });

        // Pass GO Button (+$200)
        document.getElementById('btn-pass-go')?.addEventListener('click', handlePassGo);

        // Send Money button
        document.getElementById('btn-open-transfer')?.addEventListener('click', () => {
            window.soundManager.playClick();
            openTransferModal();
        });

        // Bank Ops button
        document.getElementById('btn-open-bank-ops')?.addEventListener('click', () => {
            window.soundManager.playClick();
            openBankOpsModal();
        });

        // Sound Toggle in header
        document.getElementById('btn-toggle-sound')?.addEventListener('click', () => {
            state.soundMuted = !window.soundManager.toggle();
            const icon = document.getElementById('sound-icon');
            if (icon) icon.textContent = state.soundMuted ? '🔇' : '🔊';
            showToast(state.soundMuted ? 'Sound Muted' : 'Sound Enabled', 'info');
        });

        // Header Exit / Leave Room button
        document.getElementById('btn-header-leave')?.addEventListener('click', handleLeaveRoom);

        // Header Host Close Room button
        document.getElementById('btn-header-close-room')?.addEventListener('click', handleHostCloseRoom);

        // Lobby action buttons
        document.getElementById('btn-lobby-start-game')?.addEventListener('click', handleHostStartGame);
        document.getElementById('btn-lobby-close-room')?.addEventListener('click', handleHostCloseRoom);
        document.getElementById('btn-lobby-leave')?.addEventListener('click', handleLeaveRoom);
        document.getElementById('btn-lobby-copy')?.addEventListener('click', () => {
            if (!state.roomCode) return;
            const shareUrl = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`;
            navigator.clipboard.writeText(shareUrl).then(() => {
                showToast(`Copied invite link for Room #${state.roomCode}!`, 'success');
                window.soundManager.playClick();
            }).catch(() => {
                showToast(`Room Code: ${state.roomCode}`, 'info');
            });
        });

        // Banker Room Closure Approval buttons
        document.getElementById('btn-approve-closure')?.addEventListener('click', handleBankerApproveClosure);
        document.getElementById('btn-reject-closure')?.addEventListener('click', handleBankerRejectClosure);

        // Cancel Banker Link NFC modal
        document.getElementById('btn-cancel-banker-link')?.addEventListener('click', () => {
            window.nfcManager.cancelLinkCardScan();
            if (el.modals.bankerLinkNfc) closeModal(el.modals.bankerLinkNfc);
            showToast('NFC scanning cancelled.', 'info');
        });

        // Quick Invite Copy
        document.getElementById('btn-quick-share')?.addEventListener('click', () => {
            if (!state.roomCode) return;
            const shareUrl = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}`;
            navigator.clipboard.writeText(shareUrl).then(() => {
                showToast(`Copied invite link for Room #${state.roomCode}!`, 'success');
                window.soundManager.playClick();
            }).catch(() => {
                showToast(`Room Code: ${state.roomCode}`, 'info');
            });
        });

        // Card NFC tap-to-link
        document.getElementById('card-nfc-status')?.addEventListener('click', handleCardNfcTap);

        // Ambient NFC Pill Click (Manual activate or check)
        document.getElementById('ambient-nfc-indicator')?.addEventListener('click', async () => {
            const support = window.nfcManager.getSupportStatus();
            if (!support.supported) {
                showToast(support.reason, 'info');
                return;
            }
            showToast('Activating NFC Tap-to-Pay...', 'info');
            await startAmbientNfc();
            showToast('NFC active! Tap any player\'s card to pay them.', 'success');
        });

        // Auto-warm ambient NFC on screen touch if in room
        document.getElementById('screen-dashboard')?.addEventListener('pointerdown', () => {
            if (window.nfcManager.isSupported() && !window.nfcManager.isScanning && state.room) {
                startAmbientNfc();
            }
        }, { passive: true });

        // Transfer NFC Tap Button
        document.getElementById('btn-transfer-nfc-tap')?.addEventListener('click', handleTransferNfcTap);

        // Close Modal buttons
        document.querySelectorAll('.btn-close-modal').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const modal = e.target.closest('.modal-overlay');
                closeModal(modal);
                window.nfcManager.cancelLinkCardScan();
            });
        });

        // Transfer Amount Presets
        document.querySelectorAll('.preset-amt-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                window.soundManager.playClick();
                const amt = btn.dataset.amount;
                const input = document.getElementById('transfer-amount-input');
                if (input) input.value = amt;
            });
        });

        // Keypad buttons inside transfer modal
        document.querySelectorAll('.keypad-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                window.soundManager.playClick();
                const key = btn.dataset.key;
                const input = document.getElementById('transfer-amount-input');
                if (!input) return;

                if (key === 'clear') {
                    input.value = '';
                } else if (key === 'backspace') {
                    input.value = input.value.slice(0, -1);
                } else {
                    if (input.value.length < 6) {
                        input.value = (input.value || '') + key;
                    }
                }
            });
        });

        // Transfer Form Execution
        document.getElementById('form-execute-transfer')?.addEventListener('submit', handleExecuteTransfer);

        // Transaction feed tabs
        document.getElementById('tab-feed-all')?.addEventListener('click', () => {
            state.activeTab = 'all';
            document.getElementById('tab-feed-all')?.classList.add('active');
            document.getElementById('tab-feed-mine')?.classList.remove('active');
            renderTransactionFeed();
        });

        document.getElementById('tab-feed-mine')?.addEventListener('click', () => {
            state.activeTab = 'mine';
            document.getElementById('tab-feed-mine')?.classList.add('active');
            document.getElementById('tab-feed-all')?.classList.remove('active');
            renderTransactionFeed();
        });

        // Copy player code button
        document.getElementById('btn-copy-player-code')?.addEventListener('click', () => {
            const code = state.currentPlayer?.playerCode;
            if (code) {
                navigator.clipboard.writeText(code).then(() => {
                    showToast(`Copied Player Code: ${code}`, 'success');
                    window.soundManager.playClick();
                }).catch(() => {
                    showToast(`Code: ${code}`, 'info');
                });
            }
        });

        // Bank Operations buttons
        document.getElementById('btn-bank-pay-tax')?.addEventListener('click', () => executeBankAction('pay', 100, 'Paid Luxury / Income Tax'));
        document.getElementById('btn-bank-pay-jail')?.addEventListener('click', () => executeBankAction('pay', 50, 'Paid Bail to Leave Jail'));
        document.getElementById('btn-bank-pay-custom')?.addEventListener('click', () => {
            const amt = prompt('Enter amount to pay Bank:');
            if (amt && !isNaN(amt) && Number(amt) > 0) {
                executeBankAction('pay', Number(amt), 'Paid Bank');
            }
        });

        document.getElementById('btn-bank-collect-chance')?.addEventListener('click', () => {
            const amt = prompt('Enter Chance/Community Chest reward amount:', '50');
            if (amt && !isNaN(amt) && Number(amt) > 0) {
                executeBankAction('collect', Number(amt), 'Collected Chance / Community Chest');
            }
        });

        document.getElementById('btn-bank-collect-pot')?.addEventListener('click', handleCollectFreeParking);

        // Finalize Banker Election button
        document.getElementById('btn-finalize-election')?.addEventListener('click', handleFinalizeElection);

        // Banker auto-approve P2P toggle
        document.getElementById('toggle-banker-auto-p2p')?.addEventListener('change', handleToggleAutoP2P);
    }

    // Enter Game view after host/join
    function enterGame(roomData, playerId) {
        state.room = roomData;
        state.playerId = playerId;
        state.currentPlayer = roomData.players ? roomData.players[playerId] : null;

        // Header leave or close button
        const leave = document.getElementById('btn-header-leave');
        const closeBtn = document.getElementById('btn-header-close-room');
        if (state.isHost) {
            if (closeBtn) closeBtn.classList.remove('hidden');
            if (leave) leave.classList.add('hidden');
        } else {
            if (closeBtn) closeBtn.classList.add('hidden');
            if (leave) leave.classList.remove('hidden');
        }

        if (roomData.meta?.status === 'lobby') {
            showScreen('lobby');
            renderLobby();
        } else {
            showScreen('dashboard');
            renderDashboard();
            startAmbientNfc();
        }
    }

    // Leave Room and DELETE USER FROM ROOM
    async function handleLeaveRoom() {
        if (!state.room || !state.playerId) return;

        const confirmMsg = `Leave Room #${state.roomCode}? You will be removed from this game.`;
        if (confirm(confirmMsg)) {
            const leavingName = state.currentPlayer?.name || 'A player';
            const leavingId = state.playerId;
            const leavingCode = state.roomCode;

            // Stop NFC ambient scan
            window.nfcManager.stopScan();
            updateAmbientNfcBadge(false);

            // Remove player from database & local room
            await window.storageEngine.removePlayer(leavingId);

            // Log exit transaction
            const tx = {
                id: 'tx_' + Date.now(),
                timestamp: Date.now(),
                type: 'system',
                fromId: leavingId,
                fromName: leavingName,
                toId: 'bank',
                toName: 'Bank',
                amount: 0,
                note: `${leavingName} left the game.`
            };
            await window.storageEngine.addTransaction(tx);

            // Disconnect and reset local session
            window.storageEngine.disconnect();
            state.room = null;
            state.roomCode = null;
            state.currentPlayer = null;
            state.playerId = null;
            state.isHost = false;

            document.getElementById('header-room-pill')?.classList.add('hidden');
            document.getElementById('btn-header-leave')?.classList.add('hidden');
            document.getElementById('btn-header-close-room')?.classList.add('hidden');

            showScreen('welcome');
            showToast(`Left Room #${leavingCode}`, 'info');
        }
    }

    // Handle incoming room state updates
    function handleRoomUpdate(updatedRoom) {
        // If room was closed and deleted by Host & Banker
        if (!updatedRoom || updatedRoom.meta?.status === 'closed') {
            window.nfcManager.stopScan();
            updateAmbientNfcBadge(false);
            window.storageEngine.disconnect();
            state.room = null;
            state.roomCode = null;
            state.currentPlayer = null;
            state.playerId = null;
            state.isHost = false;

            document.getElementById('header-room-pill')?.classList.add('hidden');
            document.getElementById('header-banker-pill')?.classList.add('hidden');
            document.getElementById('btn-header-leave')?.classList.add('hidden');
            document.getElementById('btn-header-close-room')?.classList.add('hidden');
            if (el.modals.closureApproval) closeModal(el.modals.closureApproval);

            showScreen('welcome');
            showToast('🛑 Game Over: The Host and Banker have closed this room. All data was deleted.', 'info');
            return;
        }

        if (!updatedRoom.players) return;

        // If current player was removed from the room by leaving or host
        if (state.playerId && !updatedRoom.players[state.playerId]) {
            window.nfcManager.stopScan();
            updateAmbientNfcBadge(false);
            showToast('You have left or been removed from this room.', 'info');
            state.room = null;
            state.roomCode = null;
            state.currentPlayer = null;
            state.playerId = null;
            document.getElementById('header-room-pill')?.classList.add('hidden');
            document.getElementById('header-banker-pill')?.classList.add('hidden');
            document.getElementById('btn-header-leave')?.classList.add('hidden');
            document.getElementById('btn-header-close-room')?.classList.add('hidden');
            showScreen('welcome');
            return;
        }

        // Check for Banker Room Closure Approval Request
        const isBanker = updatedRoom.meta?.bankerElection?.electedBankerId === state.playerId;
        const closureReq = updatedRoom.meta?.closureRequest;
        const closureModal = el.modals.closureApproval;

        if (isBanker && closureReq && closureReq.status === 'pending') {
            const reqNameEl = document.getElementById('closure-requester-name');
            const codeEl = document.getElementById('closure-room-code');
            if (reqNameEl) reqNameEl.textContent = closureReq.requestedByName || 'Host';
            if (codeEl) codeEl.textContent = state.roomCode;
            if (closureModal && closureModal.classList.contains('hidden')) {
                window.soundManager.playError();
                openModal(closureModal);
            }
        } else {
            if (closureModal && !closureModal.classList.contains('hidden')) {
                closeModal(closureModal);
            }
        }

        const previousBalance = state.currentPlayer ? state.currentPlayer.balance : null;
        state.room = updatedRoom;
        state.currentPlayer = updatedRoom.players[state.playerId] || state.currentPlayer;

        // Balance change detection for sound & animation
        if (state.currentPlayer && previousBalance !== null && state.currentPlayer.balance !== previousBalance) {
            const diff = state.currentPlayer.balance - previousBalance;
            if (diff > 0) {
                window.soundManager.playTransferReceived();
                showToast(`Received ${formatMoney(diff)}!`, 'success');
                triggerBalancePulse('positive');
            } else if (diff < 0) {
                triggerBalancePulse('negative');
            }
        }

        // Notify Banker when a new pending transaction request arrives
        if (isBanker && updatedRoom.pendingTransactions) {
            const currentPendingCount = Object.keys(updatedRoom.pendingTransactions).length;
            const prevPendingCount = state.lastPendingCount || 0;
            if (currentPendingCount > prevPendingCount) {
                window.soundManager.playTransferReceived();
                showToast(`🔔 New approval request waiting for your review!`, 'info');
            }
            state.lastPendingCount = currentPendingCount;
        }

        // Check if room is in lobby waiting mode
        if (updatedRoom.meta?.status === 'lobby') {
            if (state.currentScreen !== 'lobby') {
                showScreen('lobby');
            }
            renderLobby();
            return;
        }

        // If transitioning from lobby to active (host clicked start game)
        if (state.currentScreen === 'lobby' && updatedRoom.meta?.status === 'active') {
            window.soundManager.playCashDing();
            showToast('🚀 Host has launched the game! Welcome to the table!', 'success');
            showScreen('dashboard');
            startAmbientNfc();
        }

        renderDashboard();
    }

    // Render Game Waiting Lobby
    function renderLobby() {
        if (!state.room || !state.room.players) return;

        const room = state.room;
        const players = Object.values(room.players);

        const codeEl = document.getElementById('lobby-room-code');
        if (codeEl) codeEl.textContent = state.roomCode || room.meta.code;

        const cashEl = document.getElementById('lobby-starting-cash');
        if (cashEl) cashEl.textContent = formatMoney(room.meta.startingCash || 1500);

        const salaryEl = document.getElementById('lobby-go-salary');
        if (salaryEl) salaryEl.textContent = `+$${room.meta.goAmount || 200}`;

        const potEl = document.getElementById('lobby-pot-status');
        if (potEl) potEl.textContent = room.meta.enableFreeParking ? 'Pot Active' : 'Off';

        const countBadge = document.getElementById('lobby-player-count');
        if (countBadge) {
            countBadge.textContent = `${players.length} Player${players.length === 1 ? '' : 's'}`;
        }

        // Render roster inside waiting lobby
        const rosterContainer = document.getElementById('lobby-roster-list');
        if (rosterContainer) {
            rosterContainer.innerHTML = '';
            players.forEach(p => {
                const isMe = p.id === state.playerId;
                const card = document.createElement('div');
                card.className = `roster-player-item ${isMe ? 'is-self' : ''}`;
                card.innerHTML = `
                    <div class="flex items-center gap-2.5 min-w-0 flex-1">
                        <div class="roster-avatar" style="border-color: ${p.tokenColor || '#DB7F8E'}">
                            <span>${p.tokenEmoji || '🎩'}</span>
                        </div>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center flex-wrap gap-1">
                                <span class="font-bold text-cream truncate max-w-[120px]">${p.name}</span>
                                ${p.isHost ? '<span class="badge-host whitespace-nowrap">HOST</span>' : ''}
                                ${isMe ? '<span class="badge-you whitespace-nowrap">YOU</span>' : ''}
                            </div>
                            <div class="text-xs text-cream/60 mt-0.5">
                                Token: <span class="font-medium text-cream/90">${p.tokenEmoji || '🎩'} ${p.token || 'Player'}</span>
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center gap-1.5 flex-shrink-0">
                        <span class="badge-ready">🟢 READY</span>
                    </div>
                `;
                rosterContainer.appendChild(card);
            });
        }

        // Host controls vs non-host waiting indicator
        const hostControls = document.getElementById('lobby-host-controls');
        const playerControls = document.getElementById('lobby-player-controls');

        if (state.isHost) {
            hostControls?.classList.remove('hidden');
            playerControls?.classList.add('hidden');
        } else {
            hostControls?.classList.add('hidden');
            playerControls?.classList.remove('hidden');
        }
    }

    // Host clicks Start Game button inside Lobby
    async function handleHostStartGame() {
        if (!state.room || !state.isHost) return;

        state.room.meta.status = 'active';

        // Initialize election to voting if not already
        if (!state.room.meta.bankerElection) {
            state.room.meta.bankerElection = {
                status: 'voting',
                votes: { [state.playerId]: state.playerId },
                electedBankerId: null,
                autoApproveP2P: false
            };
        } else {
            state.room.meta.bankerElection.status = 'voting';
        }

        window.soundManager.playCashDing();
        showToast('🚀 Game Started! Launching the board...', 'success');

        await window.storageEngine.saveRoom(state.room);
        showScreen('dashboard');
        renderDashboard();
        startAmbientNfc();
    }

    // Render Player Dashboard
    function renderDashboard() {
        if (!state.room || !state.currentPlayer) return;

        const player = state.currentPlayer;
        const room = state.room;

        // Room Header
        const roomCodeDisplay = document.getElementById('dash-room-code');
        if (roomCodeDisplay) roomCodeDisplay.textContent = room.meta.code;

        // Player count
        const countBadge = document.getElementById('player-count-badge');
        if (countBadge && room.players) {
            const count = Object.keys(room.players).length;
            countBadge.textContent = `${count} player${count === 1 ? '' : 's'}`;
        }

        // Player Card Visual
        const cardName = document.getElementById('card-player-name');
        const cardTokenEmoji = document.getElementById('card-token-emoji');
        const cardTokenLabel = document.getElementById('card-token-label');
        const cardCode = document.getElementById('card-player-code');
        const cardBalance = document.getElementById('card-player-balance');
        const cardNfcBadge = document.getElementById('card-nfc-status');

        if (cardName) cardName.textContent = player.name;
        if (cardTokenEmoji) cardTokenEmoji.textContent = player.tokenEmoji || '🎩';
        if (cardTokenLabel) cardTokenLabel.textContent = player.token || 'Player';
        if (cardCode) cardCode.textContent = formatPlayerCode(player.playerCode);
        if (cardBalance) cardBalance.textContent = formatMoney(player.balance);

        if (cardNfcBadge) {
            if (player.nfcId) {
                cardNfcBadge.innerHTML = `
                    <div class="flex items-center gap-1.5">
                        <span class="nfc-tag-active">📡 Card Linked (${player.nfcId.slice(0, 6)})</span>
                        <button id="btn-unbind-nfc" type="button" class="text-xs text-rose hover:text-white px-2 py-0.5 rounded bg-umber border border-border-color cursor-pointer font-bold" title="Unbind NFC Card">✕ Unbind</button>
                    </div>
                `;
                document.getElementById('btn-unbind-nfc')?.addEventListener('click', handleUnbindNfc);
            } else {
                cardNfcBadge.innerHTML = `<span class="nfc-tag-inactive cursor-pointer">📡 Tap NFC to link</span>`;
            }
        }

        // Pass GO Button Label
        const goBtnAmt = document.getElementById('go-btn-amount');
        if (goBtnAmt) goBtnAmt.textContent = `+$${room.meta.goAmount || 200}`;

        // Free Parking Pot Display
        const potDisplay = document.getElementById('free-parking-pot-amt');
        if (potDisplay) {
            potDisplay.textContent = formatMoney(room.meta.freeParkingPot || 0);
        }

        // Render Roster & Transactions
        renderPlayerRoster();
        renderTransactionFeed();

        // Render Banker Election & Approval Controls
        renderBankerElectionState();
        renderBankerApprovalPanel();
        renderPlayerPendingBanner();
    }

    // Trigger visual pulse on balance change
    function triggerBalancePulse(type) {
        const card = document.getElementById('banking-card');
        if (!card) return;
        card.classList.remove('pulse-positive', 'pulse-negative');
        void card.offsetWidth; // force reflow
        card.classList.add(type === 'positive' ? 'pulse-positive' : 'pulse-negative');
    }

    // Pass GO logic (Requires Banker Approval for all players)
    async function handlePassGo() {
        if (!state.room || !state.currentPlayer) return;

        const isBanker = state.room.meta.bankerElection?.electedBankerId === state.playerId;
        const goAmt = state.room.meta.goAmount || 200;

        if (isBanker) {
            // Banker self-approves their own salary
            window.soundManager.playGoFanfare();
            triggerGoConfetti();

            const newBalance = (state.currentPlayer.balance || 0) + goAmt;
            state.currentPlayer.balance = newBalance;
            if (state.room.players && state.room.players[state.playerId]) {
                state.room.players[state.playerId].balance = newBalance;
            }

            const tx = {
                id: 'tx_' + Date.now(),
                timestamp: Date.now(),
                type: 'go',
                fromId: 'bank',
                fromName: 'The Bank',
                toId: state.playerId,
                toName: state.currentPlayer.name,
                amount: goAmt,
                note: `${state.currentPlayer.name} passed GO (+$${goAmt})`
            };

            if (!state.room.transactions) state.room.transactions = [];
            if (!Array.isArray(state.room.transactions)) {
                state.room.transactions = Object.values(state.room.transactions);
            }
            state.room.transactions.unshift(tx);

            await window.storageEngine.saveRoom(state.room);
            showToast(`Collected $${goAmt} for passing GO!`, 'go');
            renderDashboard();
        } else {
            // All other players: Request Banker Approval!
            const reqId = 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
            const pendingTx = {
                id: reqId,
                timestamp: Date.now(),
                type: 'go',
                fromId: 'bank',
                fromName: 'The Bank',
                toId: state.playerId,
                toName: state.currentPlayer.name,
                amount: goAmt,
                note: `Pass GO Salary (+$${goAmt})`,
                isBankGivingMoney: true,
                status: 'pending'
            };

            if (!state.room.pendingTransactions) state.room.pendingTransactions = {};
            state.room.pendingTransactions[reqId] = pendingTx;

            await window.storageEngine.saveRoom(state.room);
            window.soundManager.playClick();
            showToast(`⏳ Pass GO ($${goAmt}) sent to Banker for approval!`, 'info');
            renderDashboard();
        }
    }

    // Render other players list
    function renderPlayerRoster() {
        const rosterContainer = document.getElementById('roster-container');
        if (!rosterContainer || !state.room || !state.room.players) return;

        const players = Object.values(state.room.players);
        const isBankerViewer = state.room?.meta?.bankerElection?.electedBankerId === state.playerId;
        rosterContainer.innerHTML = '';

        players.forEach(p => {
            const isMe = p.id === state.playerId;
            const card = document.createElement('div');
            card.className = `roster-player-item ${isMe ? 'is-self' : ''}`;
            
            card.innerHTML = `
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div class="roster-avatar" style="border-color: ${p.tokenColor || '#DB7F8E'}">
                        <span>${p.tokenEmoji || '🎩'}</span>
                    </div>
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center flex-wrap gap-1">
                            <span class="font-bold text-cream truncate max-w-[110px]">${p.name}</span>
                            ${state.room?.meta?.bankerElection?.electedBankerId === p.id ? '<span class="text-[9px] bg-flame text-white px-1.5 py-0.5 rounded font-bold whitespace-nowrap">🏛️ BANKER</span>' : ''}
                            ${p.isHost ? '<span class="badge-host whitespace-nowrap">HOST</span>' : ''}
                            ${isMe ? '<span class="badge-you whitespace-nowrap">YOU</span>' : ''}
                        </div>
                        <div class="text-xs text-cream/70 flex items-center gap-1 mt-0.5">
                            <span>Code: <span class="font-mono text-flame font-semibold">${formatPlayerCode(p.playerCode)}</span></span>
                            ${p.nfcId ? '<span class="text-rose text-[11px] font-semibold" title="NFC Card Linked">💳 NFC</span>' : ''}
                        </div>
                    </div>
                </div>
                <div class="flex items-center gap-2 flex-shrink-0 ml-2">
                    <span class="font-mono font-bold text-base text-cream">${formatMoney(p.balance)}</span>
                    ${isBankerViewer && !p.nfcId ? `
                        <button type="button" class="btn-roster-link-nfc text-[11px] font-bold text-flame hover:text-white bg-flame/15 hover:bg-flame border border-flame/40 px-2 py-1 rounded cursor-pointer transition whitespace-nowrap" data-id="${p.id}" data-name="${p.name}" data-code="${p.playerCode}" data-emoji="${p.tokenEmoji || '🎩'}" title="Banker: Link NFC Card for ${p.name}">
                            + NFC
                        </button>
                    ` : ''}
                    ${!isMe ? `
                        <button type="button" class="btn-pay-player whitespace-nowrap" data-player-id="${p.id}" data-player-name="${p.name}">
                            Pay
                        </button>
                    ` : ''}
                </div>
            `;

            if (isBankerViewer && !p.nfcId) {
                const linkBtn = card.querySelector('.btn-roster-link-nfc');
                linkBtn?.addEventListener('click', (e) => {
                    const btn = e.currentTarget;
                    startBankerLinkCard(btn.dataset.id, btn.dataset.name, btn.dataset.code, btn.dataset.emoji);
                });
            }

            if (!isMe) {
                const payBtn = card.querySelector('.btn-pay-player');
                payBtn?.addEventListener('click', () => {
                    window.soundManager.playClick();
                    openTransferModal({ id: p.id, name: p.name, type: 'player', playerCode: p.playerCode });
                });
            }

            rosterContainer.appendChild(card);
        });
    }

    // Render Real-Time Transaction Feed
    function renderTransactionFeed() {
        const feedContainer = document.getElementById('transaction-feed');
        if (!feedContainer || !state.room) return;

        let txList = state.room.transactions || [];
        if (!Array.isArray(txList)) {
            txList = Object.values(txList);
        }

        // Sort descending by timestamp
        txList.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

        // Filter if 'mine' tab is active
        if (state.activeTab === 'mine') {
            txList = txList.filter(t => t.fromId === state.playerId || t.toId === state.playerId);
        }

        feedContainer.innerHTML = '';

        if (txList.length === 0) {
            feedContainer.innerHTML = `
                <div class="p-6 text-center text-cream/50 text-sm">
                    No transactions yet. Pass GO or send funds to begin!
                </div>
            `;
            return;
        }

        txList.slice(0, 40).forEach(tx => {
            const item = document.createElement('div');
            item.className = 'tx-item';

            const isReceiver = tx.toId === state.playerId;
            const isSender = tx.fromId === state.playerId;
            let directionClass = 'tx-neutral';
            let amountPrefix = '';

            if (isReceiver && !isSender) {
                directionClass = 'tx-credit';
                amountPrefix = '+';
            } else if (isSender && !isReceiver) {
                directionClass = 'tx-debit';
                amountPrefix = '-';
            }

            let iconEmoji = '💸';
            if (tx.type === 'go') iconEmoji = '🎩';
            if (tx.type === 'bank_pay') iconEmoji = '🏛️';
            if (tx.type === 'bank_collect') iconEmoji = '💰';
            if (tx.type === 'free_parking') iconEmoji = '🚗';
            if (tx.type === 'join') iconEmoji = '👋';

            item.innerHTML = `
                <div class="tx-icon-wrap">
                    <span>${iconEmoji}</span>
                </div>
                <div class="flex-1 min-w-0">
                    <div class="flex justify-between items-baseline gap-2">
                        <span class="tx-title truncate font-medium text-cream">
                            ${tx.note || `${tx.fromName} → ${tx.toName}`}
                        </span>
                        <span class="tx-amount ${directionClass} font-mono font-bold whitespace-nowrap">
                            ${amountPrefix}${formatMoney(tx.amount)}
                        </span>
                    </div>
                    <div class="flex justify-between items-center text-xs text-cream/60 mt-0.5">
                        <span class="truncate">${tx.fromName} → ${tx.toName}</span>
                        <span class="text-cream/50 whitespace-nowrap font-mono">${formatTime(tx.timestamp)}</span>
                    </div>
                </div>
            `;

            feedContainer.appendChild(item);
        });
    }

    // -------------------------------------------------------------
    // BANKER ELECTION & APPROVAL QUEUE SUBSYSTEM
    // -------------------------------------------------------------

    // Render Banker Election State across all player screens
    function renderBankerElectionState() {
        if (!state.room || !state.room.meta) return;

        // Ensure election structure exists
        if (!state.room.meta.bankerElection) {
            state.room.meta.bankerElection = {
                status: 'voting',
                votes: { [state.room.meta.hostId]: state.room.meta.hostId },
                electedBankerId: null,
                autoApproveP2P: false
            };
        }

        const election = state.room.meta.bankerElection;
        const modal = el.modals.bankerElection;
        const headerPill = document.getElementById('header-banker-pill');
        const headerBankerName = document.getElementById('header-banker-name');

        // If voting is active
        if (election.status === 'voting') {
            if (headerPill) headerPill.classList.add('hidden');
            if (modal) {
                modal.classList.remove('hidden');
                modal.classList.add('active');
            }
            renderElectionCandidates();
            return;
        }

        // If election is completed
        if (election.status === 'completed') {
            if (modal && !modal.classList.contains('hidden')) {
                modal.classList.add('hidden');
                modal.classList.remove('active');
            }

            const electedBanker = state.room.players ? state.room.players[election.electedBankerId] : null;
            if (headerPill && electedBanker) {
                if (headerBankerName) headerBankerName.textContent = electedBanker.name;
                headerPill.classList.remove('hidden');
                headerPill.title = `Official Banker: ${electedBanker.name}`;
            }
        }
    }

    // Render Candidate cards and live vote tallies inside the election popup
    function renderElectionCandidates() {
        const container = document.getElementById('election-candidates-list');
        const statusText = document.getElementById('election-status-text');
        const leadingBadge = document.getElementById('election-leading-badge');
        const leadingName = document.getElementById('election-leading-name');
        const leadingVotes = document.getElementById('election-leading-votes');
        const finalizeBtn = document.getElementById('btn-finalize-election');
        const finalizeNote = document.getElementById('election-finalize-note');

        if (!container || !state.room || !state.room.players) return;

        const players = Object.values(state.room.players);
        const election = state.room.meta.bankerElection || { votes: {} };
        const votes = election.votes || {};

        // Calculate vote tallies
        const tallies = {};
        players.forEach(p => tallies[p.id] = 0);
        Object.values(votes).forEach(targetId => {
            if (tallies[targetId] !== undefined) {
                tallies[targetId]++;
            } else {
                tallies[targetId] = 1;
            }
        });

        // Determine leader
        let maxVotes = -1;
        let leader = null;
        players.forEach(p => {
            const v = tallies[p.id] || 0;
            if (v > maxVotes) {
                maxVotes = v;
                leader = p;
            }
        });

        const totalVotesCast = Object.keys(votes).length;
        const totalPlayers = players.length;

        if (statusText) {
            statusText.textContent = `${totalVotesCast} of ${totalPlayers} player${totalPlayers === 1 ? '' : 's'} have cast their vote.`;
        }

        if (leadingBadge && leader && maxVotes > 0) {
            leadingBadge.classList.remove('hidden');
            if (leadingName) leadingName.textContent = leader.name;
            if (leadingVotes) leadingVotes.textContent = maxVotes;
        } else if (leadingBadge) {
            leadingBadge.classList.add('hidden');
        }

        // Render Candidate Cards
        container.innerHTML = '';
        players.forEach(p => {
            const voteCount = tallies[p.id] || 0;
            const isMyVote = votes[state.playerId] === p.id;

            const card = document.createElement('div');
            card.className = `candidate-vote-card ${isMyVote ? 'candidate-selected' : ''}`;

            card.innerHTML = `
                <div class="flex items-center gap-3">
                    <span class="text-2xl">${p.tokenEmoji || '🎩'}</span>
                    <div>
                        <div class="text-sm font-bold text-cream flex items-center gap-1.5">
                            ${p.name}
                            ${p.isHost ? '<span class="text-[10px] bg-flame/20 text-flame px-1.5 py-0.5 rounded font-mono font-bold">HOST</span>' : ''}
                        </div>
                        <div class="text-xs text-rose font-medium">${voteCount} vote${voteCount === 1 ? '' : 's'}</div>
                    </div>
                </div>
                <button type="button" class="btn-vote-candidate ${isMyVote ? 'voted-btn' : ''}" data-target-id="${p.id}">
                    ${isMyVote ? '✓ Your Vote' : 'Vote'}
                </button>
            `;

            card.querySelector('.btn-vote-candidate').addEventListener('click', () => {
                castBankerVote(p.id, p.name);
            });

            container.appendChild(card);
        });

        // Configure Finalize Button (Host only or everyone voted)
        if (finalizeBtn && finalizeNote) {
            if (state.isHost) {
                finalizeBtn.classList.remove('hidden');
                finalizeBtn.disabled = false;
                finalizeNote.textContent = totalVotesCast >= totalPlayers 
                    ? 'All players have voted! Click to confirm Banker and start game.' 
                    : 'You can confirm now or wait for other players to join and vote.';
            } else {
                const hostPlayer = Object.values(state.room.players).find(p => p.isHost);
                finalizeBtn.classList.add('hidden');
                finalizeNote.textContent = `Waiting for Host (${hostPlayer ? hostPlayer.name : 'Host'}) to confirm the election...`;
            }
        }
    }

    // Cast a vote for Banker
    async function castBankerVote(candidateId, candidateName) {
        if (!state.room || !state.room.meta) return;
        if (!state.room.meta.bankerElection) {
            state.room.meta.bankerElection = { status: 'voting', votes: {} };
        }
        if (!state.room.meta.bankerElection.votes) {
            state.room.meta.bankerElection.votes = {};
        }

        state.room.meta.bankerElection.votes[state.playerId] = candidateId;
        window.soundManager.playClick();
        showToast(`Voted for ${candidateName} as Banker!`, 'info');

        await window.storageEngine.saveRoom(state.room);
        renderElectionCandidates();
    }

    // Host Finalizes Banker Election
    async function handleFinalizeElection() {
        if (!state.room || !state.room.players) return;
        const election = state.room.meta.bankerElection || { votes: {} };
        const players = Object.values(state.room.players);

        if (players.length === 0) return;

        // Find candidate with most votes
        const tallies = {};
        players.forEach(p => tallies[p.id] = 0);
        Object.values(election.votes || {}).forEach(targetId => {
            if (tallies[targetId] !== undefined) tallies[targetId]++;
            else tallies[targetId] = 1;
        });

        let maxVotes = -1;
        let electedId = players[0].id;
        players.forEach(p => {
            if (tallies[p.id] > maxVotes) {
                maxVotes = tallies[p.id];
                electedId = p.id;
            }
        });

        const electedPlayer = state.room.players[electedId] || players[0];

        election.status = 'completed';
        election.electedBankerId = electedPlayer.id;
        state.room.meta.bankerElection = election;

        // Log to transaction ledger
        const tx = {
            id: 'tx_' + Date.now(),
            timestamp: Date.now(),
            type: 'system',
            fromId: 'system',
            fromName: 'Table Election',
            toId: electedPlayer.id,
            toName: electedPlayer.name,
            amount: 0,
            note: `🏛️ ${electedPlayer.name} was officially elected as Banker by player vote!`
        };
        if (!state.room.transactions) state.room.transactions = [];
        state.room.transactions.unshift(tx);

        await window.storageEngine.saveRoom(state.room);

        window.soundManager.playGoFanfare();
        triggerGoConfetti();
        showToast(`🏛️ ${electedPlayer.name} is elected as the Official Banker!`, 'success');
        renderDashboard();
    }

    // Render Banker Controls & Pending Approvals
    function renderBankerApprovalPanel() {
        const panel = document.getElementById('banker-control-panel');
        const badge = document.getElementById('banker-pending-badge');
        const container = document.getElementById('banker-pending-container');
        const toggleP2P = document.getElementById('toggle-banker-auto-p2p');

        if (!panel || !state.room || !state.room.meta) return;

        const isBanker = state.room.meta.bankerElection?.electedBankerId === state.playerId;

        if (!isBanker) {
            panel.classList.add('hidden');
            return;
        }

        panel.classList.remove('hidden');

        // Sync toggle
        const autoP2P = !!state.room.meta.bankerElection?.autoApproveP2P;
        if (toggleP2P) {
            toggleP2P.checked = autoP2P;
        }

        // Get pending transactions
        const pendingObj = state.room.pendingTransactions || {};
        const pendingList = Object.values(pendingObj).filter(req => req.status === 'pending');

        if (badge) {
            if (pendingList.length > 0) {
                badge.textContent = `${pendingList.length} Pending`;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }

        if (container) {
            if (pendingList.length > 0) {
                container.classList.remove('hidden');
                container.innerHTML = '';

                pendingList.forEach(req => {
                    const card = document.createElement('div');
                    card.className = 'pending-approval-card';

                    const isOutflow = !!req.isBankGivingMoney;
                    const typeLabel = req.type === 'go' ? 'Pass GO Salary (+$200)' :
                                      req.type === 'pot_collect' ? 'Free Parking Jackpot Pot' :
                                      req.type === 'bank_collect' ? 'Bank Dividend / Collect' :
                                      req.type === 'bank_pay' ? 'Bank Payment / Tax' : 'Player Transfer';

                    card.innerHTML = `
                        <div class="pending-card-top">
                            <div>
                                <div class="text-xs font-bold text-cream flex items-center gap-1.5">
                                    <span>${isOutflow ? '💰' : '💸'}</span>
                                    <span>${req.fromName} ➔ ${req.toName}</span>
                                </div>
                                <div class="text-[11px] text-cream/70 mt-0.5">${req.note}</div>
                                <div class="text-[10px] text-rose font-semibold mt-1">
                                    ${typeLabel} ${isOutflow ? '• <span class="text-flame font-bold">Bank Outflow ⚠️</span>' : ''}
                                </div>
                            </div>
                            <span class="font-mono font-bold text-flame text-base">${formatMoney(req.amount)}</span>
                        </div>
                        <div class="flex items-center gap-2 pt-2 border-t border-border-color mt-1">
                            <button type="button" class="btn-approve-req flex-1" data-req-id="${req.id}">
                                ✅ Approve
                            </button>
                            <button type="button" class="btn-reject-req" data-req-id="${req.id}">
                                ❌ Reject
                            </button>
                        </div>
                    `;

                    card.querySelector('.btn-approve-req').addEventListener('click', () => {
                        handleBankerApprove(req.id);
                    });

                    card.querySelector('.btn-reject-req').addEventListener('click', () => {
                        handleBankerReject(req.id);
                    });

                    container.appendChild(card);
                });
            } else {
                container.innerHTML = '<div class="text-xs text-cream/50 text-center py-2">No pending approvals right now.</div>';
                container.classList.remove('hidden');
            }
        }

        // Render Banker's Player NFC Management List
        renderBankerPlayerNfcList();
    }

    // Render list of players for Banker to link/unlink NFC physical cards
    function renderBankerPlayerNfcList() {
        const container = document.getElementById('banker-player-nfc-list');
        if (!container || !state.room || !state.room.players) return;

        const players = Object.values(state.room.players);
        container.innerHTML = '';

        players.forEach(p => {
            const isMe = p.id === state.playerId;
            const hasCard = !!p.nfcId;

            const row = document.createElement('div');
            row.className = 'banker-nfc-row';

            row.innerHTML = `
                <div class="flex items-center gap-2 min-w-0">
                    <span class="text-base">${p.tokenEmoji || '🎩'}</span>
                    <div class="truncate">
                        <div class="font-bold text-cream truncate">${p.name} ${isMe ? '<span class="text-[10px] text-cream/50">(You)</span>' : ''}</div>
                        <div class="text-[10px] font-mono text-cream/60">Code: ${formatPlayerCode(p.playerCode)}</div>
                    </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    ${hasCard ? `
                        <span class="text-[10px] text-rose font-bold bg-rose/15 border border-rose/30 px-2 py-0.5 rounded">
                            💳 ${p.nfcId.slice(0, 6)}
                        </span>
                        <button type="button" class="btn-banker-unlink text-[11px] text-rose hover:text-white px-2 py-1 rounded bg-umber border border-border-color cursor-pointer font-bold" data-id="${p.id}" data-name="${p.name}" title="Unbind card">
                            ✕ Unbind
                        </button>
                    ` : `
                        <button type="button" class="btn-banker-link text-[11px] font-bold text-cream hover:text-white bg-slateCard/90 hover:bg-flame border border-border-color px-2.5 py-1 rounded cursor-pointer transition" data-id="${p.id}" data-name="${p.name}" data-code="${p.playerCode}" data-emoji="${p.tokenEmoji || '🎩'}" title="Link NFC Card">
                            📡 Link Card
                        </button>
                    `}
                </div>
            `;

            row.querySelector('.btn-banker-link')?.addEventListener('click', (e) => {
                const btn = e.currentTarget;
                startBankerLinkCard(btn.dataset.id, btn.dataset.name, btn.dataset.code, btn.dataset.emoji);
            });

            row.querySelector('.btn-banker-unlink')?.addEventListener('click', (e) => {
                const btn = e.currentTarget;
                handleBankerUnbindPlayerNfc(btn.dataset.id, btn.dataset.name);
            });

            container.appendChild(row);
        });
    }

    // Banker initiates NFC Card Linking for a specific player
    async function startBankerLinkCard(targetPlayerId, targetPlayerName, targetPlayerCode, targetPlayerEmoji) {
        if (!state.room || !state.room.players) return;
        const targetPlayer = state.room.players[targetPlayerId];
        if (!targetPlayer) return;

        const support = window.nfcManager.getSupportStatus();
        if (!support.supported) {
            showToast('NFC error: ' + support.reason, 'error');
            return;
        }

        // Setup modal display
        const modal = el.modals.bankerLinkNfc;
        const nameEl = document.getElementById('banker-link-target-name');
        const codeEl = document.getElementById('banker-link-target-code');
        const tokenEl = document.getElementById('banker-link-target-token');

        if (nameEl) nameEl.textContent = targetPlayerName;
        if (codeEl) codeEl.textContent = `Code: ${formatPlayerCode(targetPlayerCode)}`;
        if (tokenEl) tokenEl.textContent = targetPlayerEmoji || '🎩';

        openModal(modal);

        await window.nfcManager.startLinkCardScan({
            roomCode: state.roomCode,
            playerId: targetPlayer.id,
            playerCode: targetPlayer.playerCode,
            onStart: () => {},
            onReading: async (result) => {
                const cardId = result.serialNumber;

                // PREVENT MULTIPLE USERS FROM REGISTERING THE SAME NFC CARD
                const existingOwner = Object.values(state.room.players || {}).find(
                    p => p.nfcId === cardId && p.id !== targetPlayer.id
                );

                if (existingOwner) {
                    window.soundManager.playError();
                    window.nfcManager.cancelLinkCardScan();
                    closeModal(modal);
                    showToast(`This card is already linked to ${existingOwner.name}! Each physical card must be unique.`, 'error');
                    return;
                }

                // Bind card to target player
                state.room.players[targetPlayer.id].nfcId = cardId;
                if (state.playerId === targetPlayer.id) {
                    state.currentPlayer.nfcId = cardId;
                }

                // Log to transactions
                const tx = {
                    id: 'tx_' + Date.now(),
                    timestamp: Date.now(),
                    type: 'system',
                    fromId: state.playerId,
                    fromName: state.currentPlayer.name,
                    toId: targetPlayer.id,
                    toName: targetPlayer.name,
                    amount: 0,
                    note: `🏛️ Banker linked physical card [${cardId.slice(0, 6)}] for ${targetPlayer.name}`
                };
                if (!state.room.transactions) state.room.transactions = [];
                state.room.transactions.unshift(tx);

                await window.storageEngine.saveRoom(state.room);
                window.soundManager.playNfcSuccess();
                closeModal(modal);
                showToast(`✅ Physical NFC card linked to ${targetPlayer.name}!`, 'success');
                renderDashboard();
            },
            onError: (err) => {
                showToast(err.message, 'error');
            }
        });
    }

    // Banker Unbinds a Player's NFC Card
    async function handleBankerUnbindPlayerNfc(targetPlayerId, targetPlayerName) {
        if (!state.room || !state.room.players) return;
        const targetPlayer = state.room.players[targetPlayerId];
        if (!targetPlayer || !targetPlayer.nfcId) return;

        if (confirm(`Unbind physical NFC card from ${targetPlayerName}?`)) {
            targetPlayer.nfcId = null;
            if (state.playerId === targetPlayerId) {
                state.currentPlayer.nfcId = null;
            }

            const tx = {
                id: 'tx_' + Date.now(),
                timestamp: Date.now(),
                type: 'system',
                fromId: state.playerId,
                fromName: state.currentPlayer.name,
                toId: targetPlayer.id,
                toName: targetPlayer.name,
                amount: 0,
                note: `🏛️ Banker unbound NFC card from ${targetPlayer.name}`
            };
            if (!state.room.transactions) state.room.transactions = [];
            state.room.transactions.unshift(tx);

            await window.storageEngine.saveRoom(state.room);
            window.soundManager.playClick();
            showToast(`Unbound NFC card from ${targetPlayerName}.`, 'info');
            renderDashboard();
        }
    }

    // Render Banner for players awaiting Banker approval
    function renderPlayerPendingBanner() {
        const banner = document.getElementById('player-pending-banner');
        const title = document.getElementById('player-pending-title');
        const desc = document.getElementById('player-pending-desc');
        const amt = document.getElementById('player-pending-amt');

        if (!banner || !state.room) return;

        // Check if current player has an active pending request
        const pendingObj = state.room.pendingTransactions || {};
        const myPending = Object.values(pendingObj).find(
            req => (req.fromId === state.playerId || req.toId === state.playerId) && req.status === 'pending'
        );

        if (myPending) {
            banner.classList.remove('hidden');
            const banker = state.room.players ? state.room.players[state.room.meta.bankerElection?.electedBankerId] : null;
            const bankerName = banker ? banker.name : 'The Banker';

            if (title) title.textContent = `Awaiting Approval from ${bankerName}...`;
            if (desc) desc.textContent = `${myPending.note}`;
            if (amt) amt.textContent = formatMoney(myPending.amount);
        } else {
            banner.classList.add('hidden');
        }
    }

    // Banker Approves a Pending Transaction
    async function handleBankerApprove(reqId) {
        if (!state.room || !state.room.pendingTransactions) return;
        const req = state.room.pendingTransactions[reqId];
        if (!req) return;

        // Verify sender has sufficient funds if sender is a player
        if (req.fromId !== 'bank' && req.fromId !== 'system') {
            const sender = state.room.players[req.fromId];
            if (!sender || sender.balance < req.amount) {
                showToast(`Cannot approve: ${req.fromName} has insufficient balance (${formatMoney(sender ? sender.balance : 0)})`, 'error');
                window.soundManager.playError();
                return;
            }
            sender.balance -= req.amount;
        }

        // Credit recipient
        if (req.toId !== 'bank' && req.toId !== 'system') {
            const recipient = state.room.players[req.toId];
            if (recipient) {
                recipient.balance = (recipient.balance || 0) + req.amount;
            }
        } else if (req.toId === 'bank' && state.room.meta.enableFreeParking) {
            if (req.note.toLowerCase().includes('tax') || req.note.toLowerCase().includes('fine') || req.note.toLowerCase().includes('bail')) {
                state.room.meta.freeParkingPot = (state.room.meta.freeParkingPot || 0) + req.amount;
            }
        }

        // Reset pot if pot_collect
        if (req.type === 'pot_collect') {
            state.room.meta.freeParkingPot = 0;
        }

        // Add approved transaction to ledger
        const approvedTx = {
            id: 'tx_' + Date.now(),
            timestamp: Date.now(),
            type: req.type,
            fromId: req.fromId,
            fromName: req.fromName,
            toId: req.toId,
            toName: req.toName,
            amount: req.amount,
            note: `${req.note} (Approved by Banker)`
        };

        if (!state.room.transactions) state.room.transactions = [];
        state.room.transactions.unshift(approvedTx);

        // Delete from pending
        delete state.room.pendingTransactions[reqId];

        await window.storageEngine.saveRoom(state.room);
        window.soundManager.playCashDing();
        showToast(`Approved ${req.fromName}'s $${req.amount} request!`, 'success');
        renderDashboard();
    }

    // Banker Rejects a Pending Transaction
    async function handleBankerReject(reqId) {
        if (!state.room || !state.room.pendingTransactions) return;
        const req = state.room.pendingTransactions[reqId];
        if (!req) return;

        // Log rejected transaction as failed
        const rejectedTx = {
            id: 'tx_' + Date.now(),
            timestamp: Date.now(),
            type: 'system',
            fromId: req.fromId,
            fromName: req.fromName,
            toId: req.toId,
            toName: req.toName,
            amount: req.amount,
            note: `❌ FAILED: ${req.fromName}'s ${req.note} ($${req.amount}) was REJECTED by Banker.`
        };

        if (!state.room.transactions) state.room.transactions = [];
        state.room.transactions.unshift(rejectedTx);

        delete state.room.pendingTransactions[reqId];

        await window.storageEngine.saveRoom(state.room);
        window.soundManager.playError();
        showToast(`Rejected ${req.fromName}'s request.`, 'info');
        renderDashboard();
    }

    // Banker Toggles Auto-Approve for Player-to-Player transfers
    async function handleToggleAutoP2P(e) {
        if (!state.room || !state.room.meta) return;
        const isChecked = e.target.checked;
        if (!state.room.meta.bankerElection) {
            state.room.meta.bankerElection = {};
        }
        state.room.meta.bankerElection.autoApproveP2P = isChecked;
        await window.storageEngine.saveRoom(state.room);
        window.soundManager.playClick();
        if (isChecked) {
            showToast('Player-to-player transfers will auto-approve. Bank payouts still require approval.', 'success');
        } else {
            showToast('All transactions now require your manual approval.', 'info');
        }
    }

    // -------------------------------------------------------------
    // ROOM CLOSURE & PERMANENT DATA DELETION (HOST + BANKER APPROVAL)
    // -------------------------------------------------------------

    // Host initiates room closure (Requires Banker approval if Host != Banker)
    async function handleHostCloseRoom() {
        if (!state.room || !state.playerId || !state.isHost) return;

        const bankerId = state.room.meta.bankerElection?.electedBankerId;
        const isBanker = bankerId === state.playerId;

        if (isBanker) {
            // Host IS the Banker: Double confirm and permanently delete
            const confirmDelete = confirm(`⚠️ DANGER: End Game & Delete Room #${state.roomCode}?\n\nThis will permanently DELETE all room data, transactions, and player balances immediately.`);
            if (confirmDelete) {
                const code = state.roomCode;
                state.room.meta.status = 'closed';
                await window.storageEngine.saveRoom(state.room);

                setTimeout(async () => {
                    await window.storageEngine.deleteRoom(code);
                }, 350);

                window.nfcManager.stopScan();
                updateAmbientNfcBadge(false);
                window.storageEngine.disconnect();
                state.room = null;
                state.roomCode = null;
                state.currentPlayer = null;
                state.playerId = null;
                state.isHost = false;

                document.getElementById('header-room-pill')?.classList.add('hidden');
                document.getElementById('header-banker-pill')?.classList.add('hidden');
                document.getElementById('btn-header-leave')?.classList.add('hidden');
                document.getElementById('btn-header-close-room')?.classList.add('hidden');

                showScreen('welcome');
                showToast(`Room #${code} closed and all data permanently deleted.`, 'info');
            }
        } else {
            // Host is NOT the Banker: Requires Banker Approval
            const banker = state.room.players ? state.room.players[bankerId] : null;
            const bankerName = banker ? banker.name : 'The Banker';

            const confirmReq = confirm(`Close Room #${state.roomCode}?\n\nThis requires approval from the elected Banker (${bankerName}).\n\nSend room closure request to Banker?`);
            if (confirmReq) {
                state.room.meta.closureRequest = {
                    id: 'closure_' + Date.now(),
                    timestamp: Date.now(),
                    requestedBy: state.playerId,
                    requestedByName: state.currentPlayer.name,
                    status: 'pending'
                };

                await window.storageEngine.saveRoom(state.room);
                window.soundManager.playClick();
                showToast(`⏳ Room closure request sent to Banker (${bankerName}) for approval!`, 'info');
                renderDashboard();
            }
        }
    }

    // Banker Approves Room Closure: Permanently deletes all room data
    async function handleBankerApproveClosure() {
        if (!state.room || !state.room.meta) return;

        const code = state.roomCode;
        state.room.meta.status = 'closed';
        if (state.room.meta.closureRequest) {
            state.room.meta.closureRequest.status = 'approved';
        }

        // Add notice to transactions
        const tx = {
            id: 'tx_' + Date.now(),
            timestamp: Date.now(),
            type: 'system',
            fromId: 'system',
            fromName: 'Banker & Host',
            toId: 'system',
            toName: 'All Players',
            amount: 0,
            note: `🛑 Room #${code} closed by Host & Banker. All room data deleted.`
        };
        if (!state.room.transactions) state.room.transactions = [];
        state.room.transactions.unshift(tx);

        // Save briefly to trigger listeners on all phones
        await window.storageEngine.saveRoom(state.room);

        // Permanently delete room from Firebase Realtime Database and LocalStorage
        setTimeout(async () => {
            await window.storageEngine.deleteRoom(code);
        }, 400);

        window.nfcManager.stopScan();
        updateAmbientNfcBadge(false);
        window.storageEngine.disconnect();
        state.room = null;
        state.roomCode = null;
        state.currentPlayer = null;
        state.playerId = null;
        state.isHost = false;

        document.getElementById('header-room-pill')?.classList.add('hidden');
        document.getElementById('header-banker-pill')?.classList.add('hidden');
        document.getElementById('btn-header-leave')?.classList.add('hidden');
        document.getElementById('btn-header-close-room')?.classList.add('hidden');
        if (el.modals.closureApproval) closeModal(el.modals.closureApproval);

        showScreen('welcome');
        showToast(`Approved! Room #${code} closed and all data deleted.`, 'info');
    }

    // Banker Rejects Room Closure: Game continues
    async function handleBankerRejectClosure() {
        if (!state.room || !state.room.meta) return;

        state.room.meta.closureRequest = null;

        const tx = {
            id: 'tx_' + Date.now(),
            timestamp: Date.now(),
            type: 'system',
            fromId: state.playerId,
            fromName: state.currentPlayer.name,
            toId: 'system',
            toName: 'Host',
            amount: 0,
            note: `Banker rejected the Host's request to close the room. Game continues!`
        };
        if (!state.room.transactions) state.room.transactions = [];
        state.room.transactions.unshift(tx);

        await window.storageEngine.saveRoom(state.room);
        if (el.modals.closureApproval) closeModal(el.modals.closureApproval);
        showToast('Room closure rejected. Game continues!', 'info');
        renderDashboard();
    }

    // Open Transfer Modal
    function openTransferModal(prefilledTarget = null) {
        state.transferTarget = prefilledTarget;
        const modal = el.modals.transfer;
        const select = document.getElementById('transfer-recipient-select');
        const codeInput = document.getElementById('transfer-code-input');
        const amtInput = document.getElementById('transfer-amount-input');
        const noteInput = document.getElementById('transfer-note-input');

        if (amtInput) amtInput.value = '';
        if (noteInput) noteInput.value = 'Rent';

        if (select && state.room && state.room.players) {
            select.innerHTML = '';
            
            // Bank option
            const bankOpt = document.createElement('option');
            bankOpt.value = 'bank';
            bankOpt.textContent = '🏛️ The Bank (Taxes, Fine, Purchases)';
            select.appendChild(bankOpt);

            // Other players
            Object.values(state.room.players).forEach(p => {
                if (p.id !== state.playerId) {
                    const opt = document.createElement('option');
                    opt.value = p.id;
                    opt.textContent = `${p.tokenEmoji || '🎩'} ${p.name} (Code: ${p.playerCode})`;
                    select.appendChild(opt);
                }
            });

            if (prefilledTarget && prefilledTarget.id) {
                select.value = prefilledTarget.id;
                if (codeInput && prefilledTarget.playerCode) {
                    codeInput.value = prefilledTarget.playerCode;
                }
            } else {
                if (codeInput) codeInput.value = '';
            }
        }

        openModal(modal);
    }

    // Ambient Tap-to-Pay Handler: Tapping an NFC card leads directly to the payment page for that card holder
    function handleAmbientNfcTag(card) {
        if (!state.room || !state.room.players || !state.currentPlayer) return;

        const tagSerial = card.serialNumber;
        const parsed = card.parsedPayload;

        // Locate cardholder in the current room
        let recipient = null;
        if (parsed && parsed.playerId && state.room.players[parsed.playerId]) {
            recipient = state.room.players[parsed.playerId];
        } else if (parsed && parsed.playerCode) {
            recipient = Object.values(state.room.players).find(p => p.playerCode === parsed.playerCode);
        } else if (tagSerial) {
            recipient = Object.values(state.room.players).find(p => p.nfcId === tagSerial);
        }

        if (recipient) {
            if (recipient.id === state.playerId) {
                // Tapped own card
                window.soundManager.playClick();
                showToast(`💳 That's your own card (${recipient.name}). Tap another player's card to pay them!`, 'info');
                return;
            }

            // Tapped another player's card! Directly open Send Money prefilled for this cardholder
            window.soundManager.playNfcSuccess();
            if (navigator.vibrate) {
                try { navigator.vibrate([40, 50, 40]); } catch (e) {}
            }

            // Close bank operations modal if open
            if (el.modals.bankOps && !el.modals.bankOps.classList.contains('hidden')) {
                closeModal(el.modals.bankOps);
            }

            // Open Transfer modal pre-selected to this recipient
            openTransferModal({
                id: recipient.id,
                name: recipient.name,
                type: 'player',
                playerCode: recipient.playerCode
            });

            showToast(`💳 Card detected! Paying ${recipient.name}`, 'success');

            // Automatically focus the transfer amount input
            setTimeout(() => {
                const amtInput = document.getElementById('transfer-amount-input');
                if (amtInput) {
                    amtInput.focus();
                }
            }, 180);
        } else {
            // Unregistered card
            window.soundManager.playError();
            if (!state.currentPlayer.nfcId) {
                showToast(`Unlinked card [${(tagSerial || 'NFC').slice(0, 8)}]. Tap "Link Card" on your balance card if this is your card.`, 'info');
            } else {
                showToast(`Card read, but it isn't linked to any player in Room #${state.roomCode}.`, 'info');
            }
        }
    }

    // Start continuous background NFC scanning
    async function startAmbientNfc() {
        if (!window.nfcManager || !window.nfcManager.isSupported()) {
            updateAmbientNfcBadge(false);
            return;
        }

        const started = await window.nfcManager.startAmbientScan({
            onTagFound: handleAmbientNfcTag,
            onError: (err) => {
                console.log('Ambient NFC notice:', err.message);
                updateAmbientNfcBadge(false);
            }
        });

        updateAmbientNfcBadge(started);
    }

    // Update Dashboard NFC indicator badge
    function updateAmbientNfcBadge(active) {
        const badge = document.getElementById('ambient-nfc-indicator');
        if (!badge) return;
        if (!window.nfcManager.isSupported()) {
            badge.classList.add('hidden');
            return;
        }
        badge.classList.remove('hidden');
        if (active) {
            badge.innerHTML = '<span class="nfc-pulse-dot"></span> <span>Tap Card to Pay</span>';
            badge.classList.add('nfc-active');
            badge.title = 'NFC Tap-to-Pay Active: Tap any player\'s card to pay them';
        } else {
            badge.innerHTML = '<span>📡 Tap to Enable NFC</span>';
            badge.classList.remove('nfc-active');
            badge.title = 'Click to activate NFC Tap-to-Pay';
        }
    }

    // Handle Transfer NFC Tap button inside modal
    function handleTransferNfcTap() {
        const support = window.nfcManager.getSupportStatus();
        if (!support.supported) {
            showToast(support.reason, 'info');
            return;
        }

        showToast('Hold recipient\'s NFC card to back of phone...', 'info');
        startAmbientNfc();
    }

    // Card NFC tap-to-link handler with duplicate prevention & unbind support
    async function handleCardNfcTap(e) {
        // If clicking the unbind button, let handleUnbindNfc handle it
        if (e && e.target && e.target.id === 'btn-unbind-nfc') return;

        // If a card is already linked, prompt to unbind
        if (state.currentPlayer?.nfcId) {
            handleUnbindNfc();
            return;
        }

        const support = window.nfcManager.getSupportStatus();
        if (!support.supported) {
            showToast('NFC note: ' + support.reason, 'info');
            return;
        }

        showToast('Hold physical card against back of your phone to link...', 'info');
        await window.nfcManager.startLinkCardScan({
            roomCode: state.roomCode,
            playerId: state.playerId,
            playerCode: state.currentPlayer.playerCode,
            onStart: () => {
                showToast('NFC active! Tap your card now.', 'info');
            },
            onReading: async (result) => {
                const cardId = result.serialNumber;

                // PREVENT MULTIPLE USERS FROM REGISTERING THE SAME NFC CARD
                const existingOwner = Object.values(state.room.players || {}).find(
                    p => p.nfcId === cardId && p.id !== state.playerId
                );

                if (existingOwner) {
                    window.soundManager.playError();
                    window.nfcManager.cancelLinkCardScan();
                    showToast(`This card is already linked to ${existingOwner.name}! Each card must be unique.`, 'error');
                    return;
                }

                window.soundManager.playNfcSuccess();
                state.currentPlayer.nfcId = cardId;
                state.room.players[state.playerId].nfcId = cardId;
                await window.storageEngine.saveRoom(state.room);
                showToast(`Physical card linked! [${cardId.slice(0, 8)}]`, 'success');
                renderDashboard();
            },
            onError: (err) => {
                showToast(err.message, 'error');
            }
        });
    }

    // Unbind NFC Card
    async function handleUnbindNfc(e) {
        if (e) e.stopPropagation();
        if (!state.room || !state.currentPlayer || !state.currentPlayer.nfcId) return;

        if (confirm('Unbind this physical NFC card from your player account?')) {
            state.currentPlayer.nfcId = null;
            state.room.players[state.playerId].nfcId = null;
            await window.storageEngine.saveRoom(state.room);
            window.soundManager.playClick();
            showToast('NFC card unbound successfully!', 'success');
            renderDashboard();
        }
    }

    // Handle Execute Transfer
    async function handleExecuteTransfer(e) {
        e.preventDefault();
        if (!state.room || !state.currentPlayer) return;

        const recipientSelect = document.getElementById('transfer-recipient-select');
        const codeInput = document.getElementById('transfer-code-input');
        const amtInput = document.getElementById('transfer-amount-input');
        const noteInput = document.getElementById('transfer-note-input');

        const amount = parseInt(amtInput?.value || '0', 10);
        const note = noteInput?.value.trim() || 'Transfer';
        const enteredCode = codeInput?.value.trim();

        if (isNaN(amount) || amount <= 0) {
            showToast('Please enter a valid amount greater than $0', 'error');
            window.soundManager.playError();
            return;
        }

        if (amount > state.currentPlayer.balance) {
            showToast(`Insufficient funds! Your balance is ${formatMoney(state.currentPlayer.balance)}`, 'error');
            window.soundManager.playError();
            return;
        }

        let targetId = recipientSelect?.value;
        let targetPlayer = null;

        // If 6-digit code was entered manually, prioritize resolving by player code
        if (enteredCode && enteredCode.length === 6) {
            const foundByCode = Object.values(state.room.players).find(p => p.playerCode.toString() === enteredCode);
            if (foundByCode) {
                targetId = foundByCode.id;
                targetPlayer = foundByCode;
            } else {
                showToast(`No player found with 6-digit code ${enteredCode}`, 'error');
                window.soundManager.playError();
                return;
            }
        } else if (targetId !== 'bank') {
            targetPlayer = state.room.players[targetId];
        }

        if (targetId !== 'bank' && !targetPlayer) {
            showToast('Please select or specify a valid recipient', 'error');
            return;
        }

        if (targetPlayer && targetPlayer.id === state.playerId) {
            showToast('You cannot transfer money to yourself', 'error');
            window.soundManager.playError();
            return;
        }

        const isBanker = state.room.meta.bankerElection?.electedBankerId === state.playerId;
        const autoP2P = !!state.room.meta.bankerElection?.autoApproveP2P;
        const isP2P = targetId !== 'bank';
        const toName = isP2P ? targetPlayer.name : 'The Bank';

        // Auto-executes ONLY if user is Banker, or if it's P2P and Banker turned on autoApproveP2P
        const canAutoExecute = isBanker || (isP2P && autoP2P);

        if (canAutoExecute) {
            // Deduct from sender
            state.currentPlayer.balance -= amount;
            state.room.players[state.playerId].balance = state.currentPlayer.balance;

            if (isP2P) {
                targetPlayer.balance = (targetPlayer.balance || 0) + amount;
                state.room.players[targetPlayer.id].balance = targetPlayer.balance;
            } else {
                if (state.room.meta.enableFreeParking && (note.toLowerCase().includes('tax') || note.toLowerCase().includes('fine') || note.toLowerCase().includes('bail'))) {
                    state.room.meta.freeParkingPot = (state.room.meta.freeParkingPot || 0) + amount;
                }
            }

            const tx = {
                id: 'tx_' + Date.now(),
                timestamp: Date.now(),
                type: isP2P ? 'transfer' : 'bank_pay',
                fromId: state.playerId,
                fromName: state.currentPlayer.name,
                toId: targetId,
                toName: toName,
                amount: amount,
                note: `${state.currentPlayer.name} paid ${toName} $${amount} (${note})`
            };

            if (!state.room.transactions) state.room.transactions = [];
            if (!Array.isArray(state.room.transactions)) {
                state.room.transactions = Object.values(state.room.transactions);
            }
            state.room.transactions.unshift(tx);

            await window.storageEngine.saveRoom(state.room);
            window.soundManager.playTransferSent();
            closeModal(el.modals.transfer);
            showToast(`Sent ${formatMoney(amount)} to ${toName}!`, 'success');
            renderDashboard();
        } else {
            // Submit as pending request to Banker
            const reqId = 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
            const pendingTx = {
                id: reqId,
                timestamp: Date.now(),
                type: isP2P ? 'transfer' : 'bank_pay',
                fromId: state.playerId,
                fromName: state.currentPlayer.name,
                toId: targetId,
                toName: toName,
                amount: amount,
                note: `${state.currentPlayer.name} paid ${toName} $${amount} (${note})`,
                isBankGivingMoney: false,
                status: 'pending'
            };

            if (!state.room.pendingTransactions) state.room.pendingTransactions = {};
            state.room.pendingTransactions[reqId] = pendingTx;

            await window.storageEngine.saveRoom(state.room);
            window.soundManager.playClick();
            closeModal(el.modals.transfer);
            showToast(`⏳ Transfer ($${amount} to ${toName}) sent to Banker for approval!`, 'info');
            renderDashboard();
        }
    }

    // Execute bank actions (Taxes, Bail, Collect)
    async function executeBankAction(action, amount, defaultNote) {
        if (!state.room || !state.currentPlayer) return;

        const isBanker = state.room.meta.bankerElection?.electedBankerId === state.playerId;
        const autoP2P = !!state.room.meta.bankerElection?.autoApproveP2P;

        if (action === 'pay') {
            if (amount > state.currentPlayer.balance) {
                showToast(`Insufficient balance for $${amount}`, 'error');
                window.soundManager.playError();
                return;
            }

            if (isBanker || autoP2P) {
                state.currentPlayer.balance -= amount;
                state.room.players[state.playerId].balance = state.currentPlayer.balance;

                if (state.room.meta.enableFreeParking) {
                    state.room.meta.freeParkingPot = (state.room.meta.freeParkingPot || 0) + amount;
                }

                const tx = {
                    id: 'tx_' + Date.now(),
                    timestamp: Date.now(),
                    type: 'bank_pay',
                    fromId: state.playerId,
                    fromName: state.currentPlayer.name,
                    toId: 'bank',
                    toName: 'The Bank',
                    amount: amount,
                    note: `${state.currentPlayer.name} ${defaultNote}`
                };

                if (!state.room.transactions) state.room.transactions = [];
                if (!Array.isArray(state.room.transactions)) {
                    state.room.transactions = Object.values(state.room.transactions);
                }
                state.room.transactions.unshift(tx);

                await window.storageEngine.saveRoom(state.room);
                window.soundManager.playTransferSent();
                closeModal(el.modals.bankOps);
                showToast(`Paid ${formatMoney(amount)} to Bank`, 'success');
                renderDashboard();
            } else {
                const reqId = 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
                const pendingTx = {
                    id: reqId,
                    timestamp: Date.now(),
                    type: 'bank_pay',
                    fromId: state.playerId,
                    fromName: state.currentPlayer.name,
                    toId: 'bank',
                    toName: 'The Bank',
                    amount: amount,
                    note: `${defaultNote}`,
                    isBankGivingMoney: false,
                    status: 'pending'
                };

                if (!state.room.pendingTransactions) state.room.pendingTransactions = {};
                state.room.pendingTransactions[reqId] = pendingTx;

                await window.storageEngine.saveRoom(state.room);
                window.soundManager.playClick();
                closeModal(el.modals.bankOps);
                showToast(`⏳ Bank payment ($${amount}) sent to Banker for approval!`, 'info');
                renderDashboard();
            }

        } else if (action === 'collect') {
            // INCOME FROM THE BANK: ALWAYS REQUIRES BANKER APPROVAL UNLESS USER IS BANKER!
            if (isBanker) {
                state.currentPlayer.balance += amount;
                state.room.players[state.playerId].balance = state.currentPlayer.balance;

                const tx = {
                    id: 'tx_' + Date.now(),
                    timestamp: Date.now(),
                    type: 'bank_collect',
                    fromId: 'bank',
                    fromName: 'The Bank',
                    toId: state.playerId,
                    toName: state.currentPlayer.name,
                    amount: amount,
                    note: `${state.currentPlayer.name} ${defaultNote}`
                };

                if (!state.room.transactions) state.room.transactions = [];
                if (!Array.isArray(state.room.transactions)) {
                    state.room.transactions = Object.values(state.room.transactions);
                }
                state.room.transactions.unshift(tx);

                await window.storageEngine.saveRoom(state.room);
                window.soundManager.playCashDing();
                closeModal(el.modals.bankOps);
                showToast(`Collected ${formatMoney(amount)} from Bank!`, 'success');
                renderDashboard();
            } else {
                const reqId = 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
                const pendingTx = {
                    id: reqId,
                    timestamp: Date.now(),
                    type: 'bank_collect',
                    fromId: 'bank',
                    fromName: 'The Bank',
                    toId: state.playerId,
                    toName: state.currentPlayer.name,
                    amount: amount,
                    note: `${defaultNote}`,
                    isBankGivingMoney: true,
                    status: 'pending'
                };

                if (!state.room.pendingTransactions) state.room.pendingTransactions = {};
                state.room.pendingTransactions[reqId] = pendingTx;

                await window.storageEngine.saveRoom(state.room);
                window.soundManager.playClick();
                closeModal(el.modals.bankOps);
                showToast(`⏳ Collection request ($${amount}) sent to Banker for approval!`, 'info');
                renderDashboard();
            }
        }
    }

    // Collect Free Parking Pot
    async function handleCollectFreeParking() {
        if (!state.room || !state.currentPlayer) return;

        const pot = state.room.meta.freeParkingPot || 0;
        if (pot <= 0) {
            showToast('The Free Parking pot is currently empty ($0)', 'info');
            return;
        }

        const isBanker = state.room.meta.bankerElection?.electedBankerId === state.playerId;

        if (isBanker) {
            state.currentPlayer.balance += pot;
            state.room.players[state.playerId].balance = state.currentPlayer.balance;
            state.room.meta.freeParkingPot = 0;

            const tx = {
                id: 'tx_' + Date.now(),
                timestamp: Date.now(),
                type: 'pot_collect',
                fromId: 'bank',
                fromName: 'Free Parking Pot',
                toId: state.playerId,
                toName: state.currentPlayer.name,
                amount: pot,
                note: `${state.currentPlayer.name} claimed Free Parking Jackpot ($${pot})`
            };

            if (!state.room.transactions) state.room.transactions = [];
            if (!Array.isArray(state.room.transactions)) {
                state.room.transactions = Object.values(state.room.transactions);
            }
            state.room.transactions.unshift(tx);

            await window.storageEngine.saveRoom(state.room);
            window.soundManager.playGoFanfare();
            triggerGoConfetti();
            closeModal(el.modals.bankOps);
            showToast(`🚗 Claimed Free Parking Jackpot of ${formatMoney(pot)}!`, 'go');
            renderDashboard();
        } else {
            // INCOME FROM BANK: ALWAYS REQUIRES APPROVAL
            const reqId = 'req_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4);
            const pendingTx = {
                id: reqId,
                timestamp: Date.now(),
                type: 'pot_collect',
                fromId: 'bank',
                fromName: 'Free Parking Pot',
                toId: state.playerId,
                toName: state.currentPlayer.name,
                amount: pot,
                note: `Free Parking Jackpot Claim (+$${pot})`,
                isBankGivingMoney: true,
                status: 'pending'
            };

            if (!state.room.pendingTransactions) state.room.pendingTransactions = {};
            state.room.pendingTransactions[reqId] = pendingTx;

            await window.storageEngine.saveRoom(state.room);
            window.soundManager.playClick();
            closeModal(el.modals.bankOps);
            showToast(`⏳ Jackpot claim ($${pot}) sent to Banker for approval!`, 'info');
            renderDashboard();
        }
    }

    // Open Bank Ops Modal
    function openBankOpsModal() {
        const potAmt = document.getElementById('modal-pot-amount');
        if (potAmt && state.room) {
            potAmt.textContent = formatMoney(state.room.meta.freeParkingPot || 0);
        }
        openModal(el.modals.bankOps);
    }

    // Confetti particles for GO
    function triggerGoConfetti() {
        const container = document.body;
        for (let i = 0; i < 20; i++) {
            const coin = document.createElement('div');
            coin.className = 'coin-particle';
            coin.textContent = ['🪙', '💵', '✨', '🎩'][Math.floor(Math.random() * 4)];
            coin.style.left = `${Math.random() * 80 + 10}vw`;
            coin.style.top = '60vh';
            coin.style.animationDuration = `${0.8 + Math.random() * 0.8}s`;
            coin.style.fontSize = `${18 + Math.random() * 16}px`;
            container.appendChild(coin);
            setTimeout(() => coin.remove(), 1600);
        }
    }

    // Initialize on DOM Ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
