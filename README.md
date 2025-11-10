Poem Page — scroll-triggered morphs with reversible animation and optional positioned layout

What changed
- Line breaks: You can write either \n or /n inside the text strings; both will be treated as a line break.
- Reversible animations: If the user scrolls back up, the letter changes reverse and the poem returns to the previous version.
- Positioned layout (optional): You can place words/letters anywhere using percentages so the layout scales to any screen size. No fragile fixed pixels.

How it works (two modes)
1) Inline text mode (default)
   - Define text strings in stages[].text.
   - The poem is centered and lines wrap normally.
   - Scrolling down/up morphs letters per stage.

2) Positioned layout mode (advanced, optional)
   - Define stages[].layout as an array of items you want to place.
   - Each item: { id?, text, x, y, anchor?, fontSize? }
     - id: optional stable id (string or number). Helps match items across stages.
     - text: the text of this item (use \n or /n for line breaks inside the item).
     - x, y: position in percentages of the viewport (0–100). Example: x: 50, y: 40.
     - anchor: how the token is anchored. One of: top-left, top, top-right, left, center, right, bottom-left, bottom, bottom-right. Default: center.
     - fontSize: optional (e.g., "42px"). If omitted, uses global font size.
   - Items are placed in a fixed overlay and scale nicely on any screen.
   - When you morph between stages, matching items (by id or index) animate per letter; new items fade in; removed items fade out.

Example poem-config.json (inline text mode)
{
  "settings": {
    "fontFamily": "\"Courier New\", Courier, \"Nimbus Mono L\", monospace",
    "fontSize": "42px",
    "lineHeight": 1.4,
    "staggerMs": 40,
    "fadeOutMs": 300,
    "fadeInMs": 500,
    "order": "left-to-right",
    "bufferSections": 1
  },
  "stages": [
    { "text": "o mar é preto\no céu é preto\ne eu,\nquase preto" },
    { "text": "o mar é vento\no céu é vento\ne eu,\nquase vento" },
    { "text": "o mar é tempo\no céu é tempo\ne eu,\nquase tempo" },
    { "text": "o mar é dentro\no céu é dentro\ne eu,\nquase dentro" }
  ]
}

Example poem-config.json (positioned layout mode)
{
  "settings": {
    "fontFamily": "\"Courier New\", Courier, \"Nimbus Mono L\", monospace",
    "fontSize": "42px",
    "staggerMs": 50,
    "fadeOutMs": 250,
    "fadeInMs": 500,
    "order": "left-to-right",
    "bufferSections": 1
  },
  "stages": [
    { "layout": [
      { "id": "a", "text": "o mar", "x": 30, "y": 40, "anchor": "center" },
      { "id": "b", "text": "é preto", "x": 70, "y": 40, "anchor": "center" },
      { "id": "c", "text": "e eu,\nquase", "x": 50, "y": 65, "anchor": "top", "fontSize": "36px" }
    ]},
    { "layout": [
      { "id": "a", "text": "o mar", "x": 30, "y": 40 },
      { "id": "b", "text": "é vento", "x": 70, "y": 40 },
      { "id": "c", "text": "e eu,\nquase", "x": 50, "y": 65, "anchor": "top", "fontSize": "36px" }
    ]},
    { "layout": [
      { "id": "a", "text": "o mar", "x": 30, "y": 40 },
      { "id": "b", "text": "é tempo", "x": 70, "y": 40 },
      { "id": "c", "text": "e eu,\nquase", "x": 50, "y": 65, "anchor": "top", "fontSize": "36px" }
    ]}
  ]
}

Notes
- Reversibility: When you scroll back to a previous stage, the animation plays in reverse (order is flipped for left-to-right / right-to-left; random remains random).
- Responsiveness: Positions use percentages (x/y as % of viewport). Anchors prevent overlap and keep items stable across screen sizes.
- If you don’t need positioned layout, just use stages[].text.
- If you use layout mode, try to keep stable ids for items you want to morph across stages.

Run locally
- In Terminal: cd /Users/chamac/mimidia/onirica/lemurias/poem-page
- python3 -m http.server 8000
- Open http://localhost:8000/ in your browser.