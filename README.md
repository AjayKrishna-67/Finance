# Finance: the Vishwa app

Vishwa is an Android app for one person who gives money to people and gets it back in parts. For each person it shows how much you gave, every payment with its date, and how much is still to collect.

Everything stays on your phone. There is no account, no server and no cost. One Excel file is your copy of the data, and the same file brings the data back on a new phone.

The project is named Finance. The app is named Vishwa.

- **If you use the app**, read the first part. It has no technical words.
- **If you work on the code**, go to [For developers](#for-developers).

![The seven screens of Vishwa](docs/design/lending-tracker-design.png)

*This is the design picture. The names and amounts in it are examples.*

These pictures are from the real app on the Android emulator during the automatic test:

| People | One person | Add payment |
| --- | --- | --- |
| ![The People screen](docs/screens/home.png) | ![One person's balance and entries](docs/screens/person.png) | ![Add payment](docs/screens/add-payment.png) |
| **Excel and backup** | **Get your data back** | **Lock** |
| ![Excel and backup](docs/screens/excel-and-backup.png) | ![The restore check of an Excel file](docs/screens/restore.png) | ![The lock screen](docs/screens/lock.png) |

The lock picture was taken after the unlock was cancelled, so it shows "Could not unlock. Try again."

## What you must know first

1. **Your data is only on your phone.** If the phone is lost or broken, or you delete the app, the data is gone. Only an Excel file that you downloaded can bring it back. Download Excel often, and send the file to yourself.
2. **The lock protects only the app's screen.** Anybody who has the Excel file can open it and read it. Send the full file only to yourself.
3. **Notes are not private.** A note that you write on an entry appears in that person's Excel file. Do not write anything there that the person must not read.
4. **Reminders can come late on some phones.** Open the app to see who is late. Do not depend only on reminders.

## What the app does

- Keeps a list of people, with the balance to collect from each one and the total of all.
- Keeps every entry: money given and payments received, with the date, Cash, UPI or Bank, and a note.
- Shows each person's entries like a bank passbook, with the balance after each entry.
- Shows the new balance before you save a payment.
- Keeps one next due date for each person. People who are late come first in the list.
- Reminds you on the due date, and every week to download your Excel file.
- Saves all data in one Excel file, and gets all data back from that file.
- Makes an Excel file for one person, which you can send to that person.
- Can be locked with your fingerprint, or your phone's PIN or pattern.

## The screens

| Screen | What you do there |
| --- | --- |
| Welcome | Only the first time. Choose `Start new`, or `Restore from Excel file` if you used Vishwa before. |
| People | See the total and all people. Search by name or phone. Show all, pending or settled people. Tap `Add person`. |
| One person | See the balance and every entry. Tap `Give money` or `Add payment`. Set the next due date. Tap `This person’s Excel` to make a file for them. The three dots at the top are for editing or deleting the person. |
| Add payment, Give money | Enter the amount, the date and how it was paid. |
| Entries | Every entry of every person, newest first. Find entries by person name, show only money given or only payments, and choose a From and To date. The totals at the top are for the entries shown. Tap an entry to change it. |
| Excel and backup | The `Excel` tab. Download all data, send the last file, or get data back. |
| Settings | Turn the lock and the reminders on or off. Set the reminder time. |
| Lock | Opens only with your fingerprint, or your phone's PIN or pattern. |

To change or delete an entry, tap it in the person's table.

### Rules for amounts and dates

- Amounts are whole rupees, from ₹1 to ₹99,99,99,999.
- A date can be today or earlier. It cannot be in the future.
- A payment cannot be more than the balance. The app tells you why it does not accept an entry.
- When you save a payment, a due date of today or earlier is removed. If there is still a balance and no due date, the app asks for the next one. A later due date stays.
- When you give money to a person who had paid everything, a due date of today or earlier is removed too, because it was for the old money.

## Install the app on your phone

You need a phone with Android 7 or newer. Each new version is tested on an Android 14 emulator, which is a phone that runs on a computer. It is not tested on every brand of phone.

1. Get the file `Vishwa.apk` onto your phone. See [Get the APK from GitHub](#get-the-apk-from-github), or ask the person who looks after the project.
2. Open the file on the phone.
3. Android asks if it may install apps from this place. Allow it, go back and tap `Install`.
4. Google Play Protect may warn you, because the app is not from the Play Store. If the file came from this project, you can choose to install it anyway.
5. Open Vishwa and tap `Start new`.

**To get a newer version**, install the new `Vishwa.apk` over the old one. Do not delete the old app first, because that deletes your data. Download Excel before you update.

## Excel: keep your data safe

### Download

1. Open the `Excel` tab and tap `Download Excel`.
2. The first time, the app asks for a folder. Tap `Choose folder`.
3. Make a new folder named `Vishwa`. It opens by itself. Tap `Use this folder`, then `Allow`. Android does not let an app use the main storage folder itself, or the top of the Download folder, so a folder of its own is needed.
4. The app shows `Excel downloaded` with the name of the file, for example `Vishwa-backup-2026-12-17.xlsx`.

After that the app uses the same folder. A second download on the same day replaces the file of that day. Files of other days stay.

The file of that day is not replaced when it holds something that the new one does not, for example a person or an entry that you deleted since. It is also not replaced when Vishwa did not make it, for example before the app was installed again. Then both files stay, and the new one has the time in its name, for example `Vishwa-backup-2026-12-17-1530.xlsx`. That is the newer file.

**Then tap `Send file` and send the file to yourself**, for example on WhatsApp or Google Drive. A file that is only on the phone is lost together with the phone.

### Get your data back

1. On a new phone, or after you install the app again, tap `Restore from Excel file` on the first screen. If the app is already in use, open the `Excel` tab and tap `Choose Excel file`.
2. Choose your newest `Vishwa-backup` file.
3. The app checks the file and shows how many people and entries are in it, and the balance to collect. Nothing is changed yet.
4. Tap `Restore this data`.

Know this before you restore:

- A restore **replaces** everything in the app. It does not add to it.
- Entries that you added after the file was downloaded are not in it. You must add them again.
- If something in the file is wrong, the app tells you the sheet and the row, and changes nothing.
- The lock, the reminder settings and the chosen folder are not in the file. On a new phone, or after you install the app again, set them again.

### What is inside the file

| Sheet | What it holds |
| --- | --- |
| Summary | For reading. One row for each person: name, phone, given, paid, balance, next due date. The last row is the total. |
| All entries | For reading. Every entry of every person, newest first: name, date, given, paid, how it was paid, and the note. |
| People | All details of each person. The app needs this sheet for a restore. |
| Entries | Every entry, with the person's name beside it. The app needs this sheet for a restore. It takes the names from the People sheet, so changing a name here changes nothing. |
| Info | The app's name, the date and time of the download, and the number of people and entries. |

You can open the file in Excel or Google Sheets to read it. It is better not to change it.

### The file for one person

`This person’s Excel` makes a different file, for example `Statement-Ravi-Kumar-2026-12-17.xlsx`. It has one sheet with that person's name, phone, totals and entries, with the name on each entry row, **and your notes on those entries**. Nobody else is in it. This file cannot bring your data back.

Two people with the same name get two different files: the one added later has a number in the name, for example `Statement-Ravi-2-2026-12-17.xlsx`.

## App lock

- Turn it on the first time you open the app, or later in `Settings`. Your phone must have a PIN, pattern, password or fingerprint. There is no separate password for Vishwa.
- The app asks when you open it, and when you come back after more than one minute.
- Somebody who knows your phone's PIN can open Vishwa too.
- The lock covers only the app's screen. The data on the phone and the Excel files are not encrypted, which means that they are not scrambled.
- When you switch between apps, your phone may show a small picture of the last Vishwa screen, also when the lock is on.

## Reminders

- On a due date you get a message at the reminder time, which is 9:00 AM until you change it. Tap it to open that person. It comes only if the person still has a balance and `Remind me` is on.
- Once a week you get a message to download Excel. A download starts the week again.
- A late person is shown in the list as `5 days late`. The message comes only once, on the due date.

**They can come late, or not at all.** Android decides the exact moment, to save battery. Some brands also stop messages of apps that are closed. If reminders do not come:

1. Open the phone's settings for Vishwa and allow notifications. `Settings` in Vishwa tells you when they are blocked.
2. In the same place, turn off battery saving for Vishwa.
3. If your phone has a setting named auto-start or similar, turn it on for Vishwa.

The names of these settings are different on each phone.

## What version 1 does not do

- It does not add interest, charges or late fees. The balance is always money given minus money paid back.
- It does not keep money that you borrowed from others.
- It does not copy data between two phones, and it has no login.
- It does not make a copy in your Google account. The Excel file is the only copy.
- It is not made for iPhone.
- It is only in English. You can type names and notes in any language.
- It does not encrypt the data or the Excel file, and the file has no password.

---

## For developers

An Expo (React Native) app in TypeScript. Routes are in `app/`, everything else is in `src/`.

### Run it on a PC

You need Node.js (the current LTS version) and Git. You do not need Java or Android Studio for the checks below.

```bash
npm install
npx expo start
```

`npx expo start` needs an emulator, or a phone with an Expo Go version that supports this SDK. Expo Go has not been tested with this app, and notifications and the lock can behave differently there. Use the APK to judge the real app.

### Checks

```bash
npm run typecheck
npm run lint
npm test
npx expo-doctor
npx expo export --platform android --output-dir .expo-export-check
```

The last command proves that the app can be bundled for Android. Delete `.expo-export-check` afterwards.

To run the tests in another time zone in PowerShell: `$env:TZ='America/Los_Angeles'; npm test`.

### GitHub Actions

| Workflow | When it runs | What it does |
| --- | --- | --- |
| `Checks` (`ci.yml`) | Each push to `main` and each pull request | Type check, lint, and the tests in three time zones: UTC, Asia/Kolkata and America/Los_Angeles |
| `Build APK` (`build-apk.yml`) | Each push to `main` that changes more than documents, or by hand | Builds `Vishwa.apk`, then uses that file on an Android 14 emulator |

#### Get the APK from GitHub

1. Sign in to GitHub and open the `Actions` tab of this repository.
2. Choose `Build APK`, then the newest run with a green tick. To start a new one, use `Run workflow`.
3. Under `Artifacts`, download `vishwa-apk`. It is a zip file with `Vishwa.apk` inside. GitHub deletes old artifacts after some time.

The artifact `vishwa-apk` is there as soon as the build is done, even when the emulator test fails after it. Use the file of a run that is fully green.

#### Emulator test

`.github/scripts/e2e.sh` installs the APK, checks that the app opens and is in front, and runs three [Maestro](https://docs.maestro.dev) flows:

| Flow | What it checks |
| --- | --- |
| `.maestro/core.yaml` | First run, add a person, give ₹50,000, take ₹5,000, refuse ₹45,001, edit the person, find the entries in the Entries tab with a filter, open all tabs, restart |
| `.maestro/backup.yaml` | Download Excel into a new folder with Android's own picker, download again on the same day, delete the app's data, restore from the file, check the person and the balance |
| `.maestro/lock.yaml` | Turn on the lock with a phone PIN, restart, see the lock, cancel, unlock with the PIN |

The run fails when a flow fails, and also when the phone's log shows that the app crashed or stopped responding. Error popups of the emulator's other apps are turned off, because they cover the app. The emulator's home screen app is turned off too, because it can freeze while the emulator starts, and the flows never use it. The emulator's clock is set to early morning in India, when it is still yesterday in UTC, so that a wrong date would be seen.

Screenshots, the Maestro output and the phone's log are in the artifact `e2e-screenshots`, also after a failure.

The flows **delete the app's data**, so run them only on an emulator. With Maestro 2.14.0 installed:

```bash
maestro test .maestro/core.yaml
```

`backup.yaml` also needs the name that Android's file picker shows for the phone's storage, and an emulator without a folder named `Vishwa`:

```bash
maestro test -e STORAGE="$(adb shell settings get global device_name)" .maestro/backup.yaml
```

`lock.yaml` needs a phone PIN. Remove it afterwards:

```bash
adb shell locksettings set-pin 1234
maestro test .maestro/lock.yaml
adb shell locksettings clear --old 1234
```

### What the tests cover

- **Unit tests:** amounts, dates, balances, due dates, the reason why a payment is refused, when the app locks, and when reminders are planned.
- **Database tests:** the real SQL runs on the SQLite of Node.js, with a restore that breaks off in the middle.
- **Excel tests:** a file is built, read back and compared. Broken files, other files and files saved again by a spreadsheet app are covered too.
- **Screen tests:** every screen, and the main path through the real routes. Double taps must not save twice. Phone functions are replaced by stand-ins here.
- **Emulator flows:** the installed APK with Android's real database, folder picker, file picker and PIN screen.

Not tested automatically:

- a real fingerprint or face
- whether a reminder comes on time, above all on brands that stop closed apps
- sending a file through WhatsApp, Google Drive or another app
- the folder and file pickers of phone brands that change them
- Android versions other than 14

### How the data is stored

SQLite on the phone, with three tables:

- `people`: name, phone, next due date and reminder on or off
- `entries`: person, `given` or `paid`, amount, date, mode and note
- `settings`: keys and values

The balance is never stored. It is always the sum of money given minus the sum of payments. Amounts are whole rupees. Dates are calendar dates on the phone's own clock (`YYYY-MM-DD`), not moments in time.

A restore replaces all people and entries in one transaction, so it happens completely or not at all. The table versions are in `src/db/migrate.ts`. The version of the Excel format is in `src/excel/backup.ts`.

The app's code makes no network requests. The APK does hold Android's internet permission, which comes with the Expo project template. `allowBackup` is off, so Android does not copy the records to a Google account and an old copy cannot come back after a new install. The storage permissions are removed, because files go only through Android's own pickers.

### Project structure

```
app/                  routes, thin wrappers around the screens
src/domain/           rules for money, dates, balances and due dates (no React Native)
src/db/               database, migrations and all queries
src/excel/            build and read the Excel files
src/platform/         files, notifications and the lock
src/screens/          one file for each screen, and their parts
src/ui/               colours, fonts and shared components
src/testing/          helpers and example data for tests
.maestro/             emulator flows
.github/              workflows and the emulator script
assets/               app icons, drawn by scripts/make-icons.mjs
docs/design/          the design
```

Tests are beside the code they test. Tests of routes are in `src/testing/`, because every file in `app/` becomes a route.

### Built with

| Part | Package and version |
| --- | --- |
| App | Expo 58.1, React Native 0.88.2, React 19.3.0 |
| Language | TypeScript 6.0 |
| Routes | expo-router 58.1 |
| Database | expo-sqlite 58.0 |
| Reminders | expo-notifications 58.1 |
| Lock | expo-local-authentication 58.0 |
| Files | expo-file-system 58.0, expo-document-picker 58.0, expo-sharing 58.0 |
| Excel | SheetJS (`xlsx`) 0.20.3, from the SheetJS site |
| Calendar and clock | @react-native-community/datetimepicker 9.2.1 |
| Letters | Anek Latin (SIL Open Font License) |
| Tests | Jest 30.5, jest-expo 58.0, React Native Testing Library 14.1, Maestro 2.14.0 |

The exact versions are in `package.json` and `package-lock.json`.

### Signing

The APK is a release build, but it is signed with the debug key of the Expo project template. That is enough to install it on your own phone. It cannot go to the Play Store.

Everybody has that key. Anybody could build a changed app that Android accepts as an update of this one, so install only an APK that came from this repository. Before you give the app to other people, sign it with your own key. A phone does not accept an APK with a new key over the old one: download Excel, delete the old app, install the new one and restore.
