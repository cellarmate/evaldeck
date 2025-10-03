#!/bin/bash

# EvalDeck Dashboard Startup Script

echo "🎴 Starting EvalDeck Dashboard..."
echo ""

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: Must run from evaldeck root directory"
    exit 1
fi

# Check if wizard backend is built
if [ ! -d "packages/wizard-backend/dist" ]; then
    echo "📦 Building wizard backend..."
    cd packages/wizard-backend
    pnpm build
    cd ../..
fi

# Check if wizard frontend is built
if [ ! -d "packages/wizard-frontend/dist" ]; then
    echo "📦 Building wizard frontend..."
    cd packages/wizard-frontend
    pnpm build
    cd ../..
fi

# Start the server
echo ""
echo "🚀 Launching wizard at http://localhost:3456"
echo ""
echo "Dashboard features:"
echo "  🟣 Purple dark mode UI"
echo "  📊 Pass/fail overview cards"
echo "  🔍 Scenario search and filtering"
echo "  💬 Turn-by-turn conversation view"
echo "  📥 Artifact downloads"
echo ""
echo "Press Ctrl+C to stop"
echo ""

cd packages/wizard-backend
node dist/server.js
