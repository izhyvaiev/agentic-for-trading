module.exports = {
  apps: [
    {
      name: 'sqlite',
      script: 'npm',
      args: 'run start -- --config ./configs/sqlite.json',
    },
    {
      name: 'claude-context',
      script: 'npm',
      args: 'run start -- --config ./configs/claude-context.json',
    },
    {
      name: 'finance-tools',
      script: 'npm',
      args: 'run start -- --config ./configs/finance-tools.json',
    },
    {
      name: 'google-news',
      script: 'npm',
      args: 'run start -- --config ./configs/google-news.json',
    },
    {
      name: 'trading212',
      script: 'npm',
      args: 'run start -- --config ./configs/trading212.json',
    },
    {
      name: 'rss',
      script: 'npm',
      args: 'run start -- --config ./configs/rss.json',
    },
    {
      name: 'newsapi',
      script: 'npm',
      args: 'run start -- --config ./configs/newsapi.json',
    },
    {
      name: 'tradingview',
      script: '../scripts/run-tradingview-mcp.sh',
      args: ''
    },
  ],
};
