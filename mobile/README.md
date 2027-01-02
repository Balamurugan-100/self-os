# SelfOS Android

Run `flutter pub get`, then `flutter run` for development. Debug builds use the Android debug key.

## Release signing

The release build uses a PKCS12 keystore with alias `selfos` and the same password for the store and key. Keep an encrypted backup of both files outside the repository. Android requires the same signing certificate for future updates. If switching from the previous debug certificate, sync or back up local data before uninstalling the old app.

From the repository root, run these commands once to configure GitHub Actions. They replace any existing secrets with the same names.

```sh
dir="$HOME/.config/self-os/android"
base64 -w0 "$dir/release.p12" | gh secret set ANDROID_KEYSTORE_BASE64 --repo Balamurugan-100/self-os
printf '%s' "$(cat "$dir/password")" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo Balamurugan-100/self-os
```

The Build Android APK workflow requires both secrets and verifies the APK signature before publishing. To build locally from the mobile directory, run

```sh
ANDROID_KEYSTORE_PASSWORD="$(cat "$HOME/.config/self-os/android/password")" flutter build apk --release
```

Set `ANDROID_KEYSTORE_PATH` to use another absolute path for the same keystore.
