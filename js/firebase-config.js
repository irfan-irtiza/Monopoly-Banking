// Firebase configuration and persistence helper
// Pre-configured with the project credentials for monopolybanking.web.app

const STORAGE_KEY_FIREBASE = 'monopoly_banking_firebase_config';

// Default project configuration for monopolybanking.web.app
const DEFAULT_FIREBASE_CONFIG = {
    apiKey: "AIzaSyCF6kOaVrzJm0uQURdZIHI3QoiUWCL2pT0",
    authDomain: "monopolybanking.firebaseapp.com",
    databaseURL: "https://monopolybanking-default-rtdb.firebaseio.com",
    projectId: "monopolybanking",
    storageBucket: "monopolybanking.firebasestorage.app",
    messagingSenderId: "202317674899",
    appId: "1:202317674899:web:93445fd1bb73a5937fd066"
};

class FirebaseConfigManager {
    static getStoredConfig() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_FIREBASE);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && (parsed.databaseURL || parsed.projectId)) {
                    return parsed;
                }
            }
        } catch (e) {
            console.error('Failed reading firebase config from storage', e);
        }
        // Return project default config
        return DEFAULT_FIREBASE_CONFIG;
    }

    static saveConfig(config) {
        try {
            localStorage.setItem(STORAGE_KEY_FIREBASE, JSON.stringify(config));
            return true;
        } catch (e) {
            console.error('Failed saving firebase config', e);
            return false;
        }
    }

    static clearConfig() {
        try {
            localStorage.removeItem(STORAGE_KEY_FIREBASE);
            return true;
        } catch (e) {
            return false;
        }
    }

    static isValid(config) {
        return !!(config && (config.databaseURL || config.projectId) && config.apiKey);
    }
}

window.FirebaseConfigManager = FirebaseConfigManager;
