import { useState, useEffect, useRef, useCallback } from 'react';
import VideoPlayer from './VideoPlayer';

const POLL_INTERVAL_MS = 10_000;
const TERMINAL_STATUSES = new Set(['COMPLETE', 'ERROR', 'CANCELED', 'NOT_SUBMITTED']);

function StatusBadge({ status }) {
  if (!status || status === 'NOT_SUBMITTED') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600">
        No HLS
      </span>
    );
  }

  if (status === 'SUBMITTED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-700">
        <span className="animate-spin h-2.5 w-2.5 border border-yellow-600 border-t-transparent rounded-full" />
        Queued
      </span>
    );
  }

  if (status === 'PROGRESSING') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700">
        <span className="animate-spin h-2.5 w-2.5 border border-blue-600 border-t-transparent rounded-full" />
        Processing
      </span>
    );
  }

  if (status === 'COMPLETE') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-700">
        <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
        </svg>
        HLS Ready
      </span>
    );
  }

  if (status === 'ERROR') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">
        <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
        </svg>
        Failed
      </span>
    );
  }

  if (status === 'CANCELED') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-orange-100 text-orange-700">
        Canceled
      </span>
    );
  }

  return null;
}

export default function VideoGallery() {
  const [videos, setVideos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [playerData, setPlayerData] = useState(null);
  const [jobStatuses, setJobStatuses] = useState({}); // { [videoKey]: record }
  const [retryingKeys, setRetryingKeys] = useState(new Set());
  const pollTimerRef = useRef(null);

  // Fetch job statuses for a list of video keys (bulk, from store)
  const fetchJobStatuses = useCallback(async (videoList) => {
    if (!videoList || videoList.length === 0) return;

    try {
      const keys = videoList.map((v) => encodeURIComponent(v.key)).join(',');
      const res = await fetch(`/api/job-statuses?keys=${keys}`);
      if (!res.ok) return;
      const data = await res.json();
      setJobStatuses(data);
    } catch (err) {
      console.warn('Failed to fetch job statuses:', err.message);
    }
  }, []);

  // Refresh a single video's status live from MediaConvert
  const refreshJobStatus = useCallback(async (videoKey) => {
    try {
      const res = await fetch(`/api/job-status/${encodeURIComponent(videoKey)}`);
      if (!res.ok) return;
      const record = await res.json();
      setJobStatuses((prev) => ({ ...prev, [videoKey]: record }));
    } catch (err) {
      console.warn(`Failed to refresh job status for ${videoKey}:`, err.message);
    }
  }, []);

  const fetchVideos = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const response = await fetch('/api/videos');
      if (!response.ok) throw new Error('Failed to fetch videos');
      const data = await response.json();
      setVideos(data);
      await fetchJobStatuses(data);
    } catch (err) {
      console.error('Error fetching videos:', err);
      setError('Failed to load videos. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [fetchJobStatuses]);

  useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  // Poll every 10s for any in-progress jobs
  useEffect(() => {
    const activeKeys = Object.entries(jobStatuses)
      .filter(([, record]) => record && !TERMINAL_STATUSES.has(record.status))
      .map(([key]) => key);

    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    if (activeKeys.length > 0) {
      pollTimerRef.current = setInterval(() => {
        activeKeys.forEach((key) => refreshJobStatus(key));
      }, POLL_INTERVAL_MS);
    }

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [jobStatuses, refreshJobStatus]);

  const handleRetranscode = async (e, video) => {
    e.stopPropagation(); // prevent opening the player

    if (!video?.key) return;

    setRetryingKeys((prev) => new Set(prev).add(video.key));
    setError('');

    try {
      const res = await fetch('/api/retranscode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoKey: video.key }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `Retranscode failed (${res.status})`);
      }

      setJobStatuses((prev) => ({ ...prev, [video.key]: data }));
    } catch (err) {
      console.error('Retranscode error:', err);
      setError(`Failed to retrigger transcoding: ${err.message}`);
    } finally {
      setRetryingKeys((prev) => {
        const next = new Set(prev);
        next.delete(video.key);
        return next;
      });
    }
  };

  const handlePlayVideo = async (video) => {
    if (!video || !video.key || typeof video.key !== 'string') {
      setError('Invalid video data');
      return;
    }

    try {
      setSelectedVideo(video);
      setPlayerData(null);
      setError('');

      const [playRes, hlsRes] = await Promise.all([
        fetch(`/api/play-url/${encodeURIComponent(video.key)}`),
        fetch(`/api/hls-status/${encodeURIComponent(video.key)}`),
      ]);

      if (!playRes.ok) {
        throw new Error(`Failed to get playback URL: ${playRes.status}`);
      }
      const playData = await playRes.json();

      if (!playData.playUrl || typeof playData.playUrl !== 'string') {
        throw new Error('Invalid playback URL received from server');
      }

      let hlsUrl = null;
      if (hlsRes.ok) {
        const hlsData = await hlsRes.json();
        if (hlsData.ready && hlsData.hlsUrl) {
          hlsUrl = hlsData.hlsUrl;
        }
      }

      setPlayerData({ mp4Url: playData.playUrl, hlsUrl });
    } catch (err) {
      console.error('Error loading video:', err);
      setError('Failed to load video. Please try again.');
      setSelectedVideo(null);
      setPlayerData(null);
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <p className="mt-4 text-gray-600">Loading videos...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-lg">
        {error}
        <button
          onClick={fetchVideos}
          className="ml-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <div className="text-center py-12">
        <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <h3 className="mt-4 text-lg font-medium text-gray-900">No videos yet</h3>
        <p className="mt-2 text-gray-500">Upload videos from the Admin Upload section to see them here.</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Video Library</h2>
          <button
            onClick={fetchVideos}
            className="text-sm text-blue-600 hover:text-blue-800 transition-colors"
          >
            Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {videos.map((video) => {
            const jobRecord = jobStatuses[video.key];
            const status = jobRecord?.status || 'NOT_SUBMITTED';
            const canRetry = status === 'ERROR' || status === 'CANCELED' || status === 'NOT_SUBMITTED';
            const isRetrying = retryingKeys.has(video.key);

            return (
              <div
                key={video.key}
                className="group cursor-pointer"
                onClick={() => handlePlayVideo(video)}
              >
                <div className="relative bg-gray-900 rounded-lg overflow-hidden h-48 flex items-center justify-center group-hover:ring-2 ring-blue-500 transition-all">
                  <div className="text-white opacity-70 group-hover:opacity-100 transition-opacity">
                    <svg className="w-12 h-12 mx-auto" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                    </svg>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5">
                  <h3 className="text-sm font-medium text-gray-900 line-clamp-2 group-hover:text-blue-600 transition-colors">
                    {video.filename}
                  </h3>

                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={status} />
                    {canRetry && (
                      <button
                        onClick={(e) => handleRetranscode(e, video)}
                        disabled={isRetrying}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        {isRetrying ? (
                          <>
                            <span className="animate-spin h-2.5 w-2.5 border border-white border-t-transparent rounded-full" />
                            Queuing…
                          </>
                        ) : (
                          <>
                            <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                            {status === 'NOT_SUBMITTED' ? 'Start HLS' : 'Retry'}
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {status === 'ERROR' && jobRecord?.errorMessage && (
                    <p className="text-xs text-red-600 line-clamp-2" title={jobRecord.errorMessage}>
                      {jobRecord.errorMessage}
                    </p>
                  )}

                  <p className="text-xs text-gray-500">{formatFileSize(video.size)}</p>
                  <p className="text-xs text-gray-500">{formatDate(video.lastModified)}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {selectedVideo && playerData && (
        <VideoPlayer
          mp4Url={playerData.mp4Url}
          hlsUrl={playerData.hlsUrl}
          onClose={() => {
            setSelectedVideo(null);
            setPlayerData(null);
          }}
        />
      )}
    </>
  );
}
