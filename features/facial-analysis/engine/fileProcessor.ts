// features/facial-analysis/engine/fileProcessor.ts

import { FaceDetector, FilesetResolver } from "@mediapipe/tasks-vision";
import { InferenceSession, Tensor, env as ortEnv } from "onnxruntime-web";
import { visionWasmPath } from "../visionAssets";
import { AnalysisEngine } from "./AnalysisEngine";
import type { BackendReport } from "@/features/facial-analysis/types";

let emotionSession: InferenceSession | undefined = undefined;
let faceDetector: FaceDetector | undefined = undefined;
let initialization: Promise<void> | undefined;

const EMOTION_LABELS = ['happy', 'neutral', 'sad', 'surprise', 'yawning'];
const MODEL_INPUT_SHAPE = [224, 224];

const MEAN = [0.485, 0.456, 0.406];
const STD  = [0.229, 0.224, 0.225];

async function initializeModels() {
  if (emotionSession && faceDetector) return;
  try {
    console.log("Initializing ONNX session (single model) and face detector...");

    ortEnv.wasm.wasmPaths = "/wasm/";
    ortEnv.wasm.numThreads = 1;

    const sessionOptions: InferenceSession.SessionOptions = {
      executionProviders: ['webgpu', 'webgl', 'wasm'],
      graphOptimizationLevel: 'all'
    };
    const modelPath = '/models/resnet50.onnx';

    const [session, detector] = await Promise.all([
      InferenceSession.create(modelPath, sessionOptions),
      FilesetResolver.forVisionTasks(visionWasmPath)
        .then(resolver => FaceDetector.createFromOptions(resolver, {
            baseOptions: { modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite` },
            runningMode: "IMAGE"
        }))
    ]);

    const dummyInput = new Tensor('float32', new Float32Array(1 * 3 * MODEL_INPUT_SHAPE[0] * MODEL_INPUT_SHAPE[1]), [1, 3, ...MODEL_INPUT_SHAPE]);
    const inputName = session.inputNames[0];
    await session.run({ [inputName]: dummyInput });
    emotionSession = session;
    faceDetector = detector;

  } catch (e) {
    console.error("Failed to initialize models:", e);
    throw new Error("Could not load AI models for analysis.");
  }
}

function waitForVideo(
  video: HTMLVideoElement,
  event: "loadeddata" | "seeked",
  start: () => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => {
      window.clearTimeout(timeout);
      video.removeEventListener(event, onReady);
      video.removeEventListener("error", onError);
      if (error) reject(error);
      else resolve();
    };
    const onReady = () => finish();
    const onError = () => finish(new Error("Could not read the video. Try a playable MP4 or WebM file."));
    const timeout = window.setTimeout(onError, 15000);
    video.addEventListener(event, onReady);
    video.addEventListener("error", onError);
    try {
      start();
    } catch {
      onError();
    }
  });
}

export async function processUploadedVideo(
  videoFile: File
): Promise<BackendReport> {
  initialization ??= initializeModels().catch(error => {
    initialization = undefined;
    throw error;
  });
  await initialization;
  if (!emotionSession || !faceDetector) {
    throw new Error("Models are not initialized.");
  }

  const analysisEngine = new AnalysisEngine();
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  const videoUrl = URL.createObjectURL(videoFile);

  try {
    await waitForVideo(video, "loadeddata", () => { video.src = videoUrl; });
    const { duration, videoWidth, videoHeight } = video;
    if (!Number.isFinite(duration) || duration <= 0 || !videoWidth || !videoHeight) {
      throw new Error("Choose a video with a readable duration and picture.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = videoWidth;
    canvas.height = videoHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Your browser could not prepare the video for analysis.");

    const sampleRate = 15;
    let detectedFace = false;
    analysisEngine.startSession();
    for (let frame = 0; frame / sampleRate < duration; frame++) {
      const timestamp = frame / sampleRate;
      if (video.currentTime !== timestamp) {
        await waitForVideo(video, "seeked", () => { video.currentTime = timestamp; });
      }
      ctx.drawImage(video, 0, 0, videoWidth, videoHeight);

      const face = faceDetector.detect(canvas).detections[0]?.boundingBox;
      if (!face?.width || !face.height) continue;

      const faceImageData = ctx.getImageData(face.originX, face.originY, face.width, face.height);
      const tensor = preprocessForOnnx(faceImageData);
      const results = await emotionSession.run({ [emotionSession.inputNames[0]]: tensor });
      const logits = Array.from(results[emotionSession.outputNames[0]].data as Float32Array);
      if (logits.length !== EMOTION_LABELS.length) {
        throw new Error("The facial expression model returned an unexpected result.");
      }

      const maxLogit = Math.max(...logits);
      const exps = logits.map(logit => Math.exp(logit - maxLogit));
      const sumExps = exps.reduce((a, b) => a + b, 0);
      analysisEngine.addTimelineEvent(timestamp, exps.map(exp => exp / sumExps));
      detectedFace = true;
    }

    if (!detectedFace) {
      throw new Error("No face was detected. Try a well-lit video with the speaker's face clearly visible.");
    }
    return analysisEngine.getBackendReport({ durationSec: duration, fps: sampleRate });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(videoUrl);
  }
}

function preprocessForOnnx(imageData: ImageData): Tensor {
    const { data, width, height } = imageData;
    const modelWidth = MODEL_INPUT_SHAPE[0];
    const modelHeight = MODEL_INPUT_SHAPE[1];

    const chw = new Float32Array(3 * modelWidth * modelHeight);

    let p = 0;
    for (let y = 0; y < modelHeight; y++) {
        for (let x = 0; x < modelWidth; x++) {
            const srcX = Math.floor(x * width / modelWidth);
            const srcY = Math.floor(y * height / modelHeight);
            const srcIndex = (srcY * width + srcX) * 4;

            const r = data[srcIndex] / 255;
            const g = data[srcIndex + 1] / 255;
            const b = data[srcIndex + 2] / 255;

            chw[0 * modelWidth * modelHeight + p] = (r - MEAN[0]) / STD[0];
            chw[1 * modelWidth * modelHeight + p] = (g - MEAN[1]) / STD[1];
            chw[2 * modelWidth * modelHeight + p] = (b - MEAN[2]) / STD[2];
            p++;
        }
    }

    return new Tensor('float32', chw, [1, 3, modelHeight, modelWidth]);
}