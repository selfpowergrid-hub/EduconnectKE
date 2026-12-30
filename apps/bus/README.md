# The bus app

For the crew of a school bus: the assistant taps the photo of each learner who gets on and off, and the phone shares where the bus is. It works without signal and sends everything later. It came from ShuleRide, and keeps that name for now.

It belongs to the Transport module ([plan](../../docs/transport-module-plan.md)). People sign in with the same email or phone number, and password, as in the school's app. They must be in the crew of a bus (Transport, Crew), with the role "Bus assistant" or "Driver".

## Run it

Needs Flutter 3.50 or later, and for Android a JDK 21 and the Android SDK.

1. Make `env.json` in this folder. It stays out of git.

   ```json
   { "SUPABASE_URL": "https://<project>.supabase.co", "SUPABASE_ANON_KEY": "<the public key>", "PRIVACY_URL": "" }
   ```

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

The database answers through `get_transport_jobs`, `get_transport_crew_day` and `sync_transport_trip`, in `supabase/migrations/20270113100000_transport_trips.sql`. Who is on the bus is worked out by the same rule there and in `logic.dart`: change both together.

A stop, or the school, can be missing from the map. Then the app does not go on to the next stop by itself, and the crew press "Next stop".

## A version for Google Play

`flutter build appbundle --dart-define-from-file=env.json`. It is signed with the owner's key when `android/key.properties` is there (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Keep the key and that file out of git, and keep a copy somewhere safe: without the key, the app in the store can never be updated.
