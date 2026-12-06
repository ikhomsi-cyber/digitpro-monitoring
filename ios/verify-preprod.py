"""Fail closed unless a compiled iOS preview is separate from the live app."""
from pathlib import Path
import plistlib
import sys

app = Path(sys.argv[1])
expected = {
    app: "fr.digitpro.ios.preprod",
    app / "PlugIns" / "DigitProWidget.appex": "fr.digitpro.ios.preprod.widget",
}
for bundle, identifier in expected.items():
    with (bundle / "Info.plist").open("rb") as file:
        info = plistlib.load(file)
    if info.get("CFBundleIdentifier") != identifier:
        sys.exit(f"Refusing unexpected bundle identifier for {bundle.name}")
    for key in ("SUPABASE_URL", "SUPABASE_ANON_KEY", "DIGITPRO_API_URL", "DIGITPRO_APP_GROUP"):
        if info.get(key):
            sys.exit(f"Refusing configured {key} in {bundle.name}")
if plistlib.loads((app / "Info.plist").read_bytes()).get("CFBundleDisplayName") != "DigitPro Préprod":
    sys.exit("Refusing an app not labeled DigitPro Préprod")
print("Preprod app + widget identifiers and empty API/app group settings verified.")
