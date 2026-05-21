#!/bin/bash
# Finance-SAHAYAK · Create PostgreSQL Database
# Run this once before init_db.py

set -e

DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5434}"
DB_NAME="${DB_NAME:-finance_sahayak}"
DB_USER="${DB_USER:-finance_user}"
DB_PASSWORD="${DB_PASSWORD:-finance_pass}"

echo "======================================================"
echo "  Finance-SAHAYAK · PostgreSQL Setup"
echo "  Host: $DB_HOST:$DB_PORT"
echo "  DB:   $DB_NAME"
echo "  User: $DB_USER"
echo "======================================================"

# Create user if not exists
echo "Creating DB user '$DB_USER'..."
psql -h "$DB_HOST" -p "$DB_PORT" -U postgres -tc \
  "SELECT 1 FROM pg_user WHERE usename='$DB_USER'" | grep -q 1 || \
  psql -h "$DB_HOST" -p "$DB_PORT" -U postgres -c \
  "CREATE USER $DB_USER WITH PASSWORD '$DB_PASSWORD';"

# Create database
echo "Creating database '$DB_NAME'..."
psql -h "$DB_HOST" -p "$DB_PORT" -U postgres -tc \
  "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1 || \
  psql -h "$DB_HOST" -p "$DB_PORT" -U postgres -c \
  "CREATE DATABASE $DB_NAME OWNER $DB_USER;"

# Grant privileges
psql -h "$DB_HOST" -p "$DB_PORT" -U postgres -c \
  "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;"

echo ""
echo "✓ Database ready!"
echo ""
echo "Next steps:"
echo "  1. Copy .env.example to .env and verify settings"
echo "  2. python scripts/init_db.py   # seed sample data"
echo "  3. uvicorn main:app --reload --port 8000"
