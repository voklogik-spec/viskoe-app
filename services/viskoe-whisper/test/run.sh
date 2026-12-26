#!/bin/sh
# Runs the Whisper service against fake PLC/AppView and checks the rules.
set -e
cd "$(dirname "$0")"
export TEST_DIR=$(mktemp -d)
node mock.mjs & MOCK=$!
echo testpw > $TEST_DIR/pw
echo welcomepw > $TEST_DIR/wpw
sleep 1
PDS_ADMIN_PASSWORD_FILE=$TEST_DIR/pw WELCOME_PASSWORD_FILE=$TEST_DIR/wpw WELCOME_HANDLE=alice.viskoe.com WELCOME_DELAY_MS=500 WELCOME_NUDGE_MS=4000 WHISPER_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))") DB_PATH=$TEST_DIR/w.db PORT=3021 PLC_URL=http://127.0.0.1:5999 APPVIEW_URL=http://127.0.0.1:5999 PUSH_TEST_HOSTS=127.0.0.1:5999 PDS_URL=http://127.0.0.1:5999 ADMIN_HANDLES=alice.viskoe.com MEMBER_POLL_MS=300 JOIN_BATCH_MS=2500 node --no-warnings ../server.mjs > $TEST_DIR/server.log & SRV=$!
sleep 1
node groups.test.mjs && node replies.test.mjs && node push.test.mjs && node members.test.mjs && node admin.test.mjs && node reports.test.mjs && node welcome.test.mjs && node business.test.mjs; STATUS=$?
kill $MOCK $SRV
exit $STATUS
