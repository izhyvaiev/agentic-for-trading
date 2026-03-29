from __future__ import annotations

import argparse


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the TradingView MCP server.")
    parser.add_argument(
        "--transport",
        type=str,
        choices=["stdio", "sse", "streamable-http", "http"],
        default="streamable-http",
        help="MCP transport. Use streamable-http for remote HTTP clients.",
    )
    parser.add_argument("--host", type=str, default="127.0.0.1", help="Host to bind for HTTP")
    parser.add_argument("--port", type=int, default=8000, help="Port to bind for HTTP")
    args = parser.parse_args()

    from tradingview_mcp.server import create_server

    mcp = create_server(host=args.host, port=args.port)
    resolved_transport = "streamable-http" if args.transport == "http" else args.transport

    mcp.run(transport=resolved_transport)


if __name__ == "__main__":
    main()
