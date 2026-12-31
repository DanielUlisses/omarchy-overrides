#!/bin/bash
# Tests of the offline assistant's rules and of bin/net-check in made-up network
# failures. Runs no model and changes nothing: tests/pi/run.sh
set -uo pipefail
cd "$(dirname "$0")" || exit 1
bad=0
for t in guard answers look notes feedback; do node "$t.test.ts" || bad=1; done

wifi='wlan0:wifi:connected:Home' route='[{"gateway":"192.168.1.1","dev":"wlan0","metric":600}]'
expect() { # words in the verdict, then the made-up network as variables
  local got; got=$(env PATH="$PWD/fake:$PATH" "${@:2}" ../../bin/net-check | head -1)
  [[ $got == *"$1"* ]] || { echo "net-check: wanted \"$1\", got: $got"; bad=1; }
}
expect "works now" CARDS="$wifi" DEF="$route" OK="192.168.1.1 1.1.1.1" NAMES=1 PORTAL=full
expect "beyond the router is down" CARDS="$wifi" DEF="$route" OK="192.168.1.1"
expect "does not answer" CARDS="$wifi" DEF="$route" OK=""
expect "names (DNS) do not" CARDS="$wifi" DEF="$route" OK="192.168.1.1 9.9.9.9"
expect "login page" CARDS="$wifi" DEF="$route" OK="192.168.1.1" NAMES=1 PORTAL=portal
expect "no DHCP" CARDS="eth0:ethernet:connecting (getting IP configuration):Wired"
expect "no way out" CARDS="eth0:ethernet:connected:Wired"
expect "not connected" CARDS="wlan0:wifi:disconnected:"
((bad)) && { echo FAILED; exit 1; }
echo "all ok"
