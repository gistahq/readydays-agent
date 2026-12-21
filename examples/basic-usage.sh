#!/usr/bin/env bash
set -euo pipefail

# Basic ReadyDays CLI usage example
# Requires: export READYDAYS_API_KEY="your_api_key" (or `readydays auth:login`)

echo "Checking ReadyDays authentication..."
readydays auth:status

echo ""
echo "1. Listing active services..."
SERVICES_JSON="$(readydays services:list --active)"
echo "$SERVICES_JSON"

SERVICE_ID="$(echo "$SERVICES_JSON" | jq -r 'if type == "array" then .[0].id else .data[0].id end')"
if [ -z "$SERVICE_ID" ] || [ "$SERVICE_ID" = "null" ]; then
  echo "No active services found. Create one first with: readydays services:create --name \"Haircut\" --duration 30"
  exit 0
fi

TARGET_DATE="$(date -u +%Y-%m-%d)"
echo ""
echo "2. Checking availability for service $SERVICE_ID on $TARGET_DATE..."
readydays availability:slots --service-id "$SERVICE_ID" --date "$TARGET_DATE"

echo ""
echo "3. Listing upcoming bookings..."
readydays bookings:list --from "$TARGET_DATE" --limit 10
