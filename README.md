# NFT Gridmaker

Simple browser-based NFT Gridmaker with:

- Grid width and height controls (tile counts)
- Output resolution controls capped at `14400 x 14400` pixels
- Multiple-wallet paste/import
- NFT selection
- NFT search plus quick selection actions
- Per-tile fit mode (`Fit by width` or `Fit by height`)
- Bulk tile actions (auto-fill, clear, fit-all width/height)
- PNG export
- Mobile dock with always-visible **Render** and **Download** buttons

## Run locally

### Step 1: Open terminal in project folder

Run this in any terminal:

```bash
cd /workspace
```

### Step 2: Start a local static server in the same folder

Use Python (already available on most systems):

```bash
python3 -m http.server 8080
```

### Step 3: Open the app in browser

Navigate to:

```text
http://localhost:8080
```

### Step 4: Use the app

1. Paste one or more wallet addresses.
2. Click **Load NFTs**.
3. Select NFTs in the gallery.
4. Adjust grid width/height and output width/height.
5. Set each tile's NFT and fit mode.
6. Click **Render Grid**.
7. Click **Download PNG**.

### Mobile quick usage tips

1. Use **Search loaded NFTs** to quickly find items.
2. Use **Select all loaded** then **Auto-fill tiles** for one-tap setup.
3. Use **All fit width** or **All fit height** before fine-tuning individual tiles.
4. On phones, use the bottom dock for fast **Render Grid** / **Download PNG** actions.
