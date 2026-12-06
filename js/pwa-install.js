// Cross-Platform Progressive Web App (PWA) Installation Controller
(function () {
    'use strict';

    const WELCOME_DISMISSED_KEY = 'monopoly_pwa_welcome_dismissed';
    let deferredPrompt = null;
    let sessionInstalled = false;
    let welcomeTimerId = null;

    // 1. Capture native beforeinstallprompt immediately so it is never missed
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        syncFloatingButtonVisibility();
    });

    // 2. Register network-first Service Worker for PWA installability
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js')
                .then((reg) => {
                    console.log('PWA Service Worker registered:', reg.scope);
                })
                .catch((err) => {
                    console.warn('PWA Service Worker registration failed:', err);
                });
        });
    }

    // 3. Detect if the app is already installed / running in standalone mode
    function isStandalone() {
        if (sessionInstalled) return true;
        if (window.matchMedia && (
            window.matchMedia('(display-mode: standalone)').matches ||
            window.matchMedia('(display-mode: fullscreen)').matches
        )) {
            return true;
        }
        if (window.navigator.standalone === true) return true;
        if (document.referrer && document.referrer.startsWith('android-app://')) return true;
        return false;
    }

    // 4. Detect platform & browser
    function getPlatform() {
        const ua = navigator.userAgent || '';
        const isIos = /iPad|iPhone|iPod/.test(ua) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const isIosSafari = isIos &&
            /Safari/i.test(ua) &&
            !/CriOS|FxiOS|OPiOS|EdgiOS|GSA/i.test(ua);
        const isAndroid = /Android/i.test(ua);

        return { isIos, isIosSafari, isAndroid };
    }

    // Lightweight inline toast helper independent of app.js internals
    function showInstallToast(message, type) {
        const toastContainer = document.getElementById('toast-container');
        if (!toastContainer) return;

        const toast = document.createElement('div');
        toast.className = `toast toast-${type || 'info'} animate-slide-up`;
        const icon = type === 'success' ? '✅' : '📱';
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

    function markWelcomeDismissed() {
        try {
            localStorage.setItem(WELCOME_DISMISSED_KEY, '1');
        } catch (err) {
            // Ignore storage quota errors
        }
    }

    function wasWelcomeDismissed() {
        try {
            return localStorage.getItem(WELCOME_DISMISSED_KEY) === '1';
        } catch (err) {
            return false;
        }
    }

    function openPwaModal(modalEl) {
        if (!modalEl) return;
        modalEl.classList.remove('hidden');
        modalEl.classList.add('flex');
        document.body.classList.add('modal-open');
    }

    function closePwaModal(modalEl, persistWelcomeDismissal) {
        if (!modalEl) return;
        modalEl.classList.add('hidden');
        modalEl.classList.remove('flex');

        if (persistWelcomeDismissal) {
            markWelcomeDismissed();
        }

        const otherVisibleModals = document.querySelectorAll('.modal-overlay:not(.hidden)');
        if (otherVisibleModals.length === 0) {
            document.body.classList.remove('modal-open');
        }
    }

    function hideAllInstallUI() {
        if (welcomeTimerId) {
            clearTimeout(welcomeTimerId);
            welcomeTimerId = null;
        }

        const floatingBtn = document.getElementById('pwa-floating-install-btn');
        const welcomeModal = document.getElementById('modal-pwa-welcome');
        const guideModal = document.getElementById('modal-pwa-ios-guide');

        if (floatingBtn) floatingBtn.classList.add('hidden');
        if (welcomeModal) closePwaModal(welcomeModal, true);
        if (guideModal) closePwaModal(guideModal, false);
    }

    function syncFloatingButtonVisibility() {
        const floatingBtn = document.getElementById('pwa-floating-install-btn');
        if (!floatingBtn) return;

        if (isStandalone()) {
            hideAllInstallUI();
        } else {
            floatingBtn.classList.remove('hidden');
        }
    }

    function handleInstalledTransition() {
        sessionInstalled = true;
        deferredPrompt = null;
        hideAllInstallUI();
        showInstallToast('MonopolyBank installed! Launch anytime from your Home Screen.', 'success');
    }

    // Listen for native installation completion & display-mode changes
    window.addEventListener('appinstalled', handleInstalledTransition);

    if (window.matchMedia) {
        const standaloneQuery = window.matchMedia('(display-mode: standalone)');
        const onDisplayModeChange = (e) => {
            if (e.matches) {
                hideAllInstallUI();
            }
        };
        if (standaloneQuery.addEventListener) {
            standaloneQuery.addEventListener('change', onDisplayModeChange);
        } else if (standaloneQuery.addListener) {
            standaloneQuery.addListener(onDisplayModeChange);
        }
    }

    // Show visual iOS Safari guide or non-iOS browser menu fallback guide
    function showVisualInstallGuide(platform) {
        const guideModal = document.getElementById('modal-pwa-ios-guide');
        const titleEl = document.getElementById('pwa-guide-title');
        const subtitleEl = document.getElementById('pwa-guide-subtitle');
        const iosStepsEl = document.getElementById('pwa-guide-steps');
        const fallbackStepsEl = document.getElementById('pwa-guide-fallback-steps');
        const nonSafariTipEl = document.getElementById('pwa-ios-non-safari-tip');

        if (!guideModal) return;

        if (platform.isIos) {
            if (titleEl) titleEl.textContent = 'Install on iPhone & iPad';
            if (subtitleEl) {
                subtitleEl.textContent = 'Follow these 3 quick steps in Safari to add MonopolyBank to your Home Screen:';
            }
            if (iosStepsEl) iosStepsEl.classList.remove('hidden');
            if (fallbackStepsEl) fallbackStepsEl.classList.add('hidden');
            if (nonSafariTipEl) {
                if (platform.isIosSafari) {
                    nonSafariTipEl.classList.add('hidden');
                } else {
                    nonSafariTipEl.classList.remove('hidden');
                }
            }
        } else {
            if (titleEl) titleEl.textContent = 'Install Monopoly Bank';
            if (subtitleEl) {
                subtitleEl.textContent = 'Tap your browser menu (⋮) and select "Install app" or "Add to Home screen" to install:';
            }
            if (iosStepsEl) iosStepsEl.classList.add('hidden');
            if (fallbackStepsEl) fallbackStepsEl.classList.remove('hidden');
            if (nonSafariTipEl) nonSafariTipEl.classList.add('hidden');
        }

        openPwaModal(guideModal);
    }

    // Unified install action triggered by both welcome modal CTA and floating button
    async function handleInstallClick() {
        const welcomeModal = document.getElementById('modal-pwa-welcome');
        markWelcomeDismissed();
        if (welcomeModal && !welcomeModal.classList.contains('hidden')) {
            closePwaModal(welcomeModal, true);
        }

        if (isStandalone()) {
            hideAllInstallUI();
            return;
        }

        const platform = getPlatform();

        // Android / Chrome / Edge / Desktop one-click native install prompt
        if (deferredPrompt) {
            const promptEvent = deferredPrompt;
            deferredPrompt = null;
            try {
                await promptEvent.prompt();
                const choice = await promptEvent.userChoice;
                if (choice && choice.outcome === 'accepted') {
                    sessionInstalled = true;
                    hideAllInstallUI();
                }
            } catch (err) {
                console.warn('PWA native prompt error:', err);
                showVisualInstallGuide(platform);
            }
            return;
        }

        // iOS Safari guide or browser menu fallback when prompt event hasn't fired
        showVisualInstallGuide(platform);
    }

    // Initialize DOM bindings and first-visit prompt after DOM ready
    document.addEventListener('DOMContentLoaded', () => {
        if (isStandalone()) {
            hideAllInstallUI();
            return;
        }

        const floatingBtn = document.getElementById('pwa-floating-install-btn');
        const welcomeModal = document.getElementById('modal-pwa-welcome');
        const guideModal = document.getElementById('modal-pwa-ios-guide');

        const btnWelcomeInstall = document.getElementById('btn-pwa-welcome-install');
        const btnWelcomeClose = document.getElementById('btn-pwa-welcome-close');
        const btnWelcomeLater = document.getElementById('btn-pwa-welcome-later');
        const btnGuideClose = document.getElementById('btn-pwa-guide-close');
        const btnGuideDone = document.getElementById('btn-pwa-guide-done');

        // Always keep persistent floating button visible until installed in standalone mode
        syncFloatingButtonVisibility();

        // Trigger install from either the floating button or welcome modal CTA
        if (floatingBtn) floatingBtn.addEventListener('click', handleInstallClick);
        if (btnWelcomeInstall) btnWelcomeInstall.addEventListener('click', handleInstallClick);

        // Dismiss handlers for welcome modal
        if (btnWelcomeClose) {
            btnWelcomeClose.addEventListener('click', () => closePwaModal(welcomeModal, true));
        }
        if (btnWelcomeLater) {
            btnWelcomeLater.addEventListener('click', () => closePwaModal(welcomeModal, true));
        }
        if (welcomeModal) {
            welcomeModal.addEventListener('click', (e) => {
                if (e.target === welcomeModal) {
                    closePwaModal(welcomeModal, true);
                }
            });

            // Persist dismissal if welcome modal is closed via hardware/browser back button
            if (typeof MutationObserver !== 'undefined') {
                const observer = new MutationObserver(() => {
                    if (welcomeModal.classList.contains('hidden')) {
                        markWelcomeDismissed();
                    }
                });
                observer.observe(welcomeModal, { attributes: true, attributeFilter: ['class'] });
            }
        }

        // Dismiss handlers for iOS / fallback visual guide modal
        if (btnGuideClose) {
            btnGuideClose.addEventListener('click', () => closePwaModal(guideModal, false));
        }
        if (btnGuideDone) {
            btnGuideDone.addEventListener('click', () => closePwaModal(guideModal, false));
        }
        if (guideModal) {
            guideModal.addEventListener('click', (e) => {
                if (e.target === guideModal) {
                    closePwaModal(guideModal, false);
                }
            });
        }

        // Automatically show dismissible welcome modal on first visit if not installed
        if (!wasWelcomeDismissed() && welcomeModal) {
            welcomeTimerId = setTimeout(() => {
                if (isStandalone()) return;
                const activeOtherModals = document.querySelectorAll('.modal-overlay:not(.hidden)');
                if (activeOtherModals.length === 0) {
                    openPwaModal(welcomeModal);
                }
            }, 1200);
        }
    });

    window.pwaInstall = {
        isStandalone,
        getPlatform,
        triggerInstall: handleInstallClick,
        hasNativePrompt: () => Boolean(deferredPrompt)
    };
})();
