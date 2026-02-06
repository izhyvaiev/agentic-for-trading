#!/bin/bash

# Kibana Elastic MCP Server - Quick Start Script

set -e

echo "🚀 Starting Kibana Elastic MCP Server..."
echo ""

# Check if .env exists
if [ ! -f .env ]; then
    echo "❌ Error: .env file not found!"
    echo "Please copy .env.example to .env and configure your Kibana credentials:"
    echo ""
    echo "  cp .env.example .env"
    echo "  # Edit .env with your credentials"
    echo ""
    exit 1
fi

# Check if node_modules exists
if [ ! -d node_modules ]; then
    echo "📦 Installing dependencies..."
    npm install
fi

# Check if build directory exists
if [ ! -d build ]; then
    echo "🔨 Building TypeScript..."
    npm run build
fi

echo "✅ Starting server..."
echo ""
npm start