# Troubleshooting

[Português](solucao-de-problemas.md)

Most problems have a simple cause. Below is what to do in each case. If your question isn't about a problem, see the [frequently asked questions](faq.md).

## Windows warns about the app or blocks it

Tino isn't digitally signed. Because of that, SmartScreen may show a warning when you download or open the program. If you downloaded it from the official Tino repository, you can choose to continue. If you don't recognize where the file came from, don't run it.

Smart App Control, common on new Windows 11 computers, is stricter: it blocks unsigned programs it doesn't know yet and has no exception for a single app. In that case, the installer is blocked. Use the portable zip that comes with the same version:

1. Download the `Tino-<version>-win.zip` file from the **Assets** section of the release.
2. Extract it to a folder you can write to, for example `%LOCALAPPDATA%\Programs\Tino`.
3. Open the `Tino.exe` inside the folder.

The zip passes Smart App Control because it carries the original `electron.exe`, a file Windows already knows. The limit is visual: the file's icon and properties show Electron. The window, the tray and the name are still Tino.

The NSIS installer works on computers where Smart App Control is off. With the protection on, Windows blocks the installer and the app it installs.

## Check the download

1. On the [official releases page](https://github.com/pablozr/tino/releases), download `SHA256SUMS.txt` from the **Assets** section of the same version as your installer or zip. Open the text in Notepad.
2. In the download folder, open PowerShell and run only the command for the file you downloaded. Replace the name in the example with the exact file name. For the zip, do this before extracting it.

   ```powershell
   Get-FileHash -Algorithm SHA256 -LiteralPath '.\Tino-Setup-0.1.0.exe' | Select-Object -ExpandProperty Hash
   Get-FileHash -Algorithm SHA256 -LiteralPath '.\Tino-0.1.0-win.zip' | Select-Object -ExpandProperty Hash
   ```

3. Compare the 64 characters with the line for the same file in `SHA256SUMS.txt`. Uppercase and lowercase letters are equivalent. If there is any difference, don't run or extract the file. Download it again from the official page and repeat the check.

The SHA-256 checksum helps detect a download that was changed or is incomplete. It doesn't replace a digital signature.

## The Claude sign-in doesn't work

Tino uses the Claude Code sign-in, with your subscription account. The first time, or if your sign-in has expired:

1. Open Terminal.
2. Run `claude auth login`.
3. Sign in with your Claude subscription account.
4. Come back to Tino.

If Tino still says you aren't signed in, check in Terminal with `claude auth status`. Close Tino and open it again after you sign in.

## The app doesn't open or says the port is in use

Tino uses a local port to talk to the server that reads and saves your courses. If another program is using the same port, the window shows **Tino couldn't start the local server** and says which port is in use.

1. Close the program that is using that port.
2. Choose **Try again**.

If the server stops or the port is in use, the Tino icon near the clock also offers **Try to reconnect the server**. If the server fails for another reason, the same screen offers **Try again**. If the problem continues, quit from the tray and open the app again:

1. Right-click the Tino icon near the clock and choose **Quit**.
2. Open Tino again.

Closing the window with the **X** only hides the app: Tino stays open in the tray, with the server running. To really close it, use **Quit** on the icon.

## Tino is offline

Without a connection, you can still:

- open Tino and see the day's session in **Today**;
- open and read the lessons already saved on your computer;
- keep writing in **Chat**: your draft stays in the message box.

In **Chat**, the message box shows **"You're offline. You can keep writing and send when the connection is back."** and the send button is turned off. When the connection is back, you send the text in the box yourself. Tino doesn't send the draft on its own.

The tutor, the grading of written answers, research and update downloads need the internet. Checking a multiple-choice answer happens on your own computer. See also [The update failed](#the-update-failed).

## The update failed

The installed app looks for updates when it opens and every 4 hours. It downloads the new version in the background and installs it when you leave through **Quit** on the Tino icon while the **Board** or **Settings** is open. Closing the window with the **X** only hides the app and doesn't install the update.

When it is ready, a pop-up offers **Update now**: Tino closes and opens again already updated, and any text you haven't sent is lost. If a reply or a save is in progress, it asks you to wait and try again. **Later** hides the notice until the next time you open the app.

If the check or the download fails, for example because you are offline, the server is down or the file is corrupted, Tino installs nothing. You stay on the current version, with your courses, and it tries again at the next check. To try right away in the installed app, open **Settings → About** and choose **Check for updates**. If that doesn't work, you see **"Couldn't check for updates. Try again."**

The portable zip doesn't update itself: it only tells you when there is a new version. In **Settings → About**, **Check for updates** shows the available version and the link to download it from the release page. To update, download the new zip from the release. Your courses are outside the program folder and aren't affected.

## The Tino screen stopped working or isn't responding

When the app's screen closes on its own or freezes, Tino shows a Windows message box titled **Tino**. The message is **"The Tino screen stopped working."** after a crash or **"The Tino screen isn't responding."** when it freezes. The detail says: **"You can reload the screen or close Tino. Unsaved changes may be lost."** The buttons are **Reload** and **Close**.

**Reload** tries to open the screen again. If the screen is still frozen or doesn't come back, choose **Close** in the message or **Quit** on the Tino icon near the clock, and open Tino again. What was already saved in the courses folder is still there; changes that hadn't been saved yet may be lost.

The failure is also recorded in the diagnostic log, in `%APPDATA%\Tino\diagnostics\server.log`, with the time in UTC and a line such as `renderer unresponsive` or `renderer crashed`. The log doesn't hold your messages, passwords or course content. See [Where your courses and logs are](#where-your-courses-and-logs-are).

## Where your courses and logs are

Your courses are in `C:\Users\<your user name>\Documents\Tino`. This folder is outside the program folder, so updating or uninstalling Tino doesn't delete what you studied.

The technical usage logs are in `%LOCALAPPDATA%\Tino\logs`. They hold technical data about each run, such as the agent's role, model, tokens, estimated cost, time and tool results, without the text of your courses.

The app diagnostics are in `%APPDATA%\Tino\diagnostics`, in the `server.log` file. It records the time in UTC, the state of the local server and the technical reason when the screen crashes or freezes (for example, `renderer unresponsive` or `renderer crashed`). It doesn't hold your messages, passwords or course content either. Tino keeps up to five files of 1 MB each, counting the current one.

In the installed app, **Settings → About** has the **Open courses folder** and **Open logs folder** buttons (the second one opens the diagnostics folder). The [Privacy](privacy.md) page explains what stays on your computer and what is sent.
