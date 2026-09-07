#!/bin/sh
set -e

python scripts/bootstrap_auth.py

exec "$@"
