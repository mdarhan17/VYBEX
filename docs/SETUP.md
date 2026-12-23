# Setup

## Android emulator

1. Install [Android Studio](https://developer.android.com/studio) and create a virtual device in Device Manager.
2. In PowerShell, set the SDK location once, then reopen the window:

```powershell
[Environment]::SetEnvironmentVariable('ANDROID_HOME', "$env:LOCALAPPDATA\Android\Sdk", 'User')
```

3. Start the emulator, start the server, then build and open the app:

```powershell
npm run android -w @vybex/mobile
```

The first build takes a while. Later, `npm run dev:mobile` is enough.

If Windows reports paths that are too long, move the project to a short folder such as C:\dev\vybex.

## Your own phone

The phone and the computer must be on the same Wi-Fi.

- **Android:** turn on USB debugging, connect the cable and run `npm run android -w @vybex/mobile`.
- **iPhone:** needs a Mac with Xcode (`npm run ios -w @vybex/mobile`), or a development build from EAS.

The app finds the server at the address of the computer that runs Expo, on port 4000. Windows Firewall must allow Node.js on private networks. To set the address yourself:

```powershell
$env:EXPO_PUBLIC_API_URL = "http://192.168.1.20:4000"
npm run dev:mobile
```

`npm run setup` prints your computer's address.

## MongoDB and Redis

`npm run infra:up` starts both with Docker. To use others, such as MongoDB Atlas, change MONGO_URL and REDIS_URL in .env. Redis must use the `noeviction` memory policy, because the job queue depends on it.

## AI

The default is `AI_PROVIDER=mock`: fixed sample text, labelled as a sample in the app. For real answers, set these in .env and restart the server:

```
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=your key
AI_INPUT_USD_PER_MTOK=price of your model per million input tokens
AI_OUTPUT_USD_PER_MTOK=price of your model per million output tokens
```

`openai` and `ollama` (runs on your own computer) work the same way: see .env.example. The prices are required, because the daily budget is calculated from them.

## Email

Without SMTP_URL, verification codes appear in the app and in the server log. This only works in development. Example: `SMTP_URL=smtps://user:password@smtp.example.com:465`

## Push notifications

1. Run `npx eas-cli init` in apps/mobile. This adds an EAS project id to app.json.
2. Add your Firebase (Android) and Apple push credentials with `npx eas-cli credentials`.
3. Set `EXPO_PUSH_ENABLED=true` in .env, then use a development build on a real phone.

## Google sign-in

1. Open [Google Cloud Console](https://console.cloud.google.com), create a project and set up the consent screen under Google Auth Platform.
2. Create an OAuth client of type **Web application**. Under authorized JavaScript origins add `http://localhost` and `http://localhost:8081`.
3. Put its client ID in .env and restart the server:

```
GOOGLE_CLIENT_IDS=your-web-client-id.apps.googleusercontent.com
```

The Google button now works in the browser preview.

4. **Android:** create a second OAuth client of type Android, with the package name from app.json and the SHA-1 of your signing key. For development builds, find it with:

```powershell
cd apps/mobile/android
./gradlew signingReport
```

You do not need to copy this second ID anywhere. Then build the app again with `npm run android -w @vybex/mobile`, because sign-in adds native code.

5. **iPhone:** create an OAuth client of type iOS and set GOOGLE_IOS_CLIENT_ID to its ID in the environment that builds the app.

The web client ID must stay first in GOOGLE_CLIENT_IDS. The app reads it from the server.

## Apple sign-in

The server checks tokens at /api/auth/apple once APPLE_CLIENT_IDS is set. The button in the app is disabled, because the native screen is not built.
