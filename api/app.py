# api/app.py

import os
import cv2
import numpy as np
from flask import Flask, request, jsonify
from flask_cors import CORS
from tensorflow.keras.models import load_model
from PIL import Image
import uuid
import imageio.v2 as imageio
import math # Import the math library

# --- SETUP ---
app = Flask(__name__)
CORS(app, origins="http://localhost:3000")

MODEL_PATH = 'baseline_model.keras'
CLASS_NAMES = ['anger', 'fear', 'happy', 'neutral', 'sad', 'surprise']
IMG_HEIGHT, IMG_WIDTH = 96, 96

try:
    print("INFO: Loading model...")
    model = load_model(MODEL_PATH)
    print("✅ Model loaded successfully!")
except Exception as e:
    print(f"❌ CRITICAL ERROR: Could not load model. Error: {e}")
    model = None

def preprocess_frame(frame):
    pil_image = Image.fromarray(frame)
    resized_image = pil_image.resize((IMG_WIDTH, IMG_HEIGHT))
    img_array = np.array(resized_image)
    normalized_frame = img_array / 255.0
    return np.expand_dims(normalized_frame, axis=0)

@app.route("/predict", methods=["POST"])
def predict():
    if not model:
        return jsonify({"error": "Model is not available."}), 500

    if 'video' not in request.files:
        return jsonify({"error": "No 'video' key found in request files"}), 400

    video_file = request.files['video']
    if not video_file.filename:
        return jsonify({"error": "No file selected for uploading"}), 400

    temp_filepath = f"{uuid.uuid4()}.webm"

    try:
        video_file.save(temp_filepath)

        frame = None
        with imageio.get_reader(temp_filepath) as reader:
            meta = reader.get_meta_data()
            total_frames = meta.get('nframes')

            # ⭐⭐ --- THIS IS THE FIX --- ⭐⭐
            # Handle cases where nframes is not available or is infinity
            if total_frames is None or math.isinf(total_frames):
                duration = meta.get('duration')
                fps = meta.get('fps')
                if duration and fps and not math.isinf(duration) and not math.isinf(fps):
                    total_frames = int(duration * fps)
                else:
                    # Fallback: read a few frames manually if metadata is bad
                    print("WARN: Video metadata is unreliable. Reading frames manually.")
                    frames = [f for i, f in enumerate(reader) if i < 100] # Read up to 100 frames
                    if not frames:
                        return jsonify({"error": "Could not read any frames from the video."}), 400
                    total_frames = len(frames)
                    middle_frame_index = total_frames // 2
                    frame = frames[middle_frame_index]

            if total_frames < 1:
                return jsonify({"error": "Video file contains no frames."}), 400

            # If the frame wasn't read during the fallback, read it now
            if frame is None:
                middle_frame_index = int(total_frames / 2)
                frame = reader.get_data(middle_frame_index)

        # By this point, the 'with' block is finished, and the file is unlocked.
        processed_frame = preprocess_frame(frame)
        prediction = model.predict(processed_frame)

        predicted_class_index = np.argmax(prediction[0])
        predicted_class_name = CLASS_NAMES[predicted_class_index]
        confidence = float(np.max(prediction[0]))

        response_data = {
            "prediction": predicted_class_name,
            "confidence": confidence
        }

        print(f"✅ Prediction successful: {response_data}")
        return jsonify(response_data)

    except Exception as e:
        print(f"❌ An error occurred during processing: {e}")
        return jsonify({"error": "An internal server error occurred."}), 500
    finally:
        if os.path.exists(temp_filepath):
            os.remove(temp_filepath)

if __name__ == "__main__":
    app.run(host='0.0.0.0', port=5000, debug=True)