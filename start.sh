#!/bin/sh
set -e

cd "$(dirname "$0")"

docker compose up -d --build

echo ""
echo "Frontend: http://localhost:3000"
echo "Backend:  http://localhost:8000"
