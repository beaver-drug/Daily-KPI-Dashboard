# Raspberry Pi kiosk setup (Beaver Drug)

These steps put the scorecard full screen on the TV and make it come back by itself after a reboot, a power cut or a Wi-Fi drop.

**Dashboard URL:** https://beaver-drug.github.io/Daily-KPI-Dashboard/

## What you need
- A Raspberry Pi (model 4 or 5 is ideal), its power supply, a microSD card (16 GB or more) and an HDMI cable (a Pi 4 or 5 needs a micro-HDMI to HDMI cable or adapter).
- A USB keyboard (and a mouse if you like) for setup. Wi-Fi name and password, or an Ethernet cable.
- A computer to prepare the SD card.

## 0. Put the operating system on the SD card (one time, on your computer)
1. Install **Raspberry Pi Imager** from raspberrypi.com/software.
2. Choose your Pi model, then **Raspberry Pi OS (64-bit)**, the version **with desktop**, then pick the SD card.
3. When it asks to customize settings, set a username and password, enter the **Wi-Fi** name and password, set the **time zone to America/Denver** and turn on **SSH** if you want remote access later. Write the username down.
4. Write the card, put it in the Pi, connect the TV, keyboard and power.

## 1. Basic settings (one time, on the Pi)
Open a terminal and run:

```bash
sudo raspi-config
```

| Menu | Setting | Why |
|---|---|---|
| **System Options → Boot / Auto Login** | *Desktop Autologin* | The Pi boots straight to the desktop with no password prompt. |
| **Display Options → Screen Blanking** | *No* | The Pi never turns the screen off. The page has its own after-hours screensaver. |
| **Localisation Options → Timezone** | *America → Denver* | **Important.** The 8 AM / 7 PM schedule and the clock use the Pi's time zone. |
| **Advanced Options → Wayland** | *labwc* | The desktop the autostart step below expects. |
| **Interface Options → SSH** | *Enable* (optional) | Lets you manage the Pi from another computer later. |

Choose **Finish** and let it reboot.

## 2. Install the launcher
```bash
curl -fsSL https://beaver-drug.github.io/Daily-KPI-Dashboard/kiosk/kiosk.sh -o ~/kiosk.sh
```
```bash
chmod +x ~/kiosk.sh
```
The launcher waits for the internet, opens Chromium full screen, reopens it within 5 seconds if it crashes, and hides the "didn't shut down correctly" bar after a power cut.

## 3. Start it automatically on boot
```bash
mkdir -p ~/.config/labwc && echo '~/kiosk.sh &' >> ~/.config/labwc/autostart
```
Then reboot:
```bash
sudo reboot
```
The Pi should boot straight into the scorecard.

## 4. Check it
- **8 AM to 7 PM:** the dashboard shows and the mouse cursor is hidden.
- **After hours:** the screensaver shows the logo and clock, drifting slightly every minute.
- **The header pill** is blue ("Data through ...") when the data is current. It turns amber if the nightly update is late and red if the page can't reach the data.
- To check either view on any computer, add `?mode=screensaver` or `?mode=dashboard` to the URL.

## What happens on its own
| Situation | What the screen does |
|---|---|
| New data overnight | The page re-reads the numbers every 10 minutes. |
| Design changes pushed to GitHub | The page reloads itself at 3 AM. |
| Wi-Fi drops | The last numbers stay on screen and the pill turns red until it is back. |
| Power cut | The Pi boots, waits for Wi-Fi and reopens the page. |
| Someone taps the screensaver | The dashboard shows for 2 minutes, then the screensaver returns. |

## Changing or stopping it later
- **Change the hours:** edit `SHOW_FROM` / `SHOW_UNTIL` at the top of `assets/app.js` in GitHub. The TV picks it up at 3 AM.
- **Get back to the desktop:** press `Ctrl+Alt+T`, then run `pkill -f kiosk.sh; pkill chromium`.
- **Turn the kiosk off for good:** delete the `~/kiosk.sh &` line from `~/.config/labwc/autostart`.

## Troubleshooting
- **Black screen or desktop, no browser:** run `~/kiosk.sh` in a terminal and read the error.
- **Schedule off by hours:** the time zone isn't America/Denver. Redo step 1.
- **Soft or sluggish picture on a 4K TV:** open **Screen Configuration**, set 1920x1080 and Apply.
- **Older Raspberry Pi OS (Bullseye / X11):** put `@/home/<username>/kiosk.sh` in `~/.config/lxsession/LXDE-pi/autostart` instead of step 3.
