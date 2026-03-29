# tradingview-mcp

Python MCP server proxy for the published `tradingview-scraper` package.

## What it exposes

- `get_symbol_ideas`
- `get_symbol_indicators`
- `get_symbol_news_headlines`
- `get_news_story_content`
- `get_symbol_overview`
- `get_symbol_fundamentals`
- `compare_symbol_fundamentals`
- `get_market_movers`
- `screen_market`
- `find_symbol_markets`
- `get_market_top_stocks`
- `get_earnings_calendar`
- `get_dividends_calendar`
- `get_symbol_minds`

All wrappers instantiate scraper classes with `export_result=False`, so MCP calls do not write files.

## Requirements

- Python 3.10+
- Optional cookie in environment when needed by TradingView:
  - `TRADINGVIEW_COOKIE`

## Install

```bash
cd agentic-development/agentic-mcp/tradingview-mcp
uv sync
```

## Run

Streamable HTTP (default):

```bash
uv run tradingview-mcp --transport streamable-http --host 127.0.0.1 --port 8012
```

Stdio:

```bash
uv run tradingview-mcp --transport stdio
```

## Symbol input normalization

Tools that operate on symbols accept either:

- `symbol="NASDAQ:AAPL"`
- or `exchange="NASDAQ", symbol="AAPL"`

If both are provided and disagree, the tool returns an error.

`get_symbol_ideas` is symbol-only (no exchange-aware filtering in upstream scraper). Pass only unqualified symbols like `AAPL`.

`get_symbol_indicators` requires an exchange. Use either `symbol="NASDAQ:AAPL"` or `exchange="NASDAQ", symbol="AAPL"`.

## Request bounds

To protect scraper load, v1 tools enforce hard caps on user-controlled pagination/count inputs:

- `get_symbol_ideas`: `start_page` and `end_page` must be between `1` and `20` (`start_page <= end_page`)
- `get_market_movers`: `limit` between `1` and `200`
- `screen_market`: `limit` between `1` and `200`
- `find_symbol_markets`: `limit` between `1` and `200`
- `get_market_top_stocks`: `limit` between `1` and `200`
- `get_symbol_minds`: `limit` between `1` and `200`
