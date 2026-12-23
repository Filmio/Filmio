"""Maakt flarestore.json: de lijst waarin FlareStore (en AltStore/SideStore) nieuwe versies van Watchtivo vindt.
gebruik: python3 flarestore.py <app.ipa> <Info.plist>"""
import datetime, json, os, plistlib, re, sys

REPO = os.environ.get("GITHUB_REPOSITORY", "Watchtivo/Watchtivo")
RAW = f"https://raw.githubusercontent.com/{REPO}/main"
info = plistlib.load(open(sys.argv[2], "rb"))
version = info["CFBundleShortVersionString"]

# Wat er nieuw is, uit de versielijst van de app
log = open("expo/src/lib/changelog.ts", encoding="utf-8").read()
part = log.split(f"version: '{version}'", 1)[-1].split("version: '", 1)[0]
notes = "\n".join("- " + t for t in re.findall(r'\{ title: "([^"]+)"', part)) or f"Watchtivo {version}"

entry = {
    "version": version,
    "buildVersion": str(info["CFBundleVersion"]),
    "date": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "localizedDescription": notes,
    "downloadURL": f"https://github.com/{REPO}/releases/download/v{version}/Watchtivo.ipa",
    "size": os.path.getsize(sys.argv[1]),
    "minOSVersion": info.get("MinimumOSVersion", "17.4"),
}
text = "Films, series en live tv uit je eigen playlist, op een plek."
json.dump({
    "name": "Watchtivo",
    "identifier": "com.watchtivo.source",
    "subtitle": text,
    "iconURL": f"{RAW}/expo/assets/icon.png",
    "website": f"https://github.com/{REPO}",
    "tintColor": "#1B2A6B",
    "featuredApps": [info["CFBundleIdentifier"]],
    "apps": [{
        "name": "Watchtivo",
        "bundleIdentifier": info["CFBundleIdentifier"],
        "developerName": "Watchtivo",
        "subtitle": text,
        "localizedDescription": text + " Watchtivo levert zelf geen content; je gebruikt je eigen playlist.",
        "iconURL": f"{RAW}/expo/assets/icon.png",
        "tintColor": "#1B2A6B",
        "category": "entertainment",
        "screenshotURLs": [],
        # Ook los vermeld, voor apps die de oudere opmaak lezen
        "version": version, "versionDate": entry["date"], "versionDescription": notes, "downloadURL": entry["downloadURL"], "size": entry["size"],
        "versions": [entry],
        "appPermissions": {"entitlements": [], "privacy": {k: str(v) for k, v in info.items() if k.startswith("NS") and k.endswith("UsageDescription")}},
    }],
    "news": [],
}, sys.stdout, ensure_ascii=False, indent=2)
