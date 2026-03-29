import argparse
import json
import logging

from apps.mcp_server.main import create_mcp_application
from apps.mcp_server import sse_server
from packages.investor_agent_lib.tools import yfinance_tools


logging.basicConfig(
    level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


def get_ticker_news_tool(ticker: str) -> str:
    news = yfinance_tools.yfinance_service.get_ticker_news(ticker)

    if news is None or len(news) == 0:
        logger.info("get_ticker_news_tool returned no items for %s", ticker)
        return f"No news found for {ticker}"

    logger.info("get_ticker_news_tool normalized %s items for %s", len(news), ticker)
    return json.dumps(news, ensure_ascii=False)


def main() -> None:
    yfinance_tools.get_ticker_news_tool = get_ticker_news_tool
    mcp_app = create_mcp_application()

    parser = argparse.ArgumentParser(description="Run the Finance Tools MCP server.")
    parser.add_argument(
        "--transport",
        type=str,
        choices=["stdio", "sse", "streamable-http"],
        default="stdio",
    )
    args = parser.parse_args()

    if args.transport == "sse":
        sse_server.run_sse_server(mcp_app)
    else:
        mcp_app.run(transport=args.transport)


if __name__ == "__main__":
    main()
