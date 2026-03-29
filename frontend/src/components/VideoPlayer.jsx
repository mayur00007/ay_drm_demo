import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';

// Quality label mapping for display
const QUALITY_LABELS = {
  360: '360p',
  480: '480p',
  720: '720p',
  1080: '1080p',
};

/**
 * VideoPlayer Component
 * Supports both HLS streaming with quality selection and fallback to MP4
 *
 * Props:
 * - mp4Url: string - Pre-signed S3 URL for direct MP4 playback (fallback)
 * - hlsUrl: string | null - Public S3 URL to HLS master.m3u8 manifest
 * - onClose: function - Callback to close the player modal
 */
export default function VideoPlayer({ mp4Url, hlsUrl, onClose }) {
  // Refs
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const videoSourceRef = useRef(null);

  // State
  const [levels, setLevels] = useState([]);
  const [currentLevel, setCurrentLevel] = useState(-1); // -1 = Auto/ABR
  const [usingHls, setUsingHls] = useState(false);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [bufferAhead, setBufferAhead] = useState(0); // seconds buffered ahead of playhead

  // Validate props
  useEffect(() => {
    if (!mp4Url || typeof mp4Url !== 'string') {
      setError('Invalid video URL provided');
      setIsLoading(false);
      return;
    }

    if (hlsUrl && typeof hlsUrl !== 'string') {
      setError('Invalid HLS URL provided');
      setIsLoading(false);
      return;
    }

    if (typeof onClose !== 'function') {
      console.warn('VideoPlayer: onClose callback is not a function');
    }
  }, [mp4Url, hlsUrl, onClose]);

  // Main effect: Initialize video playback
  useEffect(() => {
    const video = videoRef.current;
    if (!video || error) return;

    // Track buffer ahead of playhead for the indicator
    const onTimeUpdate = () => {
      if (!video.buffered.length) return;
      for (let i = 0; i < video.buffered.length; i++) {
        if (video.currentTime >= video.buffered.start(i) && video.currentTime <= video.buffered.end(i)) {
          setBufferAhead(Math.max(0, video.buffered.end(i) - video.currentTime));
          return;
        }
      }
      setBufferAhead(0);
    };
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('progress', onTimeUpdate);

    // Cleanup any previous HLS instance
    const cleanup = () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('progress', onTimeUpdate);
      if (hlsRef.current) {
        hlsRef.current.off(Hls.Events.MANIFEST_PARSED, handleManifestParsed);
        hlsRef.current.off(Hls.Events.ERROR, handleHlsError);
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      setUsingHls(false);
      setLevels([]);
      setCurrentLevel(-1);
      setBufferAhead(0);
    };

    const handleManifestParsed = (_, data) => {
      if (!data || !data.levels) {
        console.warn('Invalid manifest data received');
        setLevels([]);
        return;
      }
      setLevels(data.levels);
      setCurrentLevel(-1); // Start with auto bitrate
      setUsingHls(true);
      setIsLoading(false);

      // Auto-play after stream is ready
      video.play().catch((err) => {
        console.warn('Auto-play failed:', err.message);
      });
    };

    const handleHlsError = (_, data) => {
      console.error('HLS Error:', data);

      if (data.fatal) {
        console.warn('Fatal HLS error, falling back to MP4');
        cleanup();
        // Fall back to MP4
        setupMp4Playback();
      }
    };

    const setupMp4Playback = () => {
      try {
        video.src = mp4Url;
        video.load();
        setUsingHls(false);
        setIsLoading(false);

        video.play().catch((err) => {
          console.warn('MP4 playback failed:', err.message);
          setError('Failed to play video. Please refresh and try again.');
        });
      } catch (err) {
        console.error('Error setting up MP4 playback:', err);
        setError('Failed to initialize video playback');
      }
    };

    const setupHlsPlayback = () => {
      try {
        if (!Hls.isSupported()) {
          console.info('HLS not supported via hls.js, trying native playback or MP4 fallback');
          // Check if browser supports native HLS (Safari)
          if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = hlsUrl;
            video.load();
            setUsingHls(true);
            setIsLoading(false);
            video.play().catch((err) => {
              console.warn('Native HLS playback failed:', err.message);
            });
            return;
          }
          // Fall back to MP4
          setupMp4Playback();
          return;
        }

        // Initialize hls.js
        // maxMaxBufferLength: 60  → stop loading once 60s is buffered ahead
        // maxBufferLength: 10     → only resume loading when buffer drops below 10s
        //                           (meaning the user has watched ~50s of the 60s window)
        const hls = new Hls({
          startLevel: -1,       // Auto ABR on start
          autoStartLoad: true,
          maxBufferLength: 10,      // low-water mark: resume loading below 10s ahead
          maxMaxBufferLength: 60,   // high-water mark: stop loading at 60s ahead
          backBufferLength: 30,     // keep 30s behind playhead for backward seeking
          xhrSetup: (xhr) => {
            xhr.timeout = 30000;
          },
        });

        hlsRef.current = hls;

        // Attach listeners
        hls.on(Hls.Events.MANIFEST_PARSED, handleManifestParsed);
        hls.on(Hls.Events.ERROR, handleHlsError);

        // Load manifest
        hls.loadSource(hlsUrl);
        hls.attachMedia(video);
      } catch (err) {
        console.error('Error initializing HLS playback:', err);
        setError('Failed to initialize HLS playback');
        setIsLoading(false);
        // Fall back to MP4
        setupMp4Playback();
      }
    };

    // Initialize playback based on available streams
    setIsLoading(true);
    setError(null);

    if (hlsUrl) {
      setupHlsPlayback();
    } else {
      setupMp4Playback();
    }

    // Cleanup on unmount or when props change
    return cleanup;
  }, [hlsUrl, mp4Url, error]);

  // Handle quality level changes
  const handleQualityChange = (e) => {
    const selectedLevel = parseInt(e.target.value, 10);

    if (isNaN(selectedLevel)) {
      console.error('Invalid quality level selected');
      return;
    }

    if (!hlsRef.current) {
      console.warn('HLS instance not available for quality change');
      return;
    }

    try {
      setCurrentLevel(selectedLevel);
      hlsRef.current.currentLevel = selectedLevel; // -1 = auto ABR
    } catch (err) {
      console.error('Error changing quality level:', err);
      setError('Failed to change quality. Please try again.');
    }
  };

  // Render error state
  if (error) {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
        <div className="w-full max-w-4xl max-h-[90vh] flex flex-col items-center justify-center space-y-4">
          <div className="bg-red-50 text-red-800 border border-red-200 p-4 rounded-lg text-center">
            <p className="font-medium">Playback Error</p>
            <p className="text-sm mt-2">{error}</p>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col space-y-3">
        {/* Header: Quality Selector + Close Button */}
        <div className="flex items-center justify-between flex-shrink-0">
          {usingHls && levels.length > 0 ? (
            <div className="flex items-center gap-2">
              <label htmlFor="quality-select" className="text-white text-sm font-medium">
                Quality:
              </label>
              <select
                id="quality-select"
                value={currentLevel}
                onChange={handleQualityChange}
                disabled={isLoading}
                className="bg-gray-800 text-white text-sm rounded px-3 py-1 border border-gray-600
                           focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500
                           disabled:opacity-50 disabled:cursor-not-allowed
                           transition-colors"
                aria-label="Video quality selector"
              >
                <option value={-1}>Auto (Adaptive)</option>
                {levels.map((level, index) => (
                  <option key={index} value={index}>
                    {QUALITY_LABELS[level.height] || `${level.height}p`}
                    {level.bitrate && ` (${Math.round(level.bitrate / 1000)} kbps)`}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="text-white text-xs">
              {!usingHls && hlsUrl && (
                <span className="text-yellow-300">HLS processing... Playing original video</span>
              )}
            </div>
          )}

          <button
            onClick={onClose}
            className="text-white hover:text-gray-300 transition-colors flex-shrink-0 ml-4"
            aria-label="Close video player"
            title="Close (ESC)"
          >
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        {/* Buffer indicator — only shown during HLS playback */}
        {usingHls && (
          <div className="flex items-center gap-2 flex-shrink-0 px-1">
            <span className="text-gray-400 text-xs whitespace-nowrap">
              Buffered ahead:
            </span>
            <div className="flex-1 h-1.5 bg-gray-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, (bufferAhead / 60) * 100)}%` }}
              />
            </div>
            <span className="text-gray-400 text-xs w-14 text-right whitespace-nowrap">
              {Math.round(bufferAhead)}s / 60s
            </span>
          </div>
        )}

        {/* Video Player */}
        <div className="relative flex-1 min-h-0 bg-black rounded-lg overflow-hidden">
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-50 z-10">
              <div className="text-white text-center">
                <div className="inline-block animate-spin">
                  <svg
                    className="w-12 h-12"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13 10V3L4 14h7v7l9-11h-7z"
                    />
                  </svg>
                </div>
                <p className="mt-2 text-sm">Loading video...</p>
              </div>
            </div>
          )}
          <video
            ref={videoRef}
            controls
            className="w-full h-full"
            aria-label="Video player"
          >
            Your browser does not support the HTML5 video tag.
          </video>
        </div>

        {/* Status Info */}
        {!usingHls && hlsUrl === null && (
          <div className="bg-blue-50 text-blue-800 border border-blue-200 px-3 py-2 rounded text-xs">
            <p className="font-medium">📝 Info</p>
            <p>Playing original video. HLS quality selection will be available once transcoding completes.</p>
          </div>
        )}
      </div>
    </div>
  );
}
