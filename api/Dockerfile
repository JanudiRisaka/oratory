# Use a specific, recent version of the python slim image for reproducibility
FROM python:3.11.9-slim-bookworm AS builder

# Set the working directory
WORKDIR /app

# Install all required OS-level dependencies and patch vulnerabilities
# This single RUN command is efficient and creates fewer layers.
# - libgl1-mesa-glx: Provides libGL.so.1 for graphics
# - libglib2.0-0: Provides libgthread-2.0.so.0 for threading
RUN apt-get update && \
    apt-get upgrade -y && \
    apt-get install -y --no-install-recommends \
    libgl1-mesa-glx \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Create and use a virtual environment
RUN python -m venv /app/venv
ENV PATH="/app/venv/bin:$PATH"

# Upgrade pip
RUN pip install --upgrade pip

# Copy and install Python requirements
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt


# --- Stage 2: The Final Production Image ---
FROM python:3.11.9-slim-bookworm

WORKDIR /app

# Reinstall the OS dependencies in the final, clean image
RUN apt-get update && \
    apt-get upgrade -y && \
    apt-get install -y --no-install-recommends \
    libgl1-mesa-glx \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Copy the virtual environment from the builder stage
COPY --from=builder /app/venv ./venv

# Copy your application code and model
COPY app.py .
COPY baseline_model.keras .

# Set the command to run the application
CMD ["./venv/bin/gunicorn", "--workers", "1", "--threads", "8", "-b", "0.0.0.0:8080", "app:app"]