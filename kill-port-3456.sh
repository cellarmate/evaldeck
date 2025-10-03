#!/bin/bash

# Script to kill processes on port 3456

PORT=3456

echo "Looking for processes on port $PORT..."

# Find process IDs using the port
PIDS=$(lsof -ti:$PORT)

if [ -z "$PIDS" ]; then
  echo "No processes found on port $PORT"
  exit 0
fi

echo "Found processes: $PIDS"
echo "Killing processes..."

# Kill the processes
kill -9 $PIDS 2>/dev/null

if [ $? -eq 0 ]; then
  echo "✓ Successfully killed processes on port $PORT"
else
  echo "✗ Failed to kill some processes (they may have already exited)"
fi
