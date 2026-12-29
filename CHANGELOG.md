# Changelog

This file records public Nedra releases.

## [6.2.0] - 2026-12-29

### Browser extension

- Connecting works as in Desktop: **Connect** opens your Nedra site, you choose **Allow** there, and the browser is connected and ready to fill. Both clients use the same approval screen, and **Deny** is now offered for the extension too.
- A browser that was never allowed, or was revoked, can no longer sign in with the username and master password alone. Allow it on the site first.
- The extension settings show one next step at a time: connect, waiting for approval, or connected.

**After updating**, install the 6.2.0 extension and connect it once more. It needs a 6.2.0 server.

## [6.1.0] - 2026-12-29

### Entries

- With no entry open, the list takes the full width and shows login, site, folder and date of change. The password check also shows the issue.
- An open entry fills the pane: sign-in data on one side, folder, access, tags and history on the other. Access shows everyone who can see the entry, directly or through its folder.
- Access management and password history open beside the entry instead of replacing it.
- Access can be granted while creating an entry. The form also shows who gets the entry through the chosen folder.

### Fixed

- Signing in after a lock returns to the folder, favorites, password check, trash, group or settings section that was open. In 6.0.0 it opened **All entries** instead.
- A revoked browser extension can connect again with the username and master password. In 6.0.0 that browser was refused for 30 days.
- Desktop: a wrong password is reported before the backup file is chosen, and closing the save window is no longer shown as an error.
- Desktop: after switching to the local vault, the last server address stays filled in and the server can still be forgotten.
- Desktop: windows fit small screens, and the start screen no longer says that the server window is closed when none was open.

## [6.0.0] - 2026-12-28

### Breaking: hardware security keys and device unlock removed

- Removed voluntary security keys (WebAuthn/FIDO2, passkeys) and device unlock (Touch ID and other biometric unlock) from the server, web app, Desktop, CLI and browser extension. The master password, recovery and administrator-assisted access reset are the only ways to open a vault.
- Removed the `WEBAUTHN_RP_IDS` and `NEDRA_SECURITY_KEY_RP_ID` settings and the native security-key and biometric dependencies.
- Moved the database from schema 10 to schema 11, which drops the stored key and device-unlock data. There is no compatibility path: clients and servers older than 6.0.0 are not supported, and a schema 11 vault cannot be opened by 5.x.

### Persistent client connections

- Desktop and browser-extension connections are now stored on the server (schema 11 table `client_connections`) and listed on the new **Connections** screen, with rename, revoke and revoke-all-others. Revoking ends the connection's open sessions at once; for a browser extension it also blocks new unlocks from that browser.
- Desktop connects to a server once by instance link and approval. Later launches reconnect without the link or the Connect button and open the sign-in form for username and master password. The grant is kept in the operating system's credential store; without one, Desktop asks for approval on every launch. **Forget this server** revokes the connection and removes the stored grant.
- Desktop approval no longer copies an open web session, so Desktop now asks for the master password. Older Desktop builds are refused by a 6.0.0 server.
- Removed the old extension session list endpoints, the Desktop revoke on the approval page and the Desktop approval that opened a session. Connections made before 6.0.0 were in memory only: each browser unlocks once and each Desktop connects once.

### Reworked interface

- Viewing, editing, access and password history of an entry open beside the list instead of in dialogs. Entries can be renamed, and unsaved edits are kept until the vault locks.
- Moving entries to trash or to another folder runs at once with **Undo**. Confirmation remains for actions that cannot be undone.
- All entries, favorites, password check, trash and each folder have their own address. Password, recovery, connections, import, backup and updates are sections of **Settings**.
- **Breaking:** addresses such as `/account/password`, `/entries/new` and `/updates` are removed without redirects.

## [5.0.8] - 2026-11-30

- Kept frequent vault row actions stable from the first frame instead of adding them after layout measurement.
- Reworked the entry password generator into a compact, explicit flow for length, character sets, generation and undo.

## [5.0.7] - 2026-11-27

- Moved bulk-selection actions above the vault list and open entry, keeping them usable without narrowing the entry details.
- Widened the open entry panel and gave its back button breathing room.

## [5.0.6] - 2026-11-24

- Reworked mobile account security: security keys and recovery have separate pages, with focused actions, confirmations, loading and retry states.
- Moved the mobile navigation drawer to the right, keeping the Nedra mark on the left.
- Improved vault and trash selection with permission-aware bulk actions and clearer destructive confirmations; exposed frequent row actions when there is room.
- Corrected web and Desktop update status when no newer version is available, and restored spacing below settings tabs.

## [5.0.5] - 2026-11-24

- Fixed MCP entry creation in shared folders. Service accounts can select an existing writable folder by name, including folders shared through a group. Ambiguous names require a folder ID; failed selections leave the vault unchanged.

## [5.0.4] - 2026-11-22

- Improved Russian wording across the web vault, Desktop connection and security-key states.
- Localized the browser extension's popup, settings, filling feedback and known connection errors; preserved server-provided diagnostics.
- Added Russian labels for macOS application menus and a Russian option for the Windows installer.

## [5.0.3] - 2026-11-22

- Use a reserved example domain in the Desktop connection form and setup guide.

## [5.0.2] - 2026-11-22

- Added Desktop connection to an existing Nedra server through explicit approval in the system browser, without entering server credentials in Desktop.
- Added server-side connection revocation and a reconnect-only state when access ends, while retaining the local vault and ordinary web login.

## [5.0.1] - 2026-11-21

- Aligned server and browser-extension URL matching for control characters and invalid addresses.
- Improved manual update error reporting and recovery in the web interface.
- Simplified unused code and removed the retired test harnesses without changing the Nedra 5 storage or backup formats.

## [5.0.0] - 2026-11-17

### Independent product boundary

- Established Nedra as the only product identity across the web app, desktop application, browser extension, CLI, MCP server, installers, packages, images, update metadata, SBOMs, storage, protocols, and documentation.
- Introduced the Nedra 5 cryptographic domain, vault format 3, backup format 3, SQLite application id `0x4E454452`, schema 10, `com.nedra.desktop`, new browser-extension identities, Nedra-only storage names, and Nedra-only release artifacts.
- Removed compatibility aliases, old-format backup import, retired-client middleware, transitional update artifacts, and runtime fallback paths.
- Defined the previous installation boundary as a one-time offline conversion with checked snapshots and paired rollback, not a transitional release.

### Vault and access

- Multi-user accounts, groups, folders, explicit and expiring read/write grants, session revocation, administrator-assisted reset, and independent MCP service permissions.
- AES-256-GCM encrypted entries, names, history, TOTP secrets, custom fields, favorites, attachments, settings, and authenticated portable backups.
- Voluntary security keys, recovery codes, browser device unlock, and private native Touch ID/Secure Enclave operations.
- Bulk move, trash, restore, purge, filters, context actions, keyboard operations, and guarded undo receipts.

### Clients and delivery

- Responsive Gravity UI web application without MUI compatibility layers.
- Chromium and Firefox extension with server and native desktop transports.
- Tauri desktop applications for macOS, Windows, and Linux, including native packaging and signed update verification.
- Multi-architecture container images with deterministic CycloneDX SBOMs, BuildKit provenance, and keyless cosign signatures.
- Checked installation snapshots, integrity verification, rollback gates, and reproducible release manifests.

[5.0.8]: https://github.com/WEBzaytsev/Nedra/releases/tag/v5.0.8
[5.0.7]: https://github.com/WEBzaytsev/Nedra/releases/tag/v5.0.7
[5.0.6]: https://github.com/WEBzaytsev/Nedra/releases/tag/v5.0.6
[5.0.5]: https://github.com/WEBzaytsev/Nedra/releases/tag/v5.0.5
[5.0.4]: https://github.com/WEBzaytsev/Nedra/releases/tag/v5.0.4
[5.0.2]: https://github.com/WEBzaytsev/Nedra/releases/tag/v5.0.2
[5.0.1]: https://github.com/WEBzaytsev/Nedra/releases/tag/v5.0.1
[5.0.0]: https://github.com/WEBzaytsev/Nedra/releases/tag/v5.0.0
