# 🎩 Monopoly Digital Banking

A modern, real-time multiplayer Monopoly digital banking progressive web application built with **HTML5, CSS3, JavaScript, Web NFC API**, and **Firebase**.

Replace messy physical paper money with a sleek digital card on every player's phone!

**Live Web App:** https://monopolybanking.web.app/

---

## ✨ Features

- **🎮 Session Manager & 4-Digit Room Code**
  - Banker creates a game room with an auto-generated or custom **4-digit code** (e.g., `4829`).
  - Players join directly from their phones by entering the 4-digit code and picking an iconic Monopoly token (🎩 Top Hat, 🏎️ Race Car, 🚢 Battleship, 🐕 Scottie Dog, 🧵 Thimble, 🥾 Boot, 🐈 Cat, 🛒 Wheelbarrow).
  - Shareable instant invite links with `?room=XXXX` and instant QR code generation.

- **📡 Physical Card Linking (Web NFC API)**
  - Players can link real-world contactless cards (hotel keycard, transit card, student ID, amiibo, or NTAG213/215/216 sticker) directly to their player account using the **Web NFC API** (`NDEFReader`).
  - Cards can be written with a game tag or identified by their unique hardware serial number.
  - **Auto-generated 6-digit player code** (e.g., `492 018`) generated for every player as a universal fallback across any device or browser.

- **⚡ Instant Transfers & Tap-to-Pay**
  - **Tap-to-Pay:** Tap another player's physical card to your phone to instantly open a pre-filled transfer screen.
  - **6-Digit Code:** Enter any player's 6-digit code or tap their avatar in the room roster.
  - **Bank Operations:** Pay taxes ($100), bail ($50 to leave jail), houses/hotels, or collect Chance/Community Chest rewards.
  - **Free Parking Pot:** Optional jackpot pot rule that accumulates fines/taxes and awards them to the lucky player!

- **🎩 The +$200 GO Button**
  - Prominent, tactile GO button on every player's screen.
  - Collects salary with synthesized audio fanfare (Web Audio API), coin burst animations, and haptic feedback (`navigator.vibrate`).
  - Instantly broadcasts to every player's live transaction feed.

- **📊 Live Transaction Feed & Board Monitor**
  - Real-time ledger synchronized across all devices showing who paid whom, amount, timestamp, and purpose.
  - Filterable by **"All Table Activity"** and **"My Transactions"**.
  - **Banker Big Screen View:** Place an iPad, tablet, or laptop in the center of the board to display a live wealth leaderboard and audit stream.

- **🔥 Real-Time Firebase Sync + Zero-Config Local Mode**
  - **Firebase Realtime Database:** Low-latency synchronization across phones anywhere in the world.
  - **Built-in Local/Multi-Tab Broadcast Sync:** Test across multiple browser windows without any setup!
  - **In-App Firebase Config Modal:** Paste your Firebase keys directly in the UI settings without modifying code.

---

## 🚀 Quick Start

### 1. Run Locally
You can run the app with Node.js:

```bash
# Clone or navigate to the directory
cd "Monopoly Banking"

# Start the local server
npm start
```

Open your browser at:
```
http://localhost:3000
```

### 2. Multi-Tab Testing (No Firebase Required!)
Open two separate browser tabs or windows:
1. In Tab 1, click **"Host New Game"**, enter your name (e.g. *Host*), and click **"Launch Room"**. Note your 4-digit room code (e.g. `4829`).
2. In Tab 2, click **"Join Game"**, enter `4829`, enter a second player's name (e.g. *Alice*), and choose a token.
3. Tap **+$200 GO** or transfer funds: notice how balances and the transaction ledger sync instantly!

---

## 📱 Connecting Multiple Phones via Firebase

To play with multiple players across different phones and mobile networks:

### Step 1: Create a Free Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/) and click **"Add project"**.
2. Name it (e.g., `monopoly-banking`) and finish creation.

### Step 2: Create a Realtime Database
1. In the Firebase console sidebar, navigate to **Build > Realtime Database**.
2. Click **"Create Database"**, choose a region, and start in **Test mode** (or configure the security rules below).
3. Copy your database URL (e.g., `https://your-project-default-rtdb.firebaseio.com`).

#### Recommended Realtime Database Rules:
```json
{
  "rules": {
    "monopoly_rooms": {
      ".read": true,
      ".write": true
    }
  }
}
```

### Step 3: Add a Web App & Paste Credentials
1. Under **Project Overview > Project settings**, scroll to **"Your apps"** and add a **Web** app (`</>`).
2. Copy the credentials (`apiKey`, `projectId`, `databaseURL`, `appId`).
3. In Monopoly Digital Banking, tap the **⚙️ (Settings)** icon in the top header.
4. Paste your keys and click **"Save Firebase Configuration"**.
5. All devices connected to the room will now sync over Firebase in real-time!

---

## 📡 Web NFC Notes

- **Supported Platforms:** Google Chrome on Android (version 89+) over **HTTPS** or `localhost`.
- **Supported Cards:** Any ISO/IEC 14443 contactless card, including:
  - Hotel keycards
  - Transit cards (MetroCard, Oyster, Suica, etc.)
  - Amiibo figurines/cards
  - Standard NFC stickers (NTAG213, NTAG215, NTAG216)
  - Student IDs or RFID badges
- **Devices without NFC (iOS, Desktop):** Simply use the automatically generated **6-digit player code** (e.g. `492 018`) or tap the player's name directly in the room roster!

---

## 📂 Project Structure

```
Monopoly Banking/
├── index.html           # Main single-page application UI
├── css/
│   └── style.css        # Luxury dark emerald & gold responsive styles
├── js/
│   ├── app.js           # Core state management, session manager, transfers, UI logic
│   ├── audio.js         # Web Audio API synthesizer (fanfares, chimes, haptics)
│   ├── firebase-config.js # Firebase config persistence & validation
│   ├── nfc.js           # Web NFC API wrapper (reading, writing, fallback)
│   └── storage-engine.js# Dual-mode engine (Firebase Realtime DB + BroadcastChannel)
├── server.js            # Node.js zero-dependency HTTP server
├── package.json         # Scripts and project metadata
└── README.md            # Documentation
```

---

## 📜 License
MIT License. Created for Monopoly board game enthusiasts.
