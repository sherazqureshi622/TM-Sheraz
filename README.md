# Glass Tasks (iOS)

Native WKWebView wrapper around the Glass Tasks PWA. Everything runs offline from the app bundle.

## Get the .ipa (no Mac needed)
1. Create a new GitHub repo and upload everything in this folder (keep the `.github` folder).
2. Open the repo, then Actions > "Build IPA" > Run workflow (it also runs on every push).
3. When it finishes (about 3 minutes), download the `GlassTasks-ipa` artifact and unzip it to get `GlassTasks.ipa`.

## Install on iPhone
The IPA is unsigned. Sign and install it with Sideloadly, AltStore or TrollStore using your Apple ID. A free Apple ID works (the app expires after 7 days and needs re-signing).

## If you have a Mac
`brew install xcodegen && xcodegen generate && open GlassTasks.xcodeproj`
