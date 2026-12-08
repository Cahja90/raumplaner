# Urheberschaftsnachweis: raumplaner

**Urheber:** Alexander (GitHub: Cahja90)
**Datum:** 2026-12-08

Dieser Nachweis hält den Stand des Projekts **raumplaner** zum Datum 2026-12-08 fest. Die komplette bisherige Git-Historie mit den ursprünglichen Daten bleibt unverändert; es wurde nichts umgeschrieben.

## Fingerabdrücke des Stands (Basis-Commit vor diesem Nachweis)

| Wert | Hash |
|---|---|
| Commit | `03c09f654fa9d89736280432007390e637132bd3` |
| Tree | `7d00917f5129bedfaeb53f6eac9035bf0762e954` |
| SHA-256 von `git archive --format=tar HEAD` (Git 2.54.0.windows.1) | `5502cb5747229b9afe05dd6fcdf6c5714878bd1556a33dc4be8afab9663c270d` |

Die Datei `URHEBERSCHAFT.sha256` enthält genau diese Archiv-Hash-Zeile (ohne Zeilenumbruch). `URHEBERSCHAFT.sha256.ots` ist der dazugehörige OpenTimestamps-Beweis.

## Prüfen

1. **Signatur:** Der Nachweis-Commit und der Tag `urheberschaft-2026-12-08` sind mit Alexanders SSH-Signierschlüssel signiert (Fingerabdruck `SHA256:76MRS1r860afs6rzugSA8JI7ywRnBASE4WFziEiBDcA`). Öffentlicher Schlüssel: https://api.github.com/users/Cahja90/ssh_signing_keys . Lokal: `git verify-tag urheberschaft-2026-12-08` und `git verify-commit urheberschaft-2026-12-08^{commit}` (mit passender `gpg.ssh.allowedSignersFile`). Auf GitHub erscheint der Commit als *Verified*.
2. **Stand:** `git archive --format=tar 03c09f654fa9d89736280432007390e637132bd3 | sha256sum` ergibt den oben genannten SHA-256. Der Tree-Hash `7d00917f5129bedfaeb53f6eac9035bf0762e954` ist unabhängig von Git-Version und Tar-Format und damit der robustere Vergleichswert.
3. **Zeitstempel:** Die Datei unverändert aus dem Repo holen (`git show urheberschaft-2026-12-08:URHEBERSCHAFT.sha256 > URHEBERSCHAFT.sha256`, damit keine Zeilenenden umgewandelt werden) und `ots verify URHEBERSCHAFT.sha256.ots` ausführen. Der Zeitstempel ist zunächst nur bei den OpenTimestamps-Kalendern hinterlegt; sobald Bitcoin ihn bestätigt hat (meist einige Stunden), mit `ots upgrade URHEBERSCHAFT.sha256.ots` vervollständigen.

## Hinweis

Ein Hash allein beweist nur, dass ein Stand zu einem Zeitpunkt existierte. Zusammen mit der Signatur (Schlüssel gehört zum GitHub-Konto Cahja90) ergibt sich ein belastbarer Nachweis. Frühere Commits sind nicht nachträglich signiert.