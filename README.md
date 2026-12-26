<div align="center">

# DCM WEBKIT HOST

<img src="includes/assets/icons/dcm-logo.svg" width="180" alt="DCM WEBKIT HOST Logo">

**Personalized DCM visual edition of WebKitty — a modular collection of WebKit-based exploit chains for the PlayStation 4.**

Visual identity, design and personalization by **DCM**. Built on the original [WebKitty](https://github.com/ArabPixel/WebKitty) engine by ArabPixel.

*(Formerly known as PSFree Enhanced)*

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
![DCM WEBKIT HOST](https://img.shields.io/badge/DCM-WEBKIT_HOST-087BFF)
![Powered by WebKitty](https://img.shields.io/badge/engine-WebKitty-853BFF)

[Features](#features) • [Firmware Compatibility](#supported-by-this-repository) • [Deployment](#deployment--hosting) • [Screenshots](#screenshots) • [Contributing](#contribution) • [Credits](#credits)

</div>

---

## Features

### Core Exploit & Execution
- **Auto-detection:** Automatically detects console type and firmware version.
- **WebKit Exploits:** Entry point via the console's web browser.
- **Kernel Exploits:** Escalates privileges to kernel level.
- **Payload Loader:** After successful kernel exploitation, payloads or listens for incoming payloads on port `9020`.
- **Barebone Jailbreak Experience option:** Executes the exploit in a minimal DOM footprint and automatically redirects back to the main page upon completion.
- **Firmware-Based Caching:** Caches *only* what your specific firmware version requires instead of caching everything offline.

### Interface & Customization
- **DCM Visual System:** Deep-space control-deck interface with DCM Astra, DCM Nova and DCM Sakura color themes, plus dashboard and compact layouts.
- **Themes & Layouts:** Customizable layout modes with independent theme options.
- **HEN Flavor Selector:** Toggle between **HEN**, **nexHEN** and **GoldHEN**, with integrated GoldHEN version selection.
- **Descriptive Payload Selection:** Clear descriptions and unsupported payload loading protection.
- **Multilingual Support:** Dynamic language switcher.

### Advanced Local & Network Features
Offers expanded functionality when hosted locally on a PC or PS4 using **[PS4-Websrv](https://github.com/ArabPixel/ps4-websrv)**:
- **Network Scanner:** Ability to scan the local network to find the PS4.
- **Remote Payload Delivery:** Send the available or custom payloads from any smart device directly to the PS4.

---

## Supported by this Repository

This table indicates firmware versions for which the *current version* of this repository provides a functional and tested exploit chain.

| Userland | Kernel | Firmware |
| :--- | :---: | :--- |
| **Have A Bad Time & <br> Stack Unitialized Read** | Bpf Double Free | 4.50 - 5.07 |
| **Bad Hoist** | sleirsgoevy's kexploit | 6.70 - 6.72 |
| **CSSFontFace** | Afterglow | 6.00 - 6.72 |
| **PSFree** | Lapse | 7.00 - 9.60 |
| **CSSFontFace** | Lapse | 7.00 - 11.02 |
| **CSSFontFace** | Netctrl | 9.00 - 11.02 |
| **Wobkot (Slopkit)**      | Lapse |   9.00 - 12.02 |
| **Wobkot (Slopkit)**      | Afterglow |   9.00 - 14.02 |
| **Slopkit**     | Lapse  |  10.00 - 12.02 |
| **Slopkit**     | Netctrl  |  12.50 - 13.00 |
| **Slopkit**     | Relapse  |  12.50 - 13.52 |
| **Slopkit**     | Afterglow  |  14.00 - 14.02 |
| **Slopkit**     | Blackpool  |  14.04 |
| **-**     | -  |  14.05 |
| **HEN Payload Loader** | - | 5.05 - latest |

---

## Deployment & Hosting

### Option 1: Deploy on Netlify
1. Connect this repository to Netlify. The included `netlify.toml` runs `npm run build` and publishes the generated `dist/` directory (the build transpiles `jailbreak.js` and copies the complete site into `dist/`).
2. Without connecting Git, you can also run `npm install` and `npm run build` locally and drag the resulting `dist/` folder into Netlify Drop.
3. To use your own domain, open **Domain management** in Netlify and add it there (Netlify gives you the DNS target, for example `your-site.netlify.app`; if you use a subdomain, create a CNAME record pointing to that target in your DNS provider). No `CNAME` file is needed in the repository, and Netlify issues the HTTPS certificate automatically.
4. Open the generated Netlify URL (or your custom domain) in the PS4 web browser. Nothing in the site redirects to the original WebKitty host.

### Option 2: Local Hosting (PC / PS4 Server)
1. Clone the repository:
   ```bash
   git clone https://github.com/Carloskun1/davidmazo2027.git
   ```
2. Serve the directory using any standard Web server (e.g., Nginx, Apache, Python HTTP server, or **[PS4-Websrv](https://github.com/ArabPixel/ps4-websrv)**).
3. Open the browser on your PS4, that's it!

---

## TODO List
- [ ] Support lower firmwares by adding other exploits

---

## Screenshots

<details>
<summary><b>📸 Click here to view Screenshots & Previews</b></summary>
<br>

<table align="center" style="border: none;">
  <tr>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/default-layout-1.png" width="350" alt="Default Layout: Initial Screen">
      <br>
      <b>Default Layout: Initial Screen</b>
    </td>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/default-layout-2.png" width="350" alt="Default Layout: Exploit Screen">
      <br>
      <b>Default Layout: Exploit Screen</b>
    </td>
  </tr>
  <tr>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/compact-layout.png" width="350" alt="Compact Layout (Combined)">
      <br>
      <b>Compact Layout (Combined)</b>
    </td>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/compact-layout-vibrant.png" width="350" alt="Compact Layout (Combined, Vibrant)">
      <br>
      <b>Compact Layout (Vibrant)</b>
    </td>
  </tr>
  <tr>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/settings-vibrant.png" width="350" alt="Settings">
      <br>
      <b>Settings</b>
    </td>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/about-vibrant.png" width="350" alt="About">
      <br>
      <b>About</b>
    </td>
  </tr>
  <tr>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/customization-vibrant.png" width="350" alt="Customization">
      <br>
      <b>Customization</b>
    </td>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/about-catppuccino.png" width="350" alt="About Catppuccino">
      <br>
      <b>About Catppuccino</b>
    </td>
  </tr>
  <tr>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/catppuccino-layout-1.png" width="350" alt="Catppuccino">
      <br>
      <b>Catppuccino: Initial Screen</b>
    </td>
    <td align="center" style="border: none;">
      <img src="includes/assets/showcase/catppuccino-layout-2.png" width="350" alt="Catppuccino">
      <br>
      <b>Catppuccino: Exploit Screen</b>
    </td>
  </tr>
</table>

</details>

---

## Contribution

You can contribute to WebKitty by:
- Creating pull requests for new translations in the [`languages` folder](includes/js/languages).
- Modifying, updating, or implementing new host features.
- Reporting bugs or suggesting enhancements via [issues](https://github.com/ArabPixel/WebKitty/issues/new).
- In case your PR has edits inside `jailbreak.js` file, do not forget to generate `jailbreak-legacy.js` by typing
```
npm install # in case you didn't install them already.
npm run build
```

> **Important:** If your PR includes a new file, don't forget to add it to the respective firmware-based manifest files!

---

## Copyright and Authors

AGPL-3.0-or-later (see [LICENSE](LICENSE)). Original WebKitty engine © ArabPixel and contributors. DCM WEBKIT HOST visual identity, design and personalization by DCM. Part of this repo belongs to the group `anonymous`. We refer to anonymous contributors as "anonymous" as well.

---

## Credits in no particular order
- **DCM:** Visual identity, interface redesign and personalization of DCM WEBKIT HOST, built on the original WebKitty engine.
- **ArabPixel:** Original WebKitty host, interface base and project structure.
- **abc:** For PSFree userland and Lapse kernel exploits.
- **Al-Azif:** For the modular (multi-file) PSFree Lapse and AIO workaround implementations.
- **anonymous:** For PS4 firmware kernel dumps.
- **Dr.Yenyen:** For intensive multi-firmware testing.
- **Feyzee61:** For the PSFree lapse bundle (single file) and 6.7x exploit implementations.
- **Fire30:** For Bad Hoist userland exploit.
- **GattoDev:** For the WebKitty logo.
- **Jordy and Sonic-Iso:** Original AI Slopkit project.
- **Nathan Fargo and ufm42:** For CSSFontFace userland exploit.
- **Payload developers:** For their payloads.
- **Nazky:** For being the first host I took a peek at.
- **qwertyoruiopz:** for BPF Double Free
- **Raw Game:** For AI implementing a PS4 port for the Slopkit Lapse and Netctrl and also SlopKit Relapse.
- **sleirsgoevy:** For 6.7x kernel exploit. 
- **TheFlow:** For Netctrl kernel exploit.
- **ufm42:** For CSSFontFace Netctrl and Lapse and Wobkot Lapse and Afterglow implementations.
- **m0zz:** For slopkit afterglow AI implementation
- **saudid0s and Mansour:** For slopkit blackpool AI implementation
- **Mansour:** for the source of 14.05 jailbreak

Check the appropriate files for any **extra** contributors. Unless otherwise stated, everything here can also be credited to us.
