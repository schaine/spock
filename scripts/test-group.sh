#!/usr/bin/env bash
# Prints the test files of one group, so several machines can share the data
# tests. Usage: scripts/test-group.sh <group> <groups>, such as 1 3.
# Every *_test.ts file lands in exactly one group, new ones included. Files are
# shared out by the nights they run plus their tests, close to the time they
# take, the heaviest first, each to the lightest group so far.
set -euo pipefail
cd "$(dirname "$0")/.."
export LC_ALL=C

group="${1:?Usage: scripts/test-group.sh <group> <groups>}"
groups="${2:?Usage: scripts/test-group.sh <group> <groups>}"
if ! [[ "$group" =~ ^[1-9][0-9]*$ && "$groups" =~ ^[1-9][0-9]*$ ]] || [ "$group" -gt "$groups" ]; then
  echo "No group $group of $groups." >&2
  exit 1
fi

find supabase/functions/tests -name '*_test.ts' | sort | while read -r file; do
  weight=$(awk '/await run(Night|Problem)|Deno\.test/ { n++ } END { print n + 0 }' "$file")
  echo "$weight $file"
done | sort -k1,1nr -k2 | awk -v group="$group" -v groups="$groups" '
  {
    lightest = 1
    for (i = 2; i <= groups; i++) if (total[i] + 0 < total[lightest] + 0) lightest = i
    total[lightest] += $1
    if (lightest == group) print $2
  }'
