#!/bin/bash
# The backup of the school computer, and putting one back. "taaluma" and install.sh use what is here.
#
# A backup is a folder with the day and the time as its name. In it, each locked and cut into parts of 2 GB
# (many USB drives take no larger file):
#   database     the database, as its own program copies it while the school goes on working
#   inner-key    the few settings that the program of the database keeps outside of it
#   files        the photos, the keys and the certificate of this computer
#   about        when it was made and what is in it. No names, so it is not locked
#   sums         to see that no part is missing or damaged; "seal" that nobody changed it
# The last three are also on this computer. On a USB drive they are in the folder taaluma-backup, beside the app
# itself: with the drive and the password alone, any computer becomes the school computer.

BACKUPS=$DATA/backups
BACKUP_KEY=$DATA/backup-key
ON_DRIVE=taaluma-backup
DRIVE=/run/taaluma-drive
PARTS='database inner-key files'
DATABASE_SETTINGS=/etc/postgresql-custom

# ---- The password ----

# Backups are locked with a key of this computer, and that key is locked with the password. So the password
# is written down nowhere, and a new one also opens the backups that are there.
lock_backup_key() {
  (
    umask 077
    if ! [ -s "$BACKUP_KEY" ]; then
      openssl rand -hex 32 > "$BACKUP_KEY.new"; sync "$BACKUP_KEY.new"; mv "$BACKUP_KEY.new" "$BACKUP_KEY"
    fi
    printf 'taaluma %s\n' "$(cat "$BACKUP_KEY")" \
      | openssl enc -aes-256-cbc -pbkdf2 -iter 1000000 -md sha512 -a -pass fd:3 -out "$BACKUP_KEY.locked.new" 3< <(printf '%s\n' "$PASSWORD")
    sync "$BACKUP_KEY.locked.new"; mv "$BACKUP_KEY.locked.new" "$BACKUP_KEY.locked"
  )
}

# The key out of the locked file $1, with the password. Nothing and 1 if it is the wrong password.
open_backup_key() {
  local words
  words=$(openssl enc -d -aes-256-cbc -pbkdf2 -iter 1000000 -md sha512 -a -pass fd:3 -in "$1" 3< <(printf '%s\n' "$PASSWORD") 2>/dev/null | tr -d '\0') || return 1
  [[ $words =~ ^taaluma\ ([0-9a-f]{64})$ ]] || return 1
  printf '%s\n' "${BASH_REMATCH[1]}"
}

# Which school a drive is of, without saying more about the key.
key_name() { { printf 'name '; cat "$1"; } | sha256sum | cut -c1-16; }

lock_as() { openssl enc -aes-256-ctr -pbkdf2 -pass "file:$BACKUP_KEY" | split -b 2000M -a 3 -d - "$1."; }
unlock() { cat "$1".[0-9][0-9][0-9] | openssl enc -d -aes-256-ctr -pbkdf2 -pass "file:$2"; }
seal_of() { { cat "$2"; { cat "$2" "$1/sums" "$1/about"; } | sha256sum; } | sha256sum | cut -d' ' -f1; }

# Is the backup in folder $1 whole, and made with the key in file $2?
is_whole() { [ "$(cat "$1/seal" 2>/dev/null)" = "$(seal_of "$1" "$2" 2>/dev/null)" ] && (cd "$1" && sha256sum --status --strict -c sums 2>/dev/null); }

about() { sed -n "s/^$2=//p" "$1/about" 2>/dev/null | head -1; }

# ---- Making one ----

# Why it did not work, for the page "This computer".
give_up() { printf 'BECAUSE %s\n' "$*" >&2; exit 1; }
because() {
  cat /run/taaluma-backup.problem >&2
  local said
  said=$(sed -n 's/^BECAUSE //p' /run/taaluma-backup.problem | tail -1)
  printf '%s' "${said:-Something in this computer did not work. Try it again, and tell the office of the app if it stays so.}"
}

# Makes a backup on this computer and tries it out. Says its name.
make_backup() {
  local at=$BACKUPS/.new name size room version
  mkdir -p -m 700 "$BACKUPS"
  rm -rf "$at"; mkdir -m 700 "$at"
  size=$(du -smc "$DATA/database" "$DATA/photos" | tail -1 | cut -f1)
  room=$(df --output=avail -BM "$DATA" | tail -1 | tr -dc 0-9)
  [ "$room" -ge $((size * 2 + 2000)) ] || give_up "The disk of this computer is too full for a backup: $((room / 1000)) GB left."
  name=$(date +%Y-%m-%d_%H%M)
  compose exec -T db pg_basebackup -h /var/run/postgresql -U supabase_admin -D - -Ft -X fetch -c fast < /dev/null | gzip -1 | lock_as "$at/database"
  compose exec -T db tar -C "$DATABASE_SETTINGS" --numeric-owner -cf - . < /dev/null | lock_as "$at/inner-key"
  # The photos after the database: one that came in between is then too many, and not missing.
  # (1 only says that one of them was changing meanwhile.)
  { tar -C "$DATA" --numeric-owner -cf - photos settings.env certificate school-name || [ $? -eq 1 ]; } | lock_as "$at/files"
  version=$(cat "$PROGRAM/version")
  try_backup "$at" > "$at/found"
  { printf 'made=%s\nversion=%s\n' "$(date '+%F %H:%M %z')" "$version"; cat "$at/found"; } > "$at/about"
  rm "$at/found"
  (cd "$at" && sha256sum ./*.[0-9][0-9][0-9] > sums)
  seal_of "$at" "$BACKUP_KEY" > "$at/seal"
  sync -f "$at"
  rm -rf "${BACKUPS:?}/$name"
  mv "$at" "$BACKUPS/$name"
  sync -f "$BACKUPS"
  # shellcheck disable=SC2012
  ls "$BACKUPS" | sort -r | tail -n +4 | while read -r old; do rm -rf "${BACKUPS:?}/$old"; done
  printf '%s\n' "$name"
}

# A backup that nobody has opened is a hope. This opens the one in folder $1, starts its database by itself,
# with no way to the network, and reads every row of it. Says what it found.
try_backup() (
  at=$BACKUPS/.try
  done_with_it() { docker rm -f taaluma-trial > /dev/null 2>&1 || true; rm -rf "$at"; }
  done_with_it
  trap done_with_it EXIT
  mkdir -m 700 "$at" "$at/files" "$at/inner-key"
  open_up "$1" "$BACKUP_KEY" "$at"
  grep -qx "SIGNING_KEY=$(setting SIGNING_KEY)" "$at/files/settings.env" && [ -s "$at/files/certificate/middle.key" ] || give_up 'The backup was made, but its files do not open.'
  docker run -d --name taaluma-trial --network none -e POSTGRES_PASSWORD=none \
    -v "$at/database:/var/lib/postgresql/data" -v "$at/inner-key:$DATABASE_SETTINGS" \
    "$(sed -n 's/^ *image: *\(supabase\/postgres.*\)/\1/p' "$PROGRAM/compose.yml")" \
    postgres -c config_file=/etc/postgresql/postgresql.conf -c log_statement=none -c cron.launch_active_jobs=off > /dev/null
  tries=0
  until docker exec taaluma-trial pg_isready -q -h localhost -U postgres; do
    tries=$((tries + 1))
    [ $tries -lt 300 ] && [ "$(docker inspect -f '{{.State.Running}}' taaluma-trial)" = true ] || give_up 'The backup was made, but its database does not open.'
    sleep 2
  done
  docker exec -e PGPASSWORD="$(setting DATABASE_PASSWORD)" taaluma-trial pg_dump -h localhost -U supabase_admin -d postgres -f /dev/null \
    || give_up 'The backup was made, but its database cannot be read to the end.'
  docker exec -e PGPASSWORD="$(setting DATABASE_PASSWORD)" taaluma-trial psql -X -h localhost -U supabase_admin -d postgres -At -F= -v ON_ERROR_STOP=1 \
    -c "SELECT 'learners', count(*) FROM public.students UNION ALL SELECT 'staff', count(*) FROM public.staff UNION ALL SELECT 'payments', count(*) FROM public.fee_payments"
  printf 'photos=%s\n' "$(find "$at/files/photos" -type f ! -name '.*' | wc -l)"
)

# Unlocks the backup in folder $1 with the key in file $2 into folder $3: database/, inner-key/ and files/
open_up() {
  mkdir -p "$3/database" "$3/inner-key" "$3/files"
  unlock "$1/database" "$2" | tar -C "$3/database" --numeric-owner -xzpf -
  unlock "$1/inner-key" "$2" | tar -C "$3/inner-key" --numeric-owner -xpf -
  unlock "$1/files" "$2" | tar -C "$3/files" --numeric-owner -xpf -
  chmod 700 "$3/database"
}

# ---- USB drives ----

# The USB drives that are in, one on each line: device, kind, and how a person knows it. Never the one that
# this computer runs from.
usb_drives() {
  lsblk -Jbo NAME,PATH,TYPE,TRAN,FSTYPE,LABEL,VENDOR,MODEL,SIZE,MOUNTPOINTS 2>/dev/null | jq -r '
    .blockdevices[] | select(.tran == "usb") | . as $disk
    | [recurse(.children[]?)] | select(all(.[].mountpoints[]?; . == null or (test("^/($|boot|var|usr|home)|SWAP") | not)))
    | map(select(.fstype as $f | ["vfat", "exfat", "ntfs", "ext4"] | index($f))) | max_by(.size) | select(. != null)
    | [.path, .fstype, ([(.label // ""), ($disk.model // "USB drive" | gsub("^ +| +$"; ""))] | map(select(. != "")) | join(", ")) + ", \(.size / 1e9 | round) GB"] | @tsv'
}

mount_drive() {
  local safe=nosuid,nodev,noexec
  case $2 in vfat | exfat | ntfs) safe=$safe,umask=077 ;; esac
  mkdir -p "$DRIVE"
  mountpoint -q "$DRIVE" && umount -l "$DRIVE"
  mount -o "$safe" "$1" "$DRIVE" 2>/dev/null && [ -w "$DRIVE" ]
}
leave_drive() { ! mountpoint -q "$DRIVE" || umount "$DRIVE" 2>/dev/null || umount -l "$DRIVE"; }

# Which backups a drive keeps: the last 14, and the last one of each month for a year.
too_many() { sort -r | awk '{ month = substr($0, 1, 7); keep = NR <= 14; if (!(month in seen)) { seen[month] = 1; if (++months <= 12) keep = 1 } if (!keep) print }'; }
backups_in() { ls "$1" 2>/dev/null | grep -E '^[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{4}$' || true; }

# Puts backup $1 on the drive $2 of the kind $3, and reads it back from there.
copy_to_drive() {
  local name=$1 to=$DRIVE/$ON_DRIVE need oldest room old
  trap leave_drive EXIT
  mount_drive "$2" "$3" || give_up 'Nothing can be written on the USB drive. Try another one.'
  mkdir -p "$to"
  if [ -s "$to/school" ] && [ "$(cat "$to/school")" != "$(key_name "$BACKUP_KEY")" ]; then
    give_up 'The USB drive has the backup of another school on it. Use another drive.'
  fi
  rm -rf "$to/.new"
  need=$(($(du -sm "$BACKUPS/$name" | cut -f1) + 100))
  while room=$(df --output=avail -BM "$DRIVE" | tail -1 | tr -dc 0-9); [ "$room" -lt "$need" ]; do
    oldest=$(backups_in "$to" | sort | head -n -1 | head -1)
    [ -n "$oldest" ] || give_up "The USB drive is too full: the backup needs $need MB, and $room MB are free."
    rm -rf "${to:?}/$oldest"
    sync -f "$DRIVE"
  done
  cp -r "$BACKUPS/$name" "$to/.new"
  cp "$BACKUP_KEY.locked" "$to/key"
  key_name "$BACKUP_KEY" > "$to/school"
  cp "$PROGRAM/put-back.sh" "$to/put-back.sh"
  sed 's/$/\r/' "$PROGRAM/put-back.txt" > "$to/READ ME.txt"
  sync -f "$DRIVE"
  # Read from the drive itself, and not from what this computer still remembers of it.
  leave_drive
  mount_drive "$2" "$3" || give_up 'The USB drive went away while it was being written. Put it in again.'
  is_whole "$to/.new" "$BACKUP_KEY" && cmp -s "$BACKUP_KEY.locked" "$to/key" || give_up 'What is on the USB drive is not what was written. The drive is worn out: use a new one.'
  rm -rf "${to:?}/$name"
  mv "$to/.new" "$to/$name"
  backups_in "$to" | too_many | while read -r old; do rm -rf "${to:?}/$old"; done
  sync -f "$DRIVE"
  # The backup counts from here. Was the drive taken out too early, the app comes the next time.
  app_to_drive "$to" || say 'The app itself is not on the USB drive yet. It comes with the next backup.'
  leave_drive
  trap - EXIT
}

# The app goes on the drive too, and when there is room also the programs it needs: then the new computer
# has to fetch nearly nothing from the internet. It takes some minutes, once for each version.
app_to_drive() {
  local to=$1 room
  cmp -s "$PROGRAM/version" "$to/app/version" && return
  rm -rf "$to/app.new"
  cp -r "$PROGRAM" "$to/app.new" || return
  room=$(df --output=avail -BM "$DRIVE" | tail -1 | tr -dc 0-9)
  if [ "$room" -ge 6000 ]; then
    # shellcheck disable=SC2046
    docker save $(images_of "$PROGRAM") | gzip -1 > "$to/app.new/images.tar" || return
  fi
  sync -f "$DRIVE" && rm -rf "$to/app" && mv "$to/app.new" "$to/app" && sync -f "$DRIVE"
}
images_of() { sed -n 's/^ *image: *//p' "$1/compose.yml"; }

# ---- The whole of it ----

# Nothing else can be making one while "backup" has the lock: one that was cut off, by a power cut for example.
CUT_OFF="UPDATE school_computer.backups SET state = 'failed', ended_at = now(), problem = 'This computer stopped while the backup was being made.'
  WHERE state = 'running' AND started_at < now() - interval '2 minutes'"

record() { sql -U postgres -At "$@"; }

# Makes a backup and puts it on every drive that is in. What came of it is written down for the page "This
# computer". "asked": someone pressed the button, so a new drive may be used too. Otherwise only one that has
# backups on it already: not every drive that is put into this computer is meant for them.
backup() {
  local why=$1 id name problem='' device kind label used='' size drives count
  mkdir -p "$DATA"
  exec 9> "$DATA/.backup-lock"
  flock -n 9 || stop_with 'A backup is being made just now.'
  [ -s "$BACKUP_KEY" ] || stop_with 'The backups have no password yet. Type: sudo taaluma backup-password'
  record <<< "$CUT_OFF"
  id=$(record <<< "UPDATE school_computer.backups SET state = 'running', started_at = now() WHERE state = 'asked' RETURNING id" | tail -1)
  if [ -n "$id" ]; then why=asked; else id=$(record <<< "INSERT INTO school_computer.backups (state, started_at) VALUES ('running', now()) RETURNING id"); fi
  name=$(bash "$PROGRAM/taaluma" make-backup 2> /run/taaluma-backup.problem | tail -1) || true
  if ! [[ $name =~ ^[0-9]{4}- ]]; then
    problem=$(because)
    record -v id="$id" -v problem="$problem" <<< "UPDATE school_computer.backups SET state = 'failed', ended_at = now(), problem = :'problem' WHERE id = :id"
    stop_with "No backup was made. $problem"
  fi
  size=$(du -sm "$BACKUPS/$name" | cut -f1)
  drives=$(usb_drives)
  count=$(grep -c . <<< "$drives" || true)
  while IFS=$'\t' read -r device kind label; do
    [ -n "$device" ] || continue
    if ! has_backups "$device" "$kind"; then
      [ "$why" = asked ] || continue
      [ "$count" -eq 1 ] || { problem='There is more than one USB drive in this computer. Take out the ones that are not for the backup.'; continue; }
    fi
    if bash "$PROGRAM/taaluma" copy-backup "$name" "$device" "$kind" 2> /run/taaluma-backup.problem; then used="${used:+$used; }$label"
    else problem=$(because); fi
  done <<< "$drives"
  record -v id="$id" -v drive="$used" -v size="$size" -v problem="$problem" -v about="$(cat "$BACKUPS/$name/about")" <<'SQL'
UPDATE school_computer.backups SET state = 'done', ended_at = now(), drive = NULLIF(:'drive', ''), megabytes = :size, problem = NULLIF(:'problem', ''), about = :'about' WHERE id = :id;
DELETE FROM school_computer.backups WHERE asked_at < now() - interval '400 days';
SQL
  [ -z "$problem" ] || say "$problem"
  if [ -n "$used" ]; then say "The backup is on the USB drive ($used), and it was tried out. You can take the drive out."
  else say 'The backup was made and tried out, but it is only on this computer. Put in a USB drive, and type: sudo taaluma backup'; fi
}

has_backups() {
  local answer=1
  mount_drive "$1" "$2" && [ -s "$DRIVE/$ON_DRIVE/school" ] && answer=0
  leave_drive
  return $answer
}

# For "taaluma status".
backup_status() {
  local last
  last=$(ask_database "SELECT to_char(max(ended_at) AT TIME ZONE 'Africa/Nairobi', 'FMDD FMMonth YYYY, HH24:MI') FROM school_computer.backups WHERE state = 'done' AND drive IS NOT NULL" 2>/dev/null) || return 0
  printf '%-20s %s\n' 'Backup on USB' "${last:-NONE YET. Put in a USB drive, and type: sudo taaluma backup}"
}

# Each minute: which drive is in, and whether someone pressed the button.
watch() {
  local seen free=false asked
  seen=$(usb_drives | cut -f3 | paste -sd';' | sed 's/;/; /g')
  if (exec 9> "$DATA/.backup-lock"; flock -n 9); then free=true; fi
  asked=$(record -v drive="$seen" -v version="$(cat "$PROGRAM/version")" -v room="$(df --output=avail -BG "$DATA" | tail -1 | tr -dc 0-9)" \
    -v locked="$(is_disk_locked && echo true || echo false)" -v free=$free -v cut_off="$CUT_OFF" <<'SQL'
INSERT INTO school_computer.facts AS f (drive, version, room, disk_locked) VALUES (NULLIF(:'drive', ''), :'version', :room, :'locked')
  ON CONFLICT (one) DO UPDATE SET drive = excluded.drive, version = excluded.version, room = excluded.room, disk_locked = excluded.disk_locked, seen_at = now();
:cut_off AND :free;
SELECT 1 FROM school_computer.backups WHERE :free AND state = 'asked' LIMIT 1;
SQL
  )
  [ -z "$asked" ] || systemctl start --no-block taaluma-backup.service
}

# ---- Putting one back ----

# Lets the person choose a backup in the folder $1, and asks for the password. Sets CHOSEN and OPENED, a file
# with the key.
choose_backup() {
  local from=$1 names name i=0 answer
  [ -s "$from/key" ] || stop_with "There is no backup in $from."
  mapfile -t names < <(backups_in "$from" | sort -r)
  [ ${#names[@]} -gt 0 ] || stop_with "There is no backup in $from."
  if [ -n "${BACKUP:-}" ]; then CHOSEN=$from/$BACKUP; [ -d "$CHOSEN" ] || stop_with "There is no backup $BACKUP."
  else
    say 'The backups on this drive:'
    for name in "${names[@]}"; do
      i=$((i + 1))
      printf '%4d  %s  %s learners, %s payments\n' $i "$(date -d "${name%_*} ${name:11:2}:${name:13:2}" '+%a %-d %b %Y, %H:%M')" "$(about "$from/$name" learners)" "$(about "$from/$name" payments)"
    done
    while true; do
      read -rp 'Which one? Press Enter for the newest: ' answer < /dev/tty
      answer=${answer:-1}
      [[ $answer =~ ^[0-9]+$ ]] && [ "$answer" -ge 1 ] && [ "$answer" -le ${#names[@]} ] && break
      say 'Type one of the numbers.'
    done
    CHOSEN=$from/${names[$((answer - 1))]}
  fi
  OPENED=$(mktemp)
  PASSWORD=${BACKUP_PASSWORD:-}
  while true; do
    [ -n "$PASSWORD" ] || { read -rsp 'The password of the backups: ' PASSWORD < /dev/tty; echo; }
    open_backup_key "$from/key" > "$OPENED" && break
    [ -z "${BACKUP_PASSWORD:-}" ] || stop_with 'That is not the password of these backups.'
    say 'That is not the password of these backups. Try again.'
    PASSWORD=
  done
  say 'Looking whether the backup is whole. It can take some minutes.'
  is_whole "$CHOSEN" "$OPENED" || stop_with 'This backup is damaged. Choose an older one, or take the other USB drive.'
}

# Puts the chosen backup in the place of what is on this computer. What was there is kept beside it.
put_back() {
  local at=$DATA.coming
  KEPT=
  rm -rf "$at"; mkdir -m 700 "$at"
  open_up "$CHOSEN" "$OPENED" "$at"
  [ -s "$at/files/settings.env" ] && [ -s "$at/database/PG_VERSION" ] || stop_with 'This backup could not be opened.'
  install -m 600 "$OPENED" "$at/files/backup-key"
  install -m 600 "$(dirname "$CHOSEN")/key" "$at/files/backup-key.locked"
  mv "$at/database" "$at/files/database"
  # It goes to where it belongs in put_inner_key: only Docker can make that place.
  mv "$at/inner-key" "$at/files/inner-key"
  about "$CHOSEN" made > "$at/files/put-back"
  shred -u "$OPENED"
  if [ -e "$DATA/settings.env" ] || [ -n "$(ls -A "$DATA/database" 2>/dev/null)" ]; then
    systemctl stop taaluma-minute.timer taaluma-backup.timer taaluma.service > /dev/null 2>&1 || true
    compose down > /dev/null 2>&1 || true
    KEPT=$DATA.before-$(date +%Y-%m-%d_%H%M)
  fi
  sync -f "$at"
  if [ -n "${KEPT:-}" ]; then mv "$DATA" "$KEPT"; else rm -rf "$DATA"; fi
  mv "$at/files" "$DATA"
  rmdir "$at"
  sync -f "$DATA"
}

# Once Docker has the programs: the settings that the database keeps outside of its folder.
put_inner_key() {
  [ -d "$DATA/inner-key" ] || return 0
  compose run --rm --no-deps -T -v "$DATA/inner-key:/from:ro" --entrypoint sh db -c "cp -a /from/. $DATABASE_SETTINGS/" < /dev/null > /dev/null
  rm -rf "$DATA/inner-key"
}

# The database in a backup still says that this backup is being made.
finish_putting_back() {
  [ -s "$DATA/put-back" ] || return 0
  record -v made="$(cat "$DATA/put-back")" <<'SQL'
UPDATE school_computer.backups SET state = 'done', ended_at = :'made', drive = 'The drive that it was put back from' WHERE state IN ('asked', 'running');
INSERT INTO school_computer.facts (put_back) VALUES (:'made') ON CONFLICT (one) DO UPDATE SET put_back = excluded.put_back;
SQL
  rm "$DATA/put-back"
}
