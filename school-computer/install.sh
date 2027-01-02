#!/bin/bash
# Puts the whole app on a computer in the school. Run it on Ubuntu, from the folder it came in:
#
#   sudo ./install.sh
#
# The same command with a newer folder is the update: it keeps the data, the passwords and the certificate.
# It can be started again after a break, and then goes on from where it was.
#
# Before it starts it looks for the file images.tar beside it. With that the programs need not be downloaded.
# sudo ./install.sh --save-images makes that file, on a computer that has them.
#
# sudo ./install.sh --put-back <folder with backups> puts a school back on this computer. put-back.sh on the USB drive
# of the backups does that.
#
# The questions can also be answered beforehand, in the environment: SCHOOL, EMAIL, PASSWORD and BACKUP_PASSWORD,
# and BACKUP for the name of the one to put back.
set -euo pipefail
FROM=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# shellcheck source=taaluma
. "$FROM/taaluma"

step() { printf '\n== %s\n' "$*"; }
images() { sed -n 's/^ *image: *//p' "$FROM/compose.yml"; }

[ "$(id -u)" = 0 ] || stop_with 'Put "sudo" in front of it:  sudo ./install.sh'

if [ "${1:-}" = --save-images ]; then
  say 'Writing the programs to images.tar. It takes some minutes.'
  # shellcheck disable=SC2046
  docker save -o "$FROM/images.tar.part" $(images)
  mv "$FROM/images.tar.part" "$FROM/images.tar"
  say "Done: $(du -h "$FROM/images.tar" | cut -f1). Copy the whole folder to the USB drive."
  exit
fi

PUT_BACK=
WITHOUT_BACKUP=
case ${1:-} in
  --put-back) PUT_BACK=${2:?The folder with the backups is missing} ;;
  --without-backup) WITHOUT_BACKUP=yes ;;
  '') ;;
  *) stop_with "It does not know $1." ;;
esac

step 'Is this computer good for it?'
# Read one by one: that file has a NAME too, and ours is the address of this computer.
system() { ( . /etc/os-release; printf %s "${!1:-}" ); }
version=$(system VERSION_ID)
[ "$(system ID)" = ubuntu ] && [ "${version%%.*}" -ge 24 ] || stop_with "It needs Ubuntu 24.04 or newer. This is $(system PRETTY_NAME)."
[ "$(uname -m)" = x86_64 ] || stop_with 'It needs an ordinary PC with an Intel or AMD processor.'
memory=$(awk '/MemTotal/ { print int($2 / 1000000 + 0.5) }' /proc/meminfo)
[ "$memory" -ge 3 ] || stop_with "It needs at least 4 GB of memory. This computer has $memory GB."
mkdir -p "$DATA"
room=$(df --output=avail -BG "$DATA" | tail -1 | tr -dc 0-9)
[ "$room" -ge 15 ] || stop_with "It needs at least 15 GB of free space on the disk. There are $room GB."
# A computer with an empty clock battery starts in the past. Every receipt would have a wrong day.
[ "$(date +%s)" -ge "$(date -r "$FROM/version" +%s)" ] || stop_with "The clock of this computer says $(date '+%-d %B %Y'). Set the right day and time first."
if ! [ -s "$SETTINGS" ] && command -v ss > /dev/null; then
  taken=$(ss -Hltn 'sport = :80 or sport = :443' | head -1)
  [ -z "$taken" ] || stop_with 'Another program on this computer already shows web pages. This computer must do nothing else.'
fi
# Ubuntu begins with the time of London. The backups say when they were made.
case $(timedatectl show -p Timezone --value 2>/dev/null) in UTC | Etc/UTC | '') timedatectl set-timezone Africa/Nairobi 2>/dev/null || true ;; esac
say "Yes: $(system PRETTY_NAME), $memory GB of memory, $room GB of free space."
[ "$memory" -ge 7 ] || say 'For a large school 8 GB of memory are better.'
is_disk_locked || say 'NOTE: the disk of this computer is not locked. Whoever takes the computer can read the data of the school.
It can only be locked when Ubuntu is installed: the guide says how.'

if [ -n "$PUT_BACK" ]; then
  step 'The backup'
  if [ -s "$SETTINGS" ]; then
    say "This computer already has a school on it: $(cat "$DATA/school-name" 2>/dev/null).
What is on it now is taken away from the app, and everything typed after the backup is missing then.
It is kept in a folder beside it, for the office of the app."
    [ "${SURE:-}" = yes ] || read -rp 'Type  yes  to go on: ' SURE < /dev/tty
    [ "$SURE" = yes ] || stop_with 'Nothing was changed.'
  fi
  choose_backup "$PUT_BACK"
elif ! [ -s "$DATA/school-name" ]; then
  step 'Your school'
  school=${SCHOOL:-}
  while [ -z "$school" ]; do read -rp 'The name of the school: ' school < /dev/tty; done
  email=${EMAIL:-}
  say 'The first administrator signs in with their own email address. Nothing is sent to it.'
  until [[ $email =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; do read -rp 'The email address of the administrator: ' email < /dev/tty; done
  PASSWORD=${PASSWORD:-}
  [ -n "$PASSWORD" ] || ask_password 'Choose a password for them'
fi

if [ -z "$PUT_BACK" ] && ! [ -s "$BACKUP_KEY.locked" ]; then
  step 'The backups'
  say 'They are locked with a password of their own. Without it nobody can open them, also not the office of the app.
Write it on paper, and lock it in the safe.'
  first=${PASSWORD:-}
  PASSWORD=${BACKUP_PASSWORD:-}
  [ -n "$PASSWORD" ] || ask_password 'Choose the password of the backups' 10
  ( umask 077; mkdir -p "$DATA" )
  lock_backup_key
  PASSWORD=$first
fi

# Before anything is changed.
if [ -z "$PUT_BACK$WITHOUT_BACKUP" ] && [ -s "$DATA/school-name" ] && [ -e "$PROGRAM/backup.sh" ]; then
  step 'A backup first'
  bash "$PROGRAM/taaluma" backup night || stop_with 'Without a backup nothing is changed. If it has to be, start:  sudo ./install.sh --without-backup'
fi

step 'The programs that are needed'
missing=()
for package in docker.io docker-compose-v2 avahi-daemon qrencode jq curl openssl; do
  dpkg-query -Wf '${Status}' "$package" 2>/dev/null | grep -q 'ok installed' || missing+=("$package")
done
# Docker from its own makers does as well.
if docker compose version > /dev/null 2>&1; then missing=($(printf '%s\n' "${missing[@]}" | grep -v '^docker' || true)); fi
if [ ${#missing[@]} -gt 0 ]; then
  say "From Ubuntu: ${missing[*]}"
  { apt-get update -q && DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1 apt-get install -yq "${missing[@]}"; } > /tmp/taaluma-install.log 2>&1 \
    || { tail -5 /tmp/taaluma-install.log; stop_with 'They could not be fetched. Is this computer on the internet? Connect it, and start install.sh again.'; }
fi
systemctl enable --now docker avahi-daemon > /dev/null 2>&1
if [ -s "$FROM/images.tar" ]; then
  say 'The app, from this drive. It takes some minutes.'
  docker load -q -i "$FROM/images.tar" > /dev/null
fi
for image in $(images); do
  docker image inspect "$image" > /dev/null 2>&1 && continue
  say "From the internet: $image"
  docker pull -q "$image" > /dev/null || stop_with 'It could not be fetched. Is this computer on the internet? Start install.sh again: it goes on from here.'
done

step 'Putting the app in its place'
if [ "$FROM" != "$PROGRAM" ]; then
  rm -rf "$PROGRAM.new"
  mkdir -p "$PROGRAM.new"
  tar -C "$FROM" --exclude=images.tar --exclude=images.tar.part -cf - . | tar -C "$PROGRAM.new" --no-same-owner -xf -
  # A USB drive keeps no rights of files.
  chmod -R u=rwX,go=rX "$PROGRAM.new"
  chmod 755 "$PROGRAM.new/taaluma" "$PROGRAM.new/install.sh"
  rm -rf "$PROGRAM.old"
  [ ! -d "$PROGRAM" ] || mv "$PROGRAM" "$PROGRAM.old"
  mv "$PROGRAM.new" "$PROGRAM"
fi
ln -sf "$PROGRAM/taaluma" /usr/local/bin/taaluma

if [ -n "$PUT_BACK" ]; then
  step 'Putting the school back'
  put_back
  [ -z "${KEPT:-}" ] || say "What was here before is in $KEPT."
fi
chmod 700 "$DATA"
mkdir -p "$DATA"/{database,photos,certificate,card,web}
if ! [ -s "$SETTINGS" ]; then
  # Made here, and known to nobody: each school computer has keys of its own.
  secret() { openssl rand -hex 32; }
  base64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }
  # A key that says who is asking, signed for twenty years.
  key_for() {
    local now body
    now=$(date +%s)
    body=$(printf '{"alg":"HS256","typ":"JWT"}' | base64url).$(printf '{"role":"%s","iss":"supabase","iat":%d,"exp":%d}' "$1" "$((now - 86400))" "$((now + 631152000))" | base64url)
    printf '%s.%s' "$body" "$(printf %s "$body" | openssl dgst -sha256 -hmac "$2" -binary | base64url)"
  }
  signing=$(secret)
  ( umask 077
    cat > "$SETTINGS.new" <<END
# Made by the installer. Without this file the data cannot be used: it belongs into every backup.
DATA=$DATA
NAME=$NAME
DATABASE_PASSWORD=$(secret)
SIGNING_KEY=$signing
VISITOR_KEY=$(key_for anon "$signing")
INNER_KEY=$(key_for service_role "$signing")
END
  )
  sync "$SETTINGS.new"
  mv "$SETTINGS.new" "$SETTINGS"
fi

if ! [ -s "$DATA/certificate/middle.crt" ]; then
  # The padlock. Every phone and computer is told once to trust the first of these two certificates. It is good
  # only for the name of this computer and for addresses inside a school, and its key is not kept: nobody can
  # ever use it to pass off another page on those phones as real, not even with this computer in their hands.
  at=$(mktemp -d)
  cat > "$at/rules" <<END
[req]
distinguished_name = name
prompt = no
[name]
CN = Taaluma school computer
[first]
basicConstraints = critical, CA:TRUE
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
nameConstraints = critical, @only
[second]
basicConstraints = critical, CA:TRUE, pathlen:0
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
nameConstraints = critical, @only
[only]
permitted;DNS.1 = $NAME
permitted;IP.1 = 10.0.0.0/255.0.0.0
permitted;IP.2 = 172.16.0.0/255.240.0.0
permitted;IP.3 = 192.168.0.0/255.255.0.0
END
  ( umask 077
    openssl ecparam -name prime256v1 -genkey -noout -out "$at/root.key"
    openssl ecparam -name prime256v1 -genkey -noout -out "$at/middle.key"
    openssl req -x509 -new -key "$at/root.key" -config "$at/rules" -extensions first -days 7300 -out "$at/root.crt"
    openssl req -new -key "$at/middle.key" -config "$at/rules" -subj '/CN=Taaluma school computer, inner' -out "$at/middle.csr"
    openssl x509 -req -in "$at/middle.csr" -CA "$at/root.crt" -CAkey "$at/root.key" -CAcreateserial -extfile "$at/rules" -extensions second -days 7299 -out "$at/middle.crt"
  ) 2> /dev/null
  shred -u "$at/root.key"
  cp "$at/root.crt" "$at/middle.key" "$DATA/certificate/"
  cp "$at/middle.crt" "$DATA/certificate/"
  rm -rf "$at"
fi
[ -n "$(find_network)" ] || stop_with 'This computer is not on a network. Connect it to the router with a cable, and start install.sh again.'
# The card is made anew: it may show more than the one of the version before.
rm -f "$DATA/card/address.js"
take_address > /dev/null

step 'The database'
# With a newer folder: nobody types something while the tables change.
compose stop web functions rest > /dev/null 2>&1 || true
put_inner_key
compose up -d --remove-orphans --wait --wait-timeout 900 db auth storage
update_database
finish_putting_back

step 'Starting the app'
cp "$PROGRAM"/*.service "$PROGRAM"/*.timer /etc/systemd/system/
systemctl daemon-reload
start 900
# The files of its pages and its doorman may be new ones, under the same names.
compose up -d --force-recreate --wait web functions
systemctl enable taaluma.service taaluma-minute.timer taaluma-backup.timer > /dev/null 2>&1
systemctl start taaluma.service taaluma-minute.timer taaluma-backup.timer

if ! [ -s "$DATA/school-name" ]; then
  answer=$(jq -n --arg email "$email" --arg password "$PASSWORD" --arg school "$school" \
    '{email: $email, password: $password, email_confirm: true, user_metadata: {school_name: $school}}' | auth_admin POST users)
  if [ -z "$(jq -r '.id // empty' <<< "$answer")" ] && [ "$(jq -r '.error_code // empty' <<< "$answer")" != email_exists ]; then
    stop_with "The administrator was not added: $(jq -r '.msg // .message // .' <<< "$answer")
Start install.sh again."
  fi
  printf '%s\n' "$school" > "$DATA/school-name"
  make_card
fi
rm -rf "$PROGRAM.old"

step 'Done'
status || true
if [ -n "$PUT_BACK" ]; then
  cat <<END

The school is on this computer, as it was on $(date -d "$(about "$CHOSEN" made)" '+%-d %B %Y at %H:%M').
1. In the settings of the router, let this computer always keep the address $(setting ADDRESS).
2. Phones and computers go on as before. Those that open the app with a number type the new one, or taaluma.local.
3. Type again what came after the backup: first the receipts, in the order of their numbers.
4. Never let the old computer run in the same school again.
5. Type  sudo umount /mnt  and leave the USB drive in. The backups of the coming nights go on it.
END
  exit
fi
cat <<END

What comes next:
1. On this computer or another one on the same network, open  http://$(setting ADDRESS)
   It says how to set up a phone or computer. Each one needs that once.
2. Sign in as the administrator. The app then asks for the details of the school.
3. Put in the USB drive for the backups. In the app, open Settings, This computer, and press Make a backup now.
4. Print the card for the wall:  http://$(setting ADDRESS)/card
5. In the settings of the router, let this computer always keep the address $(setting ADDRESS).
END
