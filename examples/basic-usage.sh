#!/usr/bin/env bash
set -euo pipefail

# Basic ReadyDays CLI usage example
# Authenticate once first: readydays auth:login (requires MCP enabled in Settings -> Privacy)

echo "1. Checking OAuth 2.1 authentication..."
readydays auth:status

echo ""
echo "2. Loading business context (timezone, todayLocal, locations, role, scopes)..."
CONTEXT_JSON="$(readydays context)"
echo "$CONTEXT_JSON"
TODAY_LOCAL="$(echo "$CONTEXT_JSON" | jq -r '.todayLocal')"

echo ""
echo "3. Listing services and professionals..."
SERVICES_JSON="$(readydays services:list)"
echo "$SERVICES_JSON"
readydays professionals:list

SERVICE_ID="$(echo "$SERVICES_JSON" | jq -r '.[0].id // empty')"
if [ -n "$SERVICE_ID" ]; then
  echo ""
  echo "4. Checking available appointment slots for $SERVICE_ID on $TODAY_LOCAL..."
  readydays appointments:slots \
    --service-id "$SERVICE_ID" \
    --professional-id any \
    --date "$TODAY_LOCAL"
fi

echo ""
echo "5. Listing upcoming appointments..."
readydays appointments:list --limit 10
