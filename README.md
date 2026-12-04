# 分岐図

GitHub のコミットとブランチの分岐図をスマホで見るページ。clone は不要。

## トークン

GitHub の Settings → Developer settings → Fine-grained tokens で発行する。
権限は対象リポジトリの Contents を Read-only にする。

トークンはブラウザ内に保存し、`api.github.com` 以外には送らない。
ただし GitHub Pages は同じ持ち主の全ページで保存領域を共有するため、
同じ持ち主の別のページに置いたスクリプトからも読める。

## テスト

    node --test
