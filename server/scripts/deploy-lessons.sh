#!/usr/bin/env bash
# Deploys the lesson-booking update (admin API + new-booking email) to the
# EC2 server, and proves an email actually arrives.
#
# Run from the repository root:
#   bash server/scripts/deploy-lessons.sh
#
# It asks for the Resend API key (typed, not shown) and, for school email
# checks, the sender on your Resend-verified domain. Secrets are never put
# on a command line or printed; they travel in a 600-mode file that is
# deleted on the server right after use.
set -euo pipefail

HOST=ubuntu@ec2-13-54-221-243.ap-southeast-2.compute.amazonaws.com
KEY=ClariBuddy.pem
APP=/opt/claribuddy/current
NOTIFY=rchoi20299@gmail.com
API=https://13.54.221.243
COMPOSE="sudo docker compose -p claribuddy -f compose.yaml -f compose.ip.yaml"

cd "$(dirname "$0")/../.."
[ -f "$KEY" ] || { echo "Run this from the repository root (where $KEY is)."; exit 1; }
[ -f server/.admin_token ] || { echo "server/.admin_token is missing."; exit 1; }
ADMIN_TOKEN=$(cat server/.admin_token)

echo "1/4  Resend API key"
printf "     Paste the key that starts with re_ (input hidden): "
read -rs RESEND_KEY; echo
[[ "$RESEND_KEY" == re_* ]] || { echo "     That doesn't look like a Resend key."; exit 1; }

echo "     Sending a test email to $NOTIFY ..."
BODY=$(printf '{"from":"ClariBuddy <onboarding@resend.dev>","to":["%s"],"subject":"[ClariBuddy] 테스트 메일","text":"레슨 신청 메일 설정 테스트입니다. 이 메일이 보이면 키가 정상입니다."}' "$NOTIFY")
CODE=$(curl -s -o /tmp/resend-check.$$ -w '%{http_code}' https://api.resend.com/emails \
  -H "Authorization: Bearer $RESEND_KEY" -H 'Content-Type: application/json' -d "$BODY")
if [ "$CODE" != 200 ]; then
  echo "     Resend refused it (HTTP $CODE): $(cat /tmp/resend-check.$$)"
  echo "     On the free plan, Resend only sends to the address you signed up with."
  echo "     Sign up at resend.com with $NOTIFY, make a new key, and run this again."
  rm -f /tmp/resend-check.$$; exit 1
fi
rm -f /tmp/resend-check.$$
echo "     Sent. Check $NOTIFY (and the spam folder)."

printf "     Admin account for the app. ID [admin]: "
read -r ADMIN_USER; ADMIN_USER=${ADMIN_USER:-admin}
printf "     Admin password, at least 10 characters (input hidden): "
read -rs ADMIN_PASSWORD; echo
[ ${#ADMIN_PASSWORD} -ge 10 ] || { echo "     Use at least 10 characters."; exit 1; }

printf "     School codes are sent from your own domain, verified at resend.com/domains.\n"
printf "     Sender, like ClariBuddy <noreply@yourdomain.com> (Enter to skip): "
read -r MAIL_FROM
if [ -n "$MAIL_FROM" ] && [[ "$MAIL_FROM" == *@resend.dev* ]]; then
  echo "     onboarding@resend.dev only reaches your own inbox, not students. Use your domain."; exit 1
fi

echo "2/4  Uploading the server code"
STAMP=$(date +%Y%m%d-%H%M%S)
TAR=$(mktemp -t claribuddy-src); SECRETS=$(mktemp -t claribuddy-env); chmod 600 "$SECRETS"
trap 'rm -f "$TAR" "$SECRETS"' EXIT
tar -czf "$TAR" -C server src scripts package.json package-lock.json
printf 'ADMIN_TOKEN=%s\nRESEND_API_KEY=%s\nLESSON_NOTIFY_EMAIL=%s\nADMIN_USER=%s\nADMIN_PASSWORD=%s\n' \
  "$ADMIN_TOKEN" "$RESEND_KEY" "$NOTIFY" "$ADMIN_USER" "$ADMIN_PASSWORD" > "$SECRETS"
[ -n "$MAIL_FROM" ] && printf 'MAIL_FROM=%s\n' "$MAIL_FROM" >> "$SECRETS"
scp -q -i "$KEY" "$TAR" "$HOST:/tmp/claribuddy-src.tgz"
scp -q -i "$KEY" "$SECRETS" "$HOST:/tmp/claribuddy-lessons.env"

echo "3/4  Installing on the server and rebuilding (a few minutes)"
ssh -i "$KEY" "$HOST" "STAMP=$STAMP APP=$APP bash -s" <<'REMOTE'
set -euo pipefail
cd "$APP"
# Keep the code being replaced, so it can be put back.
sudo mkdir -p /opt/claribuddy/backups/code-$STAMP
sudo cp -a src scripts package.json package-lock.json /opt/claribuddy/backups/code-$STAMP/
sudo tar -xzf /tmp/claribuddy-src.tgz -C "$APP"
# The .env that compose reads (often a link to /opt/claribuddy/.env).
if [ -e .env ]; then ENVF=$(readlink -f .env); else ENVF=/opt/claribuddy/.env; sudo ln -s "$ENVF" .env; fi
echo "     settings file: $ENVF"
# Replace these settings (and drop the old DASHBOARD_URL), leaving every other line alone.
sudo cp -a "$ENVF" /opt/claribuddy/backups/env-$STAMP
sudo sed -i -E '/^(ADMIN_TOKEN|RESEND_API_KEY|LESSON_NOTIFY_EMAIL|DASHBOARD_URL|ADMIN_USER|ADMIN_PASSWORD)=/d' "$ENVF"
# A new sender replaces the old one; without one, the old setting stays.
grep -q '^MAIL_FROM=' /tmp/claribuddy-lessons.env && sudo sed -i -E '/^MAIL_FROM=/d' "$ENVF"
sudo sh -c "cat /tmp/claribuddy-lessons.env >> '$ENVF'"
rm -f /tmp/claribuddy-lessons.env /tmp/claribuddy-src.tgz
sudo docker compose -p claribuddy -f compose.yaml -f compose.ip.yaml up -d --build
for i in $(seq 1 40); do
  s=$(sudo docker inspect -f '{{.State.Health.Status}}' "$(sudo docker compose -p claribuddy -f compose.yaml -f compose.ip.yaml ps -q api)")
  [ "$s" = healthy ] && break; sleep 3
done
echo "     api container: $s"
echo "     Sending a test booking email from the live server ..."
sudo docker compose -p claribuddy -f compose.yaml -f compose.ip.yaml exec -T api node --input-type=module -e "
import { configuration } from './src/config.mjs';
import { notifyTeacher } from './src/tutoring.mjs';
const c = configuration();
if (!c.resendKey || !c.lessonNotifyEmail) { console.log('     Email settings did not load.'); process.exit(1); }
await notifyTeacher(c, { id: 'testmail', startsAt: Date.now() + 86400000, minutes: 30, focus: 'tone', format: 'video', school: null, note: '설정 테스트 (실제 신청 아님)', contact: 'student@example.com', account: 'test_student' });
"
sudo docker compose -p claribuddy -f compose.yaml -f compose.ip.yaml logs --since 2m api 2>&1 | grep -E 'Lesson email' | tail -2 || true
REMOTE

echo "4/4  Checking"
curl -sk -o /dev/null -w "     health: HTTP %{http_code}\n" "$API/health"
curl -sk -o /dev/null -w "     admin API: HTTP %{http_code} (200 = admin access works)\n" \
  -H "Authorization: Bearer $ADMIN_TOKEN" "$API/api/admin/bookings"
curl -sk "$API/api/school/partners" | grep -q '"emailReady":true' \
  && echo "     school email check: on" \
  || echo "     school email check: off (set a sender on your verified domain and run this again)"
echo
echo "Done. You should have two emails at $NOTIFY: a short test, and a sample lesson request."
echo "Approve lessons in the app: log in as $ADMIN_USER on the normal log-in screen."
