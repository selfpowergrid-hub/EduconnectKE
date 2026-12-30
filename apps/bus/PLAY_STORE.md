# Google Play: what the forms ask

Everything to copy into the Play Console. A direct download works without any of this, so it can wait until after the trial. Google's rules change: read each form as it stands on the day.

| Item | Answer |
|---|---|
| App name | ShuleRide: school bus crew |
| Package name | `ke.shuleride.shuleride`. It can never change after the first upload |
| App or game, free or paid | App, free |
| Category | Maps & Navigation |
| Ads, in-app purchases | None |
| Target audience | 18 and over. Children do not use it |
| Privacy policy | The website, followed by `/bus-app/privacy.html` |
| Contact email, website | *The owner decides. The email is public* |
| Pictures | An icon of 512 × 512, a picture of 1024 × 500, and at least two of a phone, with made-up children only |

## Short description

> For the crew of a school bus: who is on board, and where the bus is.

## Full description

> ShuleRide is for the drivers and bus assistants of schools that use our school app.
>
> • Each stop shows the children who get on there: one tap for each child
> • A child who is missing at a stop, or still on the bus at the end, is never overlooked
> • Works without signal, and sends everything when it is back
> • An emergency button that tells the school at once, with the place of the bus
> • The matches and outings that the bus is booked for
> • In English and Kiswahili
>
> The bus is located only during a trip, and a notice shows for as long as it is. No advertising.
>
> Your school gives you access. Parents do not need this app: they see the bus in the school's parent portal.

## Location while the phone is locked (foreground service)

> When a member of the crew presses "Start trip", their phone shares the place of the bus with the school, and with the parents of children on that bus. A notice is shown the whole time. It must go on while the phone is locked, because the phone is in a pocket or on the dashboard of a moving bus. It stops when they end the trip. Without it, nobody would know where the bus with the children is.

Google asks for a short video: sign in, "Start trip", show the notice, lock and unlock the phone, show the bus move on the live map, end the trip, show that the notice is gone.

The app does not ask for location "all the time" (`ACCESS_BACKGROUND_LOCATION`).

## Data safety

Encrypted on its way: yes. People can ask for removal: yes, through their school. Sold, or shared for advertising: no.

| Google's word | Collected | Why |
|---|---|---|
| Precise location | Yes, of the crew, only during a trip | The app works with it |
| Name, email address, phone number | Yes, of the crew | Signing in |
| Other personal info: who got on and off, and when | Yes | The app works with it |
| Health info: special needs of a child | Shown to the assistant, not collected by the app | |
| Photos, contacts, messages, device IDs, crash logs | No | |

## Access for the people who check it

They need an email address and a password of a made-up assistant, on a made-up bus, in a made-up school. That school does not exist yet: make it on the live system when the time comes.

## Steps

1. The owner opens a Play Console account. Google charges once, and checks who you are. New personal accounts may first have to test with a group of people for two weeks.
2. Make the file with `node tool/release.mjs build play`, and upload `build/release/shuleride-<version>.aab` as an internal test. Google then signs the app itself and keeps our key as the one we upload with. **A phone with the direct download may have to remove that app before it can take the one from Google.** To avoid it, give Google our own key when it asks how to sign.
3. Fill in the forms above, and the content rating.
4. When it is out, `public/bus-app/app.json` keeps the direct download, or its `file` becomes the address in Google Play.
