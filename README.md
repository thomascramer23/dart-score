# double top taily

A mobile-friendly, two- or three-player darts scorekeeper for 301 and 501. No install or build step; requires Node.js 18 or newer.

## Run locally

```sh
npm run dev
```

Open **http://localhost:5173**. The server listens on all network interfaces so you can also use a phone.

## Play on your phone

1. Connect the phone and computer to the same Wi-Fi network.
2. Keep `npm run dev` running on the computer.
3. Find your computer’s local IP in its network settings (on macOS: System Settings → Wi-Fi → Details → IP address).
4. Open `http://YOUR_LOCAL_IP:5173` in your phone browser, for example `http://192.168.1.20:5173`. Allow Node through the computer’s firewall if asked.

Use the phone browser’s “Add to Home Screen” option for quick access. Your computer must stay running when it hosts the app. In-progress scores are saved separately in each browser and URL. Shared competitions sync completed results.

## Shared competitions

Open **Matchup standings → Create competition** to get a code. Open the same app URL on a second device and enter the code under **Join**. The code grants access to the shared standings and allows anyone who has it to add game results. New wins are uploaded automatically and **Undo** retracts a submitted win. Older local results stay in the local standings. Use **Refresh** to fetch results from other devices.

When running the Node server, data is stored in `.dart-score-data/` by default. Set `DART_SCORE_DATA_DIR` to an absolute path on a persistent disk to change it.

### Deploy to Cloudflare

Cloudflare Workers serves the app and competition API, and Cloudflare D1 stores the results. Your computer can be off after deployment. From an authenticated Wrangler session:

1. For a new installation, run `npx wrangler d1 create dart-score` and set `database_id` in `wrangler.toml` to the returned ID.
2. Run `npx wrangler d1 migrations apply dart-score --remote` to initialize the database. You can also run the schema in `migrations/0001_competitions.sql` once from the database’s **Console** in the Cloudflare dashboard.
3. Run `npx wrangler deploy` and open the HTTPS URL Wrangler prints.

See the [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) for the free plan quotas.

## Rules and controls

- New game selects 301 or 501, straight out or double out, 2 or 3 players, and player names. Choose who starts, or select Choose randomly for a random draw when you press Start game. Turns then cycle through all selected players. The selected starter is saved, so refresh never rerolls the draw. Cancel keeps the current game.
- Keypad accepts a turn total, including 0. Impossible three-dart totals and scores over 180 are rejected. Quick scores set the total.
- Dartboard mode: tap the board directly. The familiar dartboard layout is retained, with wider double and triple rings (22 and 28 board units respectively) and both single sections preserved. Numbers sit inside the outer single sections, with contrasting text on light and dark segments. The unused outer number rim is removed so the scoring area fills more of the screen. The board uses nearly the full phone screen width. Scores follow standard darts values despite the enlarged rings. Both bull targets are enlarged for easier tapping (outer bull radius 40, inner bull radius 20 board units). Bulls score 25/50. Enter up to three darts or Miss, then Submit score. D is the outer double ring, T is the inner treble ring. Outer bull scores 25; inner bull scores 50 and counts as a double. A winning or bust dart ends entry immediately. “Last dart” removes a mistaken tap.
- Submitting subtracts points and switches players. A negative remainder busts the whole turn and leaves the previous score.
- Straight out: exactly zero wins. Double out: leaving 1 busts; the last dart must be a double to finish. On keypad check “Last dart was a double” when entering a checkout total.
- Dartboard entry shows a live remaining score after every dart, both beneath the board and in the current-player banner. A bust restores the starting score of the turn in this preview; Submit still confirms the turn and switches players.
- A checkout suggestion appears when the current player can finish in up to three darts. It shows targets, their point values, and the calculation, respects the out rule, and recalculates after each dart in board mode. Routes prefer fewer darts, then simpler targets and common finishing doubles.
- Game recap shows turns, average points per turn, highest valid turn, busts, points scored, and checkout for each player. Open it from the history panel at any time; it opens automatically on a win. Stats recalculate after Undo and restore with your saved game.
- Submitted scores display a prominent, dismissible message with the score or bust and the next player. A win opens the recap.
- The Caller reads submitted scores aloud. On iPhone, it uses short media clips so calls can play in Silent mode. The clips use Piper’s [Northern English Male voice](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_GB/northern_english_male/medium), trained on [OpenSLR 83](https://www.openslr.org/83/), and are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Player names are remembered separately on this device, prefilled for New Game, and offered as suggestions. A third player’s name is retained when playing a two-player game.
- Undo restores the previous player and score, including after a bust or win. Switching entry method clears unsubmitted input.
- The game and turn history save in localStorage after every submitted turn, Undo, and New Game. Refresh restores them. Unsubmitted entry is temporary. Clearing browser data removes the save.

## Checks

```sh
npm test
```

Tests cover turn switching, busts, exact finishes, double out, bull finishes, invalid input, Undo, and persisted-history replay.
