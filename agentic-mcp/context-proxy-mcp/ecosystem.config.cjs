module.exports = {
  apps: [
    {
      name: 'postgres',
      script: 'npm',
      args: 'run start -- --config ./configs/postgres.json',
    },
    {
      name: 'claude-context',
      script: 'npm',
      args: 'run start -- --config ./configs/claude-context.json',
    },
    {
      name: 'kibana',
      script: 'npm',
      args: 'run start -- --config ./configs/kibana.json',
    },
    {
      name: 'atlassian-mcp',
      script: 'npm',
      args: 'run start -- --config ./configs/atlassian.json',
    },
    {
      name: 'figma-mcp',
      script: 'npm',
      args: 'run start -- --config ./configs/figma.json',
    },
  ],
};
