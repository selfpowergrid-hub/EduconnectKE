# The bus app

For the crew of a school bus: the assistant taps the photo of each learner who gets on and off, and the phone shares where the bus is. It works without signal and sends everything later. It came from ShuleRide, and keeps that name for now.

It belongs to the Transport module ([plan](../../docs/transport-module-plan.md)). People sign in with the same email or phone number, and password, as in the school's app. They must be in the crew of a bus (Transport, Crew), with the role "Bus assistant" or "Driver".

## Run it

Needs Flutter 3.50 or later, and for Android a JDK 21 and the Android SDK.

1. Make `env.json` in this folder. It stays out of git.

   ```json
   { "SUPABASE_URL": "https://<project>.supabase.co", "SUPABASE_ANON_KEY": "<the public key>", "SITE_URL": "https://<the website>" }
   ```

   `SITE_URL` may stay empty while you build. The app then shows no privacy text, and does not look for a newer version.

2. `flutter pub get`, then `flutter run --dart-define-from-file=env.json`.

Never use the secret (service role) key here: anyone can read what is inside an app.

## Check it

- `flutter analyze` and `flutter test`. The tests use a made-up server and need no internet.
- The web version (`flutter build web`) is only for trying things out: a browser cannot share the location of a locked phone.

## Where things are

| Folder | What |
|---|---|
| `lib/trip` | The rules of a trip (`logic.dart`), and keeping and sending it (`trip_controller.dart`). No screens |
| `lib/features` | The screens |
| `lib/auth` | Signing in, and which bus someone is on |
| `lib/l10n` | Every text, in English and Kiswahili. After a change: `flutter gen-l10n` |

The database answers through `get_transport_jobs`, `get_transport_crew_day` and `sync_transport_trip`, in `supabase/migrations/20270113100000_transport_trips.sql`, and `get_transport_crew_bookings`, in `20270118100000_transport_crew_bookings.sql`. Who is on the bus is worked out by the same rule there and in `logic.dart`: change both together.

A stop, or the school, can be missing from the map. Then the app does not go on to the next stop by itself, and the crew press "Next stop".

## A release

`node tool/release.mjs` makes it. `FLUTTER`, `JAVA_HOME` and `ANDROID_HOME` say where the tools are, when they are not on the PATH.

1. **Once:** `node tool/release.mjs key`. It makes the key that signs every version, in the folder `EduConnect-keys` of your user, outside this public repository. Copy that folder to a second safe place. Without the key, no phone ever takes an update.
2. In `pubspec.yaml`, raise the version, such as `1.0.1+2`. The number after the `+` goes up every time.
3. Put the live addresses in `env.json`, then `node tool/release.mjs build`. It refuses a secret key, and checks the signature. The `.apk` to download is in `build/release`. With `build play` the `.aab` for Google Play comes too; that needs the "Android SDK Command-line Tools" from Android Studio's SDK Manager.
4. Try the `.apk` on a phone: install it over the version before, sign in, and make a trip.
5. Put the `.apk` where people can download it, such as a release on GitHub. Then copy what the script printed into `public/bus-app/app.json`, with the address of the file, and release the website. The install page, the button "The bus app" in Transport, and the notice in older versions all read that file.

The database updates go first. An app that is newer than the database still makes its trips.

What Google Play asks is in [PLAY_STORE.md](PLAY_STORE.md). The first week on a real bus is in [bus-trial.md](../../docs/bus-trial.md).
