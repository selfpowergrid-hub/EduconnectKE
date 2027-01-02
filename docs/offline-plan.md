# Working without internet

A plan for a school that wants the whole app to run without internet, and to update the online
database whenever there is a connection. Steps 1 to 4 are built, steps 5 and 6 are not built yet. The last part
says how to set up computers and phones: what can be done today, and what follows once they are built.
Whoever sets up a school computer works with [this guide](school-computer.md).

## In short

- **One computer in the school becomes the school's own server.** It holds the whole app and all of the
  school's data. Every other computer and phone reaches it over the school's Wi-Fi, which needs no internet.
- **When the internet is there, that computer sends everything new to the online database** by itself.
  Nobody presses anything.
- **Teachers' phones also keep marks and registers themselves,** for work at home or where the Wi-Fi
  does not reach.
- It takes six steps. Step 1 helps every school, also those that stay online.

## What works without internet today

| | Today |
|---|---|
| Opening the app | Yes, on a phone or computer where the person stays signed in and has opened it once with internet |
| Marks and today's registers of a teacher's own classes | Yes. Kept on the phone or computer, and sent when the connection is back |
| Everything else: fees, library, stores, sports, transport, report cards | No. They need the connection to read and to save |
| The bus app | Keeps what waits on the phone, and sends it when there is a signal |

So a teacher can work at home without internet. The office cannot, and a school without internet should
not start with the app before steps 1 to 4 are done.

## Why one computer in the school, and not a copy on every device

There are two ways to build this.

**Every phone and computer keeps its own copy.** It sounds simpler, but it goes wrong with money and
stock. Two clerks without a connection would both give out receipt number 00125. Two storekeepers
would both give out the last bag of maize. Each fee balance would differ from one desk to the next
until everyone has been online. A lost phone would hold the records of the whole school.

**One computer in the school holds the data, and the others use it.** There is one set of receipts, one
stock and one balance, as now. The rules about who may see and change what stay exactly as they are.
All modules work, because the computer runs the same app and the same database as online.

**The plan uses the second way**, and the first way only for marks and registers. Those are safe to keep
on a phone: a teacher types only their own lists, and there are no running numbers in them.

## Where each thing is kept

Two places that can both be changed will sooner or later disagree. So each piece of information has one
home, and the other place only has a copy.

| What | Its home | The other side |
|---|---|---|
| Everything the staff enters: learners, marks, fees, books, stores, sports, transport | The school computer | Online, as a copy: staff can read it there, not change it |
| What parents enter online, such as "my child is not coming today" | Online | Comes down to the school computer |
| What the bus app sends from the road | Online | Comes down to the school computer |
| Parents' sign-ins | Online | |
| Staff sign-ins | The school computer | Sent online, so the same password works in both |

If the school computer has been without internet for a week, parents see last week's figures. The app
shows them the day and hour that the figures are from.

## What still needs internet

No plan can change these, because the other person is outside the school:

- parents who look at fees, results or the bus from home
- report cards sent by email, and messages through WhatsApp
- the live map of the bus, and the streets on any map
- updates of the app
- sending the copy to the online database, which is also the best protection against fire and theft

## What the school needs

| | Needed |
|---|---|
| A computer that stays on and does nothing else | 8 GB memory, 4 processor cores and 80 GB of free SSD space are what the makers of the database software recommend. 4 GB, 2 cores and 40 GB are the least |
| A TPM chip in it | Most computers made since 2016 have one. It lets the disk be locked and still open by itself after a power cut |
| Its system | Ubuntu Linux, which is free. The same software runs on Windows, but with more that can go wrong after an update of Windows |
| A UPS (battery) | So that a power cut does not stop it in the middle of writing |
| A good Wi-Fi router, and more access points for a large compound | It works without an internet line |
| Two USB drives | For the nightly backup, one of them kept outside the building |
| One person who looks after it | Swaps the drive once a week, and sees that the light is green |
| Internet now and then | At least once a week is best. A phone's hotspot for some minutes is enough for a normal week |

## The steps

Each step is tested by itself and approved before the next one starts.

**Step 1. The app opens without internet, and keeps marks and registers.**
The phone keeps the app itself, the teacher's own lists and today's registers. A teacher can open it
with no signal, type marks or take the register, and see how much still waits to be sent. If someone
else changed the same mark meanwhile, the app shows both and asks. What is kept belongs to one sign-in and
is removed when that person signs out, after a warning if something is not sent yet.
*Gives: every school, online or not, can enter marks and registers anywhere.*

Built, as follows:
- **Only with "Keep me signed in".** On a shared computer, without that tick, no lists are kept.
- **The lock opens without internet.** The app locks after 15 minutes, and only the server knows passwords. So
  the device keeps a one-way sum of the password, from which it cannot be read back. After ten wrong tries
  in a row only the server can open the lock.
- **Before something that waited is sent, the app looks at what is saved now.** The same: nothing to do. As it
  was: it is sent. Something else: the teacher sees both with the name of the learner, and chooses.
- **Signing out** removes the lists. Marks and registers that are not sent stay, without names, and are sent when
  the same person signs in again on that device. Nobody else's sign-in sends them.
- **What is kept is as it was when the app last had internet,** and the page says from when. Kept for at most 30 days.
- The office and head teachers have only the lists that they opened themselves.

**Step 2. The school computer.**
One installer puts the whole app on the computer: the database, the sign-ins, the photos and the pages.
It asks for the name of the school, makes the first administrator, and starts again by itself after a
power cut. The other devices open it by one short address. That address has the padlock (a certificate), since
phones refuse the camera, scanning and offline use without it.
*Gives: all modules on the school's Wi-Fi, without internet.*

Built, as follows:
- **The address is taaluma.local.** Some older Android phones do not know such names, so the number of the computer,
  such as 192.168.1.10, works as well. If the router gives it another number, it notices within a minute.
- **The certificate is made on the school computer itself,** and never has to be renewed over the internet. In return
  each phone and computer has to be told once to trust it. A page with the steps for Android, iPhone, Windows and Mac
  opens at http://taaluma.local, and a card with a code to scan is printed from there for the staff room. The certificate
  is good only for this one address and for addresses inside a school, and the key that made it is destroyed: nobody can
  use it against those phones, not even with the computer in their hands.
- **Everything is the same as online:** the database, its access rules and the version of each program. Left out is what
  the app does not use.
- **One school for each computer.** Nobody can register themselves there. The administrator gives out the sign-ins.
- **Forgotten passwords** are not sent by email. The administrator gives a new one, and the person who looks after the
  computer can give one to the administrator.
- **The fonts come with the app** now, also online. Until now they came from Google.
- **A newer version** is put in by running the installer of the newer folder. It keeps the data and runs only the updates
  of the database that are missing.

**Step 3. Backup, and a broken computer.**
A backup every night to the USB drive, locked with a password. Putting a backup on another computer is one
action, and it is tried out for real in this step.
*Gives: a school that can be working again the same day.*
This comes before the sending on purpose: until step 4 the school computer is the only copy.

Built, as follows:
- **The page This computer, in Settings,** says in one look whether the school is safe, and has the button **Make a backup
  now**. When there was no backup on a USB drive for two days, every administrator sees a line above each page.
- **Every backup is tried out.** The computer opens it, starts its database apart from the real one, and reads every row.
  After it is copied, it is read back from the drive. Only then does it count.
- **The password is written down nowhere on the computer.** Without it nobody can open a drive that is lost or stolen.
- **The app is on the drive too,** and the programs it needs when there is room. So the new computer fetches only a few
  small programs from the internet.
- **A drive keeps** the backups of the last 14 days and one of each month for a year. The last three are on the computer as
  well, for a day without a drive.
- **Before a new version goes in,** a backup is made.
- **The phones notice nothing.** The new computer has the same address, certificate and passwords.

**Step 4. Sending to the online database.**
Every change is written down in order and sent when there is internet. A break in the middle is no
problem: the same change sent twice counts once. Every night both sides are compared, table by table and with
the totals of the money. A difference is shown to the administrator, and never put right silently.
Online, this school's staff can then only read.
*Gives: the online copy that the client asked for.*

Built, as follows:
- **Joined with a code.** The school registers online, and an administrator makes a code there, under Settings, School
  computer. Typed in on the school computer, it joins the two. The school keeps its plan and its school code. A
  school that has learners online already has to wait for step 6.
- **It looks every minute** whether something changed and whether there is internet. What goes is made small: in the
  test, the first copy of 1,200 learners with 193,000 marks and 72,000 register entries was 6 MB. Photos come on top.
- **Parents never see half of it.** What is sent together shows together, once the last part is there.
- **The same people sign in online with the same password.** Only when somebody else online has the same email address,
  that person cannot, and the page says who. A password chosen online with "Forgot it?" counts only online.
- **Online nobody can change anything for this school,** and a line above every page says so, with the day and hour of
  the figures. Parents read that day and hour as well. What parents themselves enter stays possible.
- **The page This computer shows the online copy too:** up to date, waiting for internet, or not the same. What differs
  stands there list by list, with the totals of the money on both sides. Only a button makes the online copy the same.
- **After a broken computer was replaced from a backup,** the online copy can be newer than the school. Then nothing is
  sent until an administrator has looked at what differs.
- **Each computer has a secret key that opens only its own school.** The online side keeps just a sum of it.

**Step 5. What comes back from online.**
Absences from parents, and the trips of the bus app.
*Gives: parents and the bus as in an online school, with a delay when there is no internet.*

**Step 6. Moving a school, and a trial.**
Taking a school that is online now to its own computer, and back again. Then two weeks in one school, of
which one week with the internet unplugged, and a check of every receipt and every stock figure afterwards.
*Gives: the proof, before a second school gets it.*

## What could go wrong, and what the plan does about it

| | |
|---|---|
| The school computer is stolen | Its disk is locked, so the data cannot be read. The school goes on from the backup or the online copy |
| It breaks down in the middle of a term | The last backup goes on another computer. At most one day of work is lost, or nothing since the last sending |
| A teacher's phone is lost | It holds only that teacher's own lists. The administrator closes the sign-in |
| A phone clears what it kept | The app asks the phone to keep it, and warns when something has waited for more than two days. An iPhone may clear a page that was not used for seven days |
| The school computer has an old version of the app | It goes on sending what it knows. Only when it is newer than the online side, or a list is no longer there, sending waits, and the page says so. A newer version is put in with the folder of the installer, after a backup |
| The certificate for the padlock runs out | It does not for twenty years: the school computer makes its own, and renews the inner one by itself without internet |
| Someone changes something online meanwhile | The online side refuses changes by staff of this school, and says why |

## What the client has to decide

1. **Is there never any internet, or does it come and go?** If it is there most days, step 1 alone may be
   enough, and it costs far less to look after.
2. **May the staff change anything from outside the school?** The plan says: marks and registers yes, on the
   phone, sent once it is back on the Wi-Fi or online. Fees and stores no.
3. **Who looks after the computer,** and who may open the room it is in?
4. **How old may the figures be that parents see?** This decides how often the school has to connect.
5. **Who pays for the computer, the UPS and the router,** and for the yearly visit?

## How to set it up

### Today: the app on a computer or phone, for a connection that sometimes drops

Do this once with internet. Sign in with the tick at **Keep me signed in**, and leave the app open for a
minute, so that it can fetch the lists. From then on it opens without internet.

**Computer (Windows or Mac)**
1. Open the address of the app in Chrome or Edge, and sign in.
2. At the right end of the address bar, press the icon to install it, then **Install**.
3. It now has its own window and an icon. Keep that icon on the desktop or the taskbar.

**Android phone**
1. Open the address in Chrome, and sign in.
2. Press the three dots at the top, then **Add to home screen** or **Install app**.
3. Open it from its icon from now on.

**iPhone**
1. Open the address in Safari.
2. Press the **Share** button, then **Add to Home Screen**, then **Add**.
3. Open it from its icon and sign in there.

**Without internet**
1. Open the app as always. A line at the top says that there is no internet, and how much waits to be sent.
2. Type marks, or take the register and press **Save the register**. You may close the app.
3. When there is internet again, open the app. It sends everything by itself, and the line goes away.
4. If it asks about a mark that someone else changed, choose which one is right.
5. Do not clear the browser while something waits: it is only on that phone or computer.

### After steps 1 to 4: the school computer

Once, with internet, and it takes one visit.

1. Put the computer in a room that can be locked. Connect it to the UPS, and with a cable to the router.
2. Start the installer from the USB drive. Type the name of the school, and the email address of the administrator.
3. Choose the password of the administrator and the password of the backups. Write both on paper, and lock them in the safe.
4. For a school that is online already, press **Bring our data here**, and wait until both totals are the same.
5. Put in the first USB drive for the backups, and press **Make a backup now**.
6. Unplug the internet line, and open the app on another computer. If it opens and you can sign in, it works.

### After steps 1 to 4: each computer and phone

1. Connect it to the school's Wi-Fi.
2. Scan the code on the card, and follow the page. It says how this device learns to trust the school computer. Then sign in.
3. Put the app on the screen as described above for a computer, an Android phone or an iPhone.
4. Teachers: stay signed in, and leave the app open for a minute while you are on the Wi-Fi. From then on your
   lists also open at home.

### Every week

1. Look at the page **This computer** in Settings. Green means: backed up last night, and sent online.
2. Swap the two USB drives, and take the full one out of the building.
3. If it says that something waits to be sent, connect the router to the internet, or to a phone's hotspot, for some minutes.

## Sources

- What the database software needs: [Supabase, self-hosting with Docker](https://supabase.com/docs/guides/self-hosting/docker)
- When browsers clear what an app keeps: [MDN, storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- What needs the padlock: [MDN, secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)
