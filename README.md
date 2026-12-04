# 個サル週末ボード

江坂から車で30分以内の5施設（e-Spark・フットサルヨコタ・Sportivo吹田・NYFC豊中・ノア茨木）の、土日の個サルの予定と予約人数を一覧にするページです。

## しくみ
- `scrape.mjs`：各施設の予約ページを読み、土日の予定を `docs/data.json` に保存します
- `.github/workflows/update.yml`：GitHub Actions が、朝6時〜夜23時に1時間ごと `scrape.mjs` を動かします
- `docs/index.html`：GitHub Pages で公開する表示ページです

## 今すぐ更新したいとき
ページの「今すぐ更新」→ GitHub の「Run workflow」を押します。1〜2分で新しくなります。

## パソコンで試すとき
```
node scrape.mjs
```
