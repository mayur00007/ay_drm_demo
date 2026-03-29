import { useState } from 'react';

export default function Uploader() {
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState({ type: '', text: '' });

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files.length > 0) {
      uploadFile(files[0]);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadFile(file);
    }
  };

  const uploadFile = async (file) => {
    // Strict validation: file object and properties
    if (!file || typeof file !== 'object') {
      setMessage({ type: 'error', text: 'Invalid file object' });
      return;
    }

    // Validate file type
    if (!file.type || typeof file.type !== 'string' || !file.type.startsWith('video/')) {
      setMessage({ type: 'error', text: 'Please select a valid video file (e.g., MP4, WebM, MOV)' });
      return;
    }

    // Validate file name
    if (!file.name || typeof file.name !== 'string' || file.name.trim().length === 0) {
      setMessage({ type: 'error', text: 'Invalid file name' });
      return;
    }

    // Validate file size
    const maxSize = 500 * 1024 * 1024; // 500MB
    if (typeof file.size !== 'number' || file.size <= 0 || file.size > maxSize) {
      setMessage({ type: 'error', text: 'File size must be between 1 byte and 500MB' });
      return;
    }

    setUploading(true);
    setProgress(0);
    setMessage({ type: '', text: '' });

    try {
      // Step 1: Get pre-signed URL from backend
      const uploadUrlResponse = await fetch('/api/upload-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
        }),
      });

      if (!uploadUrlResponse.ok) {
        const errorData = await uploadUrlResponse.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to get upload URL from server');
      }

      const uploadData = await uploadUrlResponse.json();

      // Validate response data
      if (!uploadData.uploadUrl || typeof uploadData.uploadUrl !== 'string') {
        throw new Error('Invalid upload URL received from server');
      }
      if (!uploadData.key || typeof uploadData.key !== 'string') {
        throw new Error('Invalid video key received from server');
      }

      const { uploadUrl, key } = uploadData;

      // Step 2: Upload file to S3 using pre-signed URL
      await uploadToS3(uploadUrl, file);

      // Step 3: Trigger HLS transcoding (non-blocking)
      try {
        const transcodeResponse = await fetch('/api/transcode', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ videoKey: key }),
        });

        if (!transcodeResponse.ok) {
          const errorData = await transcodeResponse.json().catch(() => ({}));
          console.warn('Transcode job submission warning:', errorData.error || 'Failed to queue transcoding');
        } else {
          const transcodeData = await transcodeResponse.json();
          console.log('Transcode job queued:', transcodeData.jobId);
        }
      } catch (transcodeError) {
        // Non-critical: log but don't fail the upload
        console.warn('Transcode request failed (non-critical):', transcodeError.message);
      }

      setMessage({
        type: 'success',
        text: `✓ Video "${file.name}" uploaded successfully! HLS quality versions are being prepared (360p–1080p will be ready in 2–5 minutes).`,
      });
      setProgress(0);
    } catch (error) {
      console.error('Upload error:', error);
      setMessage({
        type: 'error',
        text: error.message && typeof error.message === 'string'
          ? error.message
          : 'Upload failed. Please check your file and try again.',
      });
    } finally {
      setUploading(false);
    }
  };

  const uploadToS3 = (uploadUrl, file) => {
    return new Promise((resolve, reject) => {
      // Strict validation
      if (!uploadUrl || typeof uploadUrl !== 'string') {
        reject(new Error('Invalid upload URL provided'));
        return;
      }

      if (!file || typeof file !== 'object') {
        reject(new Error('Invalid file object provided'));
        return;
      }

      const xhr = new XMLHttpRequest();
      let uploadTimeoutId = null;

      // Set 30-minute timeout for large uploads
      uploadTimeoutId = setTimeout(() => {
        xhr.abort();
        reject(new Error('Upload timeout: took longer than 30 minutes'));
      }, 30 * 60 * 1000);

      // Track upload progress
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable && typeof e.loaded === 'number' && typeof e.total === 'number') {
          const percentComplete = (e.loaded / e.total) * 100;
          setProgress(Math.min(percentComplete, 99)); // Cap at 99% until complete
        }
      });

      xhr.addEventListener('load', () => {
        if (uploadTimeoutId) clearTimeout(uploadTimeoutId);

        // S3 returns 200 on successful PUT
        if (xhr.status === 200) {
          setProgress(100);
          resolve();
        } else if (xhr.status >= 400) {
          const errorMsg = `S3 returned status ${xhr.status}: ${xhr.statusText || 'Upload failed'}`;
          reject(new Error(errorMsg));
        } else {
          reject(new Error(`Unexpected S3 response: ${xhr.status}`));
        }
      });

      xhr.addEventListener('error', () => {
        if (uploadTimeoutId) clearTimeout(uploadTimeoutId);
        reject(new Error('Network error during upload. Check your connection and try again.'));
      });

      xhr.addEventListener('abort', () => {
        if (uploadTimeoutId) clearTimeout(uploadTimeoutId);
        reject(new Error('Upload was cancelled by user or timeout'));
      });

      // Add CORS error handling
      xhr.addEventListener('loadend', () => {
        if (xhr.status === 0 && !xhr.response) {
          // Could be CORS error
          if (uploadTimeoutId) clearTimeout(uploadTimeoutId);
        }
      });

      try {
        xhr.open('PUT', uploadUrl, true);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        xhr.send(file);
      } catch (err) {
        if (uploadTimeoutId) clearTimeout(uploadTimeoutId);
        reject(new Error(`Failed to initiate upload: ${err.message}`));
      }
    });
  };

  return (
    <div className="space-y-8">
      <h2 className="text-2xl font-bold text-gray-900">Upload Video</h2>

      {/* Drop Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
          isDragging
            ? 'border-blue-500 bg-blue-50'
            : 'border-gray-300 bg-white hover:border-gray-400'
        } ${uploading ? 'pointer-events-none opacity-50' : ''}`}
      >
        <div className="space-y-4">
          <svg
            className="mx-auto h-12 w-12 text-gray-400"
            stroke="currentColor"
            fill="none"
            viewBox="0 0 48 48"
          >
            <path
              d="M28 8H12a4 4 0 00-4 4v20a4 4 0 004 4h24a4 4 0 004-4V20m-8-12l-3.172-3.172a2 2 0 00-2.828 0L28 8m0 0l3.172-3.172a2 2 0 012.828 0L40 8"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div>
            <p className="text-lg font-medium text-gray-900">
              Drag and drop your video here
            </p>
            <p className="text-sm text-gray-500">or</p>
            <label className="inline-block mt-2">
              <span className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 cursor-pointer transition-colors font-medium">
                Select File
              </span>
              <input
                type="file"
                accept="video/*"
                onChange={handleFileSelect}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>

          <p className="text-xs text-gray-500">
            Maximum file size: 500MB
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      {uploading && (
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="font-medium text-gray-900">Uploading...</span>
            <span className="text-gray-500">{Math.round(progress)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
        </div>
      )}

      {/* Messages */}
      {message.text && (
        <div
          className={`p-4 rounded-lg ${
            message.type === 'success'
              ? 'bg-green-50 text-green-800 border border-green-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          {message.text}
        </div>
      )}
    </div>
  );
}
