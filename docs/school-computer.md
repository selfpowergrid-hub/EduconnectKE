# Setting up the school computer

For the person who sets up the app on a computer in a school. Plan for half a day. You need internet for it
once; afterwards the school works without.

What it gives: every page of the app, for every device on the school's Wi-Fi. What it does not give yet is
at the end of this page.

## What you need

| | |
|---|---|
| The computer | 8 GB of memory, 4 processor cores, and an SSD with 80 GB free. 4 GB and 2 cores are enough for a small school. It does nothing else, and everything on its disk is deleted |
| A cable to the router | Not Wi-Fi: the whole school depends on this line |
| A UPS | For the computer and for the router |
| Two USB drives of 8 GB | One for Ubuntu, one for the app |
| Two USB drives of 32 GB or more | For the backups. One is in the computer, the other in another building |
| Any other computer with internet | To make the two drives |

## 1. Ubuntu

1. On the other computer, download **Ubuntu Server 26.04 LTS** from ubuntu.com, and put it on the first
   USB drive with the free program balenaEtcher.
2. Start the school computer from that drive. Most show a list when you press F12 or F9 right after
   switching on.
3. Follow the questions, and leave most as they are. These matter:
   - **Storage:** take the whole disk, and tick **Encrypt the LVM group with LUKS**. Choose a passphrase, and
     write it down for the safe. Without it, whoever carries the computer away can read everything.
   - **Your name and password:** for whoever looks after the computer. Write these down for the safe too.
   - **Anything else to install:** nothing.
4. When it is done, take out the drive and let it start. It asks for the passphrase, and then for the sign-in.

### So that it starts by itself after a power cut

1. In the settings of the computer itself (usually F2 or Delete right after switching on), look for
   **Restore on AC power loss** or a similar name, and choose **Power on**.
2. A locked disk waits for its passphrase. A computer with a TPM chip can open it by itself, as long as it is
   the same computer. In Ubuntu, type:

       sudo apt install clevis-luks clevis-tpm2 clevis-initramfs
       lsblk -f

   In the list, find the line with **crypto_LUKS**, such as nvme0n1p3. Use that name here:

       sudo clevis luks bind -d /dev/nvme0n1p3 tpm2 '{"pcr_ids":"7"}'
       sudo update-initramfs -u -k all

   It asks for the passphrase once more. Start the computer again to try it. If it asks for the passphrase all
   the same, the passphrase still works: type it, and tell the office of the app.

## 2. The app

1. The office of the app gives you one file, **taaluma-school-computer.tar.gz**. Copy it to the second USB drive.
2. Put the drive into the school computer, and type:

       sudo mount /dev/sdb1 /mnt
       tar -xzf /mnt/taaluma-school-computer.tar.gz
       cd taaluma-school-computer
       sudo ./install.sh

   If the first line says that there is no such device, `lsblk` shows the name of the drive.
3. Answer its questions: the name of the school, an email address and a password for the first administrator, and
   a password for the backups. **Write the password of the backups on paper, and lock it in the safe.** Without it
   nobody can open a backup, also not the office of the app. Then it fetches about 1 GB from the internet. On a slow line that takes an hour.
4. If the line breaks, type `sudo ./install.sh` again. It goes on from where it was.

At the end it says **All is well**, and shows the address of this computer.

**For a second school on a slow line:** type `sudo ./install.sh --save-images` on the first school computer. It makes
the file images.tar in the same folder. Take the whole folder on a USB drive of 8 GB: then nothing but a few small
programs has to come from the internet.

## 3. The router

1. In the settings of the router, find **Address reservation** (also called static lease), and let the school
   computer always have the address that the installer showed.
2. If the router has **AP isolation** or a **guest network**, switch it off for the Wi-Fi of the staff: the devices
   must be able to reach the school computer.
3. Give the Wi-Fi a password. Learners should have another Wi-Fi, or none.

## 4. The first device, and the school

1. On a phone or computer on the same Wi-Fi, open **http://taaluma.local**. If it does not open, type the number that
   the installer showed, such as http://192.168.1.10.
2. The page says how to set up that device. Each one needs it once: it must learn to trust the certificate of
   this computer. Without that, phones refuse the camera and work at home.
3. Open the app, and sign in as the administrator. It asks for the details of the school.
4. Open **http://taaluma.local/card**, print it, write the name of the Wi-Fi on it, and hang it up in the staff room.
5. Give the staff their sign-ins: Settings, Users and access.

## 5. The first backup

1. Put one of the two USB drives for the backups into the school computer. What is on it already may stay.
2. In the app, open **Settings, This computer**, and press **Make a backup now**. The first time takes longer, because
   the app itself goes on the drive as well.
3. When it says **Backed up**, the drive can stay. From now on there is a backup every night at 11.

## 6. Try it

1. Pull the internet line out of the router, and leave the router on. Open the app on a phone. It must work as before.
2. Pull the plug of the computer itself, count to ten, and put it back. After some minutes the app must open
   again, without anyone touching the computer.

3. If you have another computer that can be emptied: put the school on it from the USB drive, as described below. Then
   you know that the backup and the password on the paper are right. Switch that computer off again afterwards.

Do this before the school starts to use it.

## 7. The copy online

Only for a school that has internet now and then, and wants it. Parents then see results and fees from home, and the school
is also safe from a fire or a thief.

1. On any phone or computer with internet, open the app online and register the school, if it is not there yet. Do nothing
   else there: what is there is replaced.
2. Open **School computer**, under Settings, and press **Make a code**.
3. At the school, sign in as the administrator, open **This computer**, under Settings, and type the code. The school
   computer needs internet for this. The hotspot of a phone is enough.
4. Wait until it says **The online copy is up to date**. The first time takes some minutes.

From then on it sends by itself whenever there is internet. Three things change:

- **The school code is the one from online.** Parents use it to sign in.
- **Online, everyone signs in as they do at the school,** with the same address and password. The address that
  registered the school online no longer works, unless it has the same one at the school.
- **Nobody can change anything online any more.** A line above each page says so.

Look at **This computer** once a week. If it says that something differs, read what it is before you press the button.

## Looking after it

On the school computer itself:

| Type | For |
|---|---|
| `sudo taaluma status` | Is all well? |
| `sudo taaluma restart` | When something does not work |
| `sudo taaluma stop` | Before the computer is moved |
| `sudo taaluma password` | A new password for someone, also for the administrator |
| `sudo taaluma backup` | A backup now, as the button in the app does |
| `sudo taaluma backup-password` | Another password for the backups. It counts for a drive after the next backup on it |

**Every week:** look at **Settings, This computer**. Take the USB drive out, put the other one in, and keep the first in
another building. An administrator sees a line at the top of every page when there was no backup on a USB drive for two days.

**A new version** comes as a new file. Do step 2 again with it. It makes a backup first, keeps the data, the passwords
and the certificate, and asks nothing.

## If the computer breaks, or is stolen

You need another computer, the newest USB drive, the password of the backups, and internet for a short while.

1. Install Ubuntu on the other computer, as in step 1 above, and connect it to the router with a cable.
2. Put in the drive, and type:

       sudo mount /dev/sdb1 /mnt
       sudo bash /mnt/taaluma-backup/put-back.sh

3. Choose the newest backup, and type the password. When it says **All is well**, the school can go on.
4. In the settings of the router, let the new computer always keep its address.
5. Type again what came after the backup: first the receipts from the paper copies, in the order of their numbers, so
   that each one gets the number that is on the paper.

Phones and computers need nothing. The certificate and the passwords are in the backup too. Never let the old and the new
computer run in the same school at the same time. The same steps are on the drive, in READ ME.

**Something was deleted by mistake** and has to come from a backup: the same command on the school computer itself. Everything
typed after that backup is then missing, so first ask the office of the app.

## What it does not do yet

- **Nothing comes back from the online side:** not the absences that parents report, and not the bus app. That is step 5.
- **A school that is online already** cannot be moved over yet. That is step 6.
- Maps, WhatsApp and report cards by email need the internet, as everywhere.
- **Not tried on a real computer and real phones yet.** It was tried on an emulated computer with Ubuntu 26.04: setting
  it up, an update, a power cut in the middle of the work, a start without internet, the backup, an empty computer
  that takes over, and now joining the online copy, a change, a photo, and the nightly compare, with the real programs
  of the database and the sign-ins, not only a stand-in for them. The locked disk with a TPM chip still has to be
  tried, and the steps for each kind of phone.
