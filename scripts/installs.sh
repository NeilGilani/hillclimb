#!/usr/bin/env bash
# How many people are installing startup-site-design.
# Three sources. None is complete on its own, so read them together.
#   ./scripts/installs.sh
# Needs curl and python3. The GitHub part needs the gh CLI signed in as the repo owner.
set -u

REPO="NeilGilani/hillclimb"
SKILL="startup-site-design"
SITE="https://startup-site-design.pages.dev"

echo "1. Installs through the skills CLI (skills.sh, all time)"
echo "   Counted when someone runs: npx skills add $REPO --skill $SKILL"
echo "   Misses anyone who turned the CLI's telemetry off."
label=$(curl -fsSL -m 20 "https://skills.sh/b/$REPO" 2>/dev/null | grep -o 'aria-label="[^"]*"' | head -1 | sed 's/^aria-label="//; s/"$//')
case "$label" in
  ""|*"not found"*) echo "   installs: not listed yet (it appears after the first counted install)" ;;
  *) echo "   installs: ${label#*: }" ;;
esac
echo "   page: https://skills.sh/$REPO/$SKILL"
echo

echo "2. Copies of the command from the landing page (all time)"
echo "   Counted when someone presses Copy on $SITE"
curl -fsS -m 20 "$SITE/api/stats" 2>/dev/null | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    print("   could not read the counter"); sys.exit()
print("   people: %d   presses: %d" % (d.get("people", 0), d.get("clicks", 0)))
agents = d.get("by_agent", {})
if agents:
    print("   by agent: " + ", ".join("%s %d" % kv for kv in sorted(agents.items(), key=lambda kv: -kv[1])))
days = sorted(d.get("by_day", {}).items())[-14:]
for day, n in days:
    print("   %s  people %d  presses %d" % (day, n.get("people", 0), n.get("clicks", 0)))
'
echo

echo "3. GitHub (last 14 days only; GitHub keeps no longer history)"
if command -v gh >/dev/null 2>&1; then
  gh api "repos/$REPO/traffic/clones" -q '"   clones: \(.count) by \(.uniques) people (includes installs, and anyone else who cloned)"' 2>/dev/null || echo "   clones: not available (gh must be signed in as the owner)"
  gh api "repos/$REPO/traffic/views" -q '"   repo page views: \(.count) by \(.uniques) people"' 2>/dev/null
  gh api "repos/$REPO" -q '"   stars: \(.stargazers_count)   forks: \(.forks_count)"' 2>/dev/null
else
  echo "   gh is not installed"
fi
