# Oratory

Oratory is a public-speaking practice app developed for the research project **Implementing a Web Application for Enhancing Public Speaking Evaluation using Facial Expression Analysis**. It gives speakers feedback on visible facial cues during live practice or from an existing video.

## What you can do

- Practice for a job interview, presentation, stand-up comedy set, or a custom scenario. Choose focus goals and use the live coach, timer, notes, and PDF slides.
- Analyze an MP4 or WebM recording and review its expression timeline, scores, and suggested exercises.
- Sign in to save reports and review feedback and progress over time.

## Run locally

You need Git, Node.js 22 or 24 with npm, a Firebase project, and a current browser. Live practice also needs a webcam and camera permission. Use localhost for local testing or HTTPS when hosting.

```bash
git clone https://github.com/JanudiRisaka/oratory.git
cd oratory
npm ci
```

1. In the [Firebase Console](https://console.firebase.google.com/), create a project and register a Web app. Copy the Firebase Web app settings from **Project settings → General**.
2. Enable **Email/Password** in **Authentication → Sign-in method**. In **Authentication → Settings → Authorized domains**, add `localhost` for local testing and the app's hostname for deployment as needed.
3. Create a **Cloud Firestore** database. In its **Rules** tab, publish the rules from [firestore.rules](firestore.rules) for a dedicated Oratory project. They scope each account to its own documents. If you share a Firebase project with other apps, integrate the rules with the existing configuration.
4. Copy [.env.example](.env.example) to `.env.local` and fill in the Firebase settings. The Firebase analytics measurement ID is optional. The Gemini and YouTube settings are also optional.

PowerShell copy command:

```powershell
Copy-Item .env.example .env.local
```

macOS or Linux copy command:

```bash
cp .env.example .env.local
```

Start the app and open [http://localhost:3000](http://localhost:3000).

```bash
npm run dev
```

| Optional setting | Purpose |
| --- | --- |
| `GOOGLE_GEMINI_API_KEY` and `GOOGLE_GEMINI_MODEL` | Generate speaking tips. Set both using a model available to your Gemini project. Oratory serves a built-in tip when Gemini is unconfigured or unavailable. |
| `YOUTUBE_API_KEY` | Include YouTube search results in Resources. Enable YouTube Data API v3 for the key's Google Cloud project. |

Keep Gemini and YouTube keys in the server environment. Firebase Web settings are included in the browser build. Configure them before running the development server or building for production.

## How it works

| Directory | Purpose |
| --- | --- |
| [app/](app/) | Next.js App Router pages and the speech-tip and resources endpoints |
| [features/facial-analysis/](features/facial-analysis/) | MediaPipe facial landmarks for live practice and ONNX Runtime Web for uploaded video |
| [lib/firebase/](lib/firebase/) | Firebase Authentication and Firestore services |
| [public/models/](public/models/) and [public/wasm/](public/wasm/) | ONNX model and WebAssembly assets used for video analysis |
| [api/](api/) | Standalone Flask/Keras prediction prototype. The Next.js app runs independently of it. |

Camera frames and selected videos are processed in the browser. Firebase stores account data, settings, and analysis results, including expression labels and timestamps. The browser downloads MediaPipe assets from jsDelivr and Google Cloud Storage, so the first analysis needs an internet connection. Start with a short, well-lit clip showing one face to check that video analysis works on your device.

Scores reflect model predictions and coaching rules. Lighting, camera angle, and differences in facial expression can affect results. Use the feedback for practice and review the video yourself before drawing conclusions about a speaker's delivery.

## Checks before sharing

```bash
npm run lint
npm run typecheck
npm run build
npm start
```

Run these checks on a test account in a Firebase project you control.

| Check | Expected result |
| --- | --- |
| Open `/dashboard` while signed out | The sign-in page opens. |
| Register, sign in, and log out from the sidebar | Your dashboard loads after sign-in. Logging out returns you to sign-in. |
| Start and stop a webcam practice session | The live coach runs and a feedback report appears after stopping. Leaving the workspace releases the camera. |
| Analyze a short MP4 or WebM with a clearly visible face | The report opens and its duration matches the recording. |
| Try a damaged clip or a clip with no face | Oratory shows an error and lets you select another clip. |
| Refresh Feedback History and Progress | Reports saved to your account still appear. |
| Start without optional API keys | The dashboard still shows a built-in speaking tip. |

For deployment, use a Next.js hosting environment with the same Firebase settings, publish the Firestore rules, and add the deployed hostname to Firebase Authentication's authorized domains.
