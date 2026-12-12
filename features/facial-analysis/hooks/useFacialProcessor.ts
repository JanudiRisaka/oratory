import { useCallback, useState, useEffect, useRef } from "react";
import { FaceLandmarker, FilesetResolver, type FaceLandmarkerResult } from "@mediapipe/tasks-vision";
import type { AnalysisEngine } from "../engine/AnalysisEngine";
import { visionWasmPath } from "../visionAssets";

let landmarkerPromise: Promise<FaceLandmarker> | undefined;

function loadLandmarker() {
  landmarkerPromise ??= FilesetResolver.forVisionTasks(visionWasmPath).then(async fileset => {
    const options = {
      baseOptions: {
        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
      },
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: true,
      runningMode: "VIDEO" as const,
      numFaces: 1,
    };
    try {
      return await FaceLandmarker.createFromOptions(fileset, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: "GPU" },
      });
    } catch {
      return FaceLandmarker.createFromOptions(fileset, options);
    }
  }).catch(error => {
    landmarkerPromise = undefined;
    throw error;
  });
  return landmarkerPromise;
}

export function useFacialProcessor(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  analysisEngineRef: React.RefObject<AnalysisEngine | null>,
) {
  const [landmarker, setLandmarker] = useState<FaceLandmarker | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<FaceLandmarkerResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCameraStarting, setIsCameraStarting] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    let mounted = true;
    loadLandmarker().then(model => {
      if (mounted) setLandmarker(model);
    }).catch(() => {
      if (mounted) setError("The facial analysis model could not load. Check your connection and reload the page.");
    });
    return () => {
      mounted = false;
      cameraRequest.current?.abort();
      cameraRequest.current = null;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    };
  }, []);

  const startProcessing = async () => {
    const video = videoRef.current;
    if (cameraRequest.current || streamRef.current || !landmarker || !video) return;

    const request = new AbortController();
    cameraRequest.current = request;
    setIsCameraStarting(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 } },
      });
      if (request.signal.aborted || videoRef.current !== video) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      video.srcObject = stream;
      streamRef.current = stream;
      setIsProcessing(true);
    } catch {
      if (!request.signal.aborted) setError("Could not access the camera. Check your browser permissions and try again.");
    } finally {
      if (cameraRequest.current === request) {
        cameraRequest.current = null;
        setIsCameraStarting(false);
      }
    }
  };

  const stopProcessing = useCallback(() => {
    cameraRequest.current?.abort();
    cameraRequest.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setIsProcessing(false);
    setIsCameraStarting(false);
    setLatestResult(null);
  }, [videoRef]);

  useEffect(() => {
    if (!isProcessing || !landmarker) return;

    let requestId: number;
    let lastVideoTime = -1;
    let frameCount = 0;
    const predictWebcam = () => {
      const video = videoRef.current;
      const engine = analysisEngineRef.current;
      if (video && engine && !video.paused && !video.ended && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        frameCount++;
        if (frameCount % 2 === 0) {
          try {
            const results = landmarker.detectForVideo(video, performance.now());
            engine.processFrame(results);
            setLatestResult(results);
          } catch {
            stopProcessing();
            setError("Facial analysis stopped. Turn the camera on to try again.");
            return;
          }
        }
      }
      requestId = requestAnimationFrame(predictWebcam);
    };

    requestId = requestAnimationFrame(predictWebcam);
    return () => cancelAnimationFrame(requestId);
  }, [isProcessing, landmarker, videoRef, analysisEngineRef, stopProcessing]);

  return {
    isLoaded: landmarker !== null,
    error,
    latestResult,
    isProcessing,
    isCameraStarting,
    startProcessing,
    stopProcessing,
  };
}
