from __future__ import annotations

from dataclasses import dataclass
from typing import Any
from urllib.parse import urlparse

from mcp.server.fastmcp import FastMCP
from tradingview_scraper.symbols.cal import CalendarScraper
from tradingview_scraper.symbols.fundamental_graphs import FundamentalGraphs
from tradingview_scraper.symbols.ideas import Ideas
from tradingview_scraper.symbols.market_movers import MarketMovers
from tradingview_scraper.symbols.markets import Markets
from tradingview_scraper.symbols.minds import Minds
from tradingview_scraper.symbols.news import NewsScraper
from tradingview_scraper.symbols.overview import Overview
from tradingview_scraper.symbols.screener import Screener
from tradingview_scraper.symbols.symbol_markets import SymbolMarkets
from tradingview_scraper.symbols.technicals import Indicators

MAX_PAGE = 20
MAX_LIMIT = 200


@dataclass(frozen=True)
class SymbolParts:
    exchange: str | None
    symbol: str
    full_symbol: str


def _clean_symbol(symbol: str) -> str:
    normalized = symbol.strip().upper()
    if not normalized:
        raise ValueError("symbol must be a non-empty string")
    return normalized


def _normalize_symbol(symbol: str, exchange: str | None = None) -> SymbolParts:
    normalized_symbol = _clean_symbol(symbol)
    normalized_exchange = exchange.strip().upper() if exchange else None

    if ":" in normalized_symbol:
        parsed_exchange, parsed_symbol = normalized_symbol.split(":", maxsplit=1)
        if normalized_exchange and parsed_exchange != normalized_exchange:
            raise ValueError(
                "symbol exchange prefix does not match exchange argument "
                f"({parsed_exchange} != {normalized_exchange})"
            )
        return SymbolParts(
            exchange=parsed_exchange,
            symbol=parsed_symbol,
            full_symbol=f"{parsed_exchange}:{parsed_symbol}",
        )

    if normalized_exchange:
        return SymbolParts(
            exchange=normalized_exchange,
            symbol=normalized_symbol,
            full_symbol=f"{normalized_exchange}:{normalized_symbol}",
        )

    return SymbolParts(exchange=None, symbol=normalized_symbol, full_symbol=normalized_symbol)


def _require_exchange(parts: SymbolParts) -> str:
    if not parts.exchange:
        raise ValueError(
            "exchange is required. Pass exchange=<EXCHANGE> or symbol in EXCHANGE:SYMBOL format."
        )
    return parts.exchange


def _normalize_story_path(story_path_or_url: str) -> str:
    story = story_path_or_url.strip()
    if not story:
        raise ValueError("story_path_or_url must be a non-empty string")

    if story.startswith("/"):
        return story

    parsed = urlparse(story)
    if parsed.scheme in {"http", "https"} and parsed.netloc:
        return parsed.path

    return f"/{story}"


def _raise_on_failed_status(result: Any) -> Any:
    if isinstance(result, dict) and result.get("status") == "failed":
        raise RuntimeError(str(result.get("error", "unknown tradingview-scraper error")))
    return result


def _unwrap_data(result: Any) -> Any:
    normalized = _raise_on_failed_status(result)
    if isinstance(normalized, dict) and normalized.get("status") == "success":
        return normalized.get("data", normalized)
    return normalized


def _validate_page_range(start_page: int, end_page: int) -> tuple[int, int]:
    if start_page < 1 or end_page < 1:
        raise ValueError("start_page and end_page must be >= 1")
    if start_page > end_page:
        raise ValueError("start_page must be <= end_page")
    if start_page > MAX_PAGE or end_page > MAX_PAGE:
        raise ValueError(f"start_page and end_page must be <= {MAX_PAGE}")
    return start_page, end_page


def _validate_limit(limit: int) -> int:
    if limit < 1:
        raise ValueError("limit must be >= 1")
    if limit > MAX_LIMIT:
        raise ValueError(f"limit must be <= {MAX_LIMIT}")
    return limit


def create_server(host: str = "127.0.0.1", port: int = 8000) -> FastMCP:
    mcp = FastMCP(name="tradingview-mcp", host=host, port=port)

    ideas = Ideas(export_result=False)
    indicators = Indicators(export_result=False)
    news = NewsScraper(export_result=False)
    overview = Overview(export_result=False)
    fundamentals = FundamentalGraphs(export_result=False)
    market_movers = MarketMovers(export_result=False)
    screener = Screener(export_result=False)
    symbol_markets = SymbolMarkets(export_result=False)
    markets = Markets(export_result=False)
    calendar = CalendarScraper(export_result=False)
    minds = Minds(export_result=False)

    @mcp.tool()
    def get_symbol_ideas(
        symbol: str,
        exchange: str | None = None,
        start_page: int = 1,
        end_page: int = 1,
        sort: str = "popular",
    ) -> dict[str, Any]:
        symbol_parts = _normalize_symbol(symbol=symbol, exchange=exchange)
        if symbol_parts.exchange:
            raise ValueError(
                "get_symbol_ideas supports symbol-only lookup. "
                "Pass an unqualified symbol and omit exchange."
            )
        validated_start_page, validated_end_page = _validate_page_range(
            start_page=start_page,
            end_page=end_page,
        )
        data = ideas.scrape(
            symbol=symbol_parts.symbol,
            startPage=validated_start_page,
            endPage=validated_end_page,
            sort=sort,
        )
        return {"ok": True, "symbol": symbol_parts.symbol, "data": data}

    @mcp.tool()
    def get_symbol_indicators(
        symbol: str,
        exchange: str | None = None,
        timeframe: str = "1d",
        indicators_list: list[str] | None = None,
        all_indicators: bool = False,
    ) -> dict[str, Any]:
        symbol_parts = _normalize_symbol(symbol=symbol, exchange=exchange)
        resolved_exchange = _require_exchange(symbol_parts)
        use_all = all_indicators or not indicators_list

        result = indicators.scrape(
            exchange=resolved_exchange,
            symbol=symbol_parts.symbol,
            timeframe=timeframe,
            indicators=indicators_list,
            allIndicators=use_all,
        )
        data = _unwrap_data(result)
        return {
            "ok": True,
            "symbol": f"{resolved_exchange}:{symbol_parts.symbol}",
            "data": data,
        }

    @mcp.tool()
    def get_symbol_news_headlines(
        symbol: str,
        exchange: str | None = None,
        provider: str | None = None,
        area: str | None = None,
        sort: str = "latest",
        section: str = "all",
        language: str = "en",
    ) -> dict[str, Any]:
        symbol_parts = _normalize_symbol(symbol=symbol, exchange=exchange)
        resolved_exchange = _require_exchange(symbol_parts)
        data = news.scrape_headlines(
            symbol=symbol_parts.symbol,
            exchange=resolved_exchange,
            provider=provider,
            area=area,
            sort=sort,
            section=section,
            language=language,
        )
        return {
            "ok": True,
            "symbol": f"{resolved_exchange}:{symbol_parts.symbol}",
            "data": data,
        }

    @mcp.tool()
    def get_news_story_content(story_path_or_url: str) -> dict[str, Any]:
        story_path = _normalize_story_path(story_path_or_url)
        data = news.scrape_news_content(story_path=story_path)
        return {"ok": True, "story_path": story_path, "data": data}

    @mcp.tool()
    def get_symbol_overview(
        symbol: str,
        exchange: str | None = None,
        fields: list[str] | None = None,
    ) -> dict[str, Any]:
        symbol_parts = _normalize_symbol(symbol=symbol, exchange=exchange)
        result = overview.get_symbol_overview(symbol=symbol_parts.full_symbol, fields=fields)
        data = _unwrap_data(result)
        return {"ok": True, "symbol": symbol_parts.full_symbol, "data": data}

    @mcp.tool()
    def get_symbol_fundamentals(
        symbol: str,
        exchange: str | None = None,
        fields: list[str] | None = None,
    ) -> dict[str, Any]:
        symbol_parts = _normalize_symbol(symbol=symbol, exchange=exchange)
        result = fundamentals.get_fundamentals(symbol=symbol_parts.full_symbol, fields=fields)
        data = _unwrap_data(result)
        return {"ok": True, "symbol": symbol_parts.full_symbol, "data": data}

    @mcp.tool()
    def compare_symbol_fundamentals(
        symbols: list[str],
        fields: list[str] | None = None,
    ) -> dict[str, Any]:
        normalized_symbols = [_normalize_symbol(item).full_symbol for item in symbols]
        result = fundamentals.compare_fundamentals(symbols=normalized_symbols, fields=fields)
        normalized = _raise_on_failed_status(result)
        return {
            "ok": True,
            "symbols": normalized_symbols,
            "data": normalized.get("data", []),
            "comparison": normalized.get("comparison", {}),
        }

    @mcp.tool()
    def get_market_movers(
        market: str = "stocks-usa",
        category: str = "gainers",
        fields: list[str] | None = None,
        limit: int = 50,
    ) -> dict[str, Any]:
        validated_limit = _validate_limit(limit)
        result = market_movers.scrape(
            market=market,
            category=category,
            fields=fields,
            limit=validated_limit,
        )
        normalized = _raise_on_failed_status(result)
        return {
            "ok": True,
            "market": market,
            "category": category,
            "total": normalized.get("total", 0),
            "data": normalized.get("data", []),
        }

    @mcp.tool()
    def screen_market(
        market: str = "america",
        filters: list[dict[str, Any]] | None = None,
        columns: list[str] | None = None,
        sort_by: str | None = None,
        sort_order: str = "desc",
        limit: int = 50,
    ) -> dict[str, Any]:
        validated_limit = _validate_limit(limit)
        result = screener.screen(
            market=market,
            filters=filters,
            columns=columns,
            sort_by=sort_by,
            sort_order=sort_order,
            limit=validated_limit,
        )
        normalized = _raise_on_failed_status(result)
        return {
            "ok": True,
            "market": market,
            "total": normalized.get("total", 0),
            "total_count": normalized.get("totalCount", normalized.get("total", 0)),
            "data": normalized.get("data", []),
        }

    @mcp.tool()
    def find_symbol_markets(
        symbol: str,
        scanner: str = "global",
        columns: list[str] | None = None,
        limit: int = 150,
    ) -> dict[str, Any]:
        symbol_parts = _normalize_symbol(symbol)
        validated_limit = _validate_limit(limit)
        result = symbol_markets.scrape(
            symbol=symbol_parts.symbol,
            scanner=scanner,
            columns=columns,
            limit=validated_limit,
        )
        normalized = _raise_on_failed_status(result)
        return {
            "ok": True,
            "symbol": symbol_parts.symbol,
            "scanner": scanner,
            "total": normalized.get("total", 0),
            "total_count": normalized.get("totalCount", normalized.get("total", 0)),
            "data": normalized.get("data", []),
        }

    @mcp.tool()
    def get_market_top_stocks(
        market: str = "america",
        by: str = "market_cap",
        columns: list[str] | None = None,
        limit: int = 50,
    ) -> dict[str, Any]:
        validated_limit = _validate_limit(limit)
        result = markets.get_top_stocks(
            market=market,
            by=by,
            columns=columns,
            limit=validated_limit,
        )
        normalized = _raise_on_failed_status(result)
        return {
            "ok": True,
            "market": market,
            "sorted_by": by,
            "total": normalized.get("total", 0),
            "total_count": normalized.get("totalCount", normalized.get("total", 0)),
            "data": normalized.get("data", []),
        }

    @mcp.tool()
    def get_earnings_calendar(
        timestamp_from: int | None = None,
        timestamp_to: int | None = None,
        markets: list[str] | None = None,
        values: list[str] | None = None,
    ) -> dict[str, Any]:
        data = calendar.scrape_earnings(
            timestamp_from=timestamp_from,
            timestamp_to=timestamp_to,
            markets=markets,
            values=values,
        )
        return {"ok": True, "total": len(data), "data": data}

    @mcp.tool()
    def get_dividends_calendar(
        timestamp_from: int | None = None,
        timestamp_to: int | None = None,
        markets: list[str] | None = None,
        values: list[str] | None = None,
    ) -> dict[str, Any]:
        data = calendar.scrape_dividends(
            timestamp_from=timestamp_from,
            timestamp_to=timestamp_to,
            markets=markets,
            values=values,
        )
        return {"ok": True, "total": len(data), "data": data}

    @mcp.tool()
    def get_symbol_minds(
        symbol: str,
        exchange: str | None = None,
        sort: str = "recent",
        limit: int = 50,
    ) -> dict[str, Any]:
        symbol_parts = _normalize_symbol(symbol=symbol, exchange=exchange)
        validated_limit = _validate_limit(limit)
        result = minds.get_minds(symbol=symbol_parts.full_symbol, sort=sort, limit=validated_limit)
        normalized = _raise_on_failed_status(result)
        return {
            "ok": True,
            "symbol": symbol_parts.full_symbol,
            "total": normalized.get("total", 0),
            "symbol_info": normalized.get("symbol_info", {}),
            "next_cursor": normalized.get("next_cursor", ""),
            "data": normalized.get("data", []),
        }

    return mcp
