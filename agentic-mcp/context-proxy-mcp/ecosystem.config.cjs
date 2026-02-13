module.exports = {
  apps: [
    {
      name: 'postgres',
      script: 'npm',
      args: 'run start -- --config ./postgres.json',
    },
    {
      name: 'ckb',
      script: 'npm',
      args: 'run start -- --config ./ckb.json',
    },
    {
      name: 'claude-context',
      script: 'npm',
      args: 'run start -- --config ./claude-context.json',
    },
  ],
};
