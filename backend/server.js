import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { S3Client, PutObjectCommand, ListObjectsV2Command, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { MediaConvertClient, CreateJobCommand, GetJobCommand } from '@aws-sdk/client-mediaconvert';

const __dirname = dirname(fileURLToPath(import.meta.url));

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// AWS S3 Client
const s3Client = new S3Client({
  region: process.env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

// AWS MediaConvert Client
const mediaConvertClient = new MediaConvertClient({
  region: process.env.MEDIACONVERT_REGION || process.env.AWS_REGION || 'us-east-1',
  endpoint: process.env.MEDIACONVERT_ENDPOINT,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

const BUCKET_NAME = process.env.S3_BUCKET_NAME;
const UPLOAD_EXPIRATION = 15 * 60; // 15 minutes
const PLAYBACK_EXPIRATION = 60 * 60; // 1 hour
const VIDEO_PREFIX = 'videos/';
const HLS_PREFIX = 'hls/';
const MEDIACONVERT_ROLE_ARN = process.env.MEDIACONVERT_ROLE_ARN;

// ============================================================
// JOB STORE — file-based persistence for MediaConvert jobs
// Structure: { [videoKey]: { jobId, status, submittedAt, updatedAt, outputBase, errorMessage } }
// ============================================================

const JOB_STORE_PATH = join(__dirname, 'jobs-store.json');

// Terminal states — no need to poll MediaConvert again
const TERMINAL_STATES = new Set(['COMPLETE', 'ERROR', 'CANCELED']);

function loadJobStore() {
  try {
    if (existsSync(JOB_STORE_PATH)) {
      const raw = readFileSync(JOB_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (err) {
    console.warn('Failed to load jobs-store.json, starting fresh:', err.message);
  }
  return {};
}

function saveJobStore(store) {
  try {
    writeFileSync(JOB_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save jobs-store.json:', err.message);
  }
}

// In-memory store (loaded from file at startup)
let jobStore = loadJobStore();

// Validation: ensure required env vars are set
if (!BUCKET_NAME) {
  throw new Error('S3_BUCKET_NAME environment variable is required');
}
if (!MEDIACONVERT_ROLE_ARN) {
  throw new Error('MEDIACONVERT_ROLE_ARN environment variable is required');
}
if (!process.env.MEDIACONVERT_ENDPOINT) {
  throw new Error('MEDIACONVERT_ENDPOINT environment variable is required');
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Derives HLS output key from video key
 * Example: videos/1234567890-myvideo.mp4 -> hls/1234567890-myvideo
 */
function hlsBaseKey(videoKey) {
  if (typeof videoKey !== 'string' || !videoKey.startsWith(VIDEO_PREFIX)) {
    throw new Error('Invalid video key format');
  }
  const filename = videoKey.substring(VIDEO_PREFIX.length);
  const basename = filename.replace(/\.[^/.]+$/, '');
  return `${HLS_PREFIX}${basename}`;
}

/**
 * Builds MediaConvert job settings for 4-bitrate HLS output
 * Renditions: 360p (600kbps), 480p (1000kbps), 720p (2500kbps), 1080p (4500kbps)
 */
function buildMediaConvertJob(inputUri, outputDestination) {
  if (typeof inputUri !== 'string' || !inputUri.startsWith('s3://')) {
    throw new Error('Invalid input URI');
  }
  if (typeof outputDestination !== 'string' || !outputDestination.startsWith('s3://')) {
    throw new Error('Invalid output destination');
  }

  const renditions = [
    { height: 360, bitrate: 600000, nameModifier: '_360p' },
    { height: 480, bitrate: 1000000, nameModifier: '_480p' },
    { height: 720, bitrate: 2500000, nameModifier: '_720p' },
    { height: 1080, bitrate: 4500000, nameModifier: '_1080p' },
  ];

  const outputs = renditions.map(({ height, bitrate, nameModifier }) => ({
    NameModifier: nameModifier,
    ContainerSettings: {
      Container: 'M3U8',
      M3u8Settings: {},
    },
    VideoDescription: {
      Height: height,
      CodecSettings: {
        Codec: 'H_264',
        H264Settings: {
          Bitrate: bitrate,
          RateControlMode: 'CBR',
          CodecProfile: 'HIGH',
          CodecLevel: 'AUTO',
          SceneChangeDetect: 'ENABLED',
          GopSize: 90,
          GopSizeUnits: 'FRAMES',
          // MaxBitrate: Math.round(bitrate * 1.1),
          QualityTuningLevel: 'SINGLE_PASS',
        },
      },
    },
    AudioDescriptions: [
      {
        CodecSettings: {
          Codec: 'AAC',
          AacSettings: {
            Bitrate: height <= 480 ? 96000 : 128000,
            CodingMode: 'CODING_MODE_2_0',
            SampleRate: 48000,
          },
        },
      },
    ],
  }));

  return {
    Inputs: [
      {
        FileInput: inputUri,
        AudioSelectors: {
          'Audio Selector 1': { DefaultSelection: 'DEFAULT' },
        },
        VideoSelector: {},
        TimecodeSource: 'ZEROBASED',
      },
    ],
    OutputGroups: [
      {
        Name: 'HLS Group',
        OutputGroupSettings: {
          Type: 'HLS_GROUP_SETTINGS',
          HlsGroupSettings: {
            Destination: outputDestination,
            SegmentLength: 6,
            MinSegmentLength: 0,
            DirectoryStructure: 'SINGLE_DIRECTORY',
            ManifestCompression: 'NONE',
            ManifestDurationFormat: 'INTEGER',
            StreamInfResolution: 'INCLUDE',
            ClientCache: 'ENABLED',
            CaptionLanguageSetting: 'OMIT',
          },
        },
        Outputs: outputs,
      },
    ],
  };
}

// ============================================================
// ENDPOINTS
// ============================================================

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// POST /api/upload-url - Generate pre-signed upload URL
app.post('/api/upload-url', async (req, res) => {
  try {
    const { filename, contentType } = req.body;

    if (!filename || !contentType) {
      return res.status(400).json({ error: 'filename and contentType are required' });
    }

    // Generate unique key with timestamp
    const timestamp = Date.now();
    const key = `${VIDEO_PREFIX}${timestamp}-${filename}`;

    // Create PutObject command
    const putObjectCommand = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      ContentType: contentType,
    });

    // Generate signed URL
    const uploadUrl = await getSignedUrl(s3Client, putObjectCommand, {
      expiresIn: UPLOAD_EXPIRATION,
    });

    res.json({
      uploadUrl,
      key,
      expiresIn: UPLOAD_EXPIRATION,
    });
  } catch (error) {
    console.error('Error generating upload URL:', error);
    res.status(500).json({ error: 'Failed to generate upload URL' });
  }
});

// GET /api/videos - List all videos from S3
app.get('/api/videos', async (req, res) => {
  try {
    const listObjectsCommand = new ListObjectsV2Command({
      Bucket: BUCKET_NAME,
      Prefix: VIDEO_PREFIX,
    });

    const response = await s3Client.send(listObjectsCommand);

    const videos = (response.Contents || [])
      .filter((item) => item.Key !== VIDEO_PREFIX) // Exclude the prefix itself
      .map((item) => ({
        key: item.Key,
        filename: item.Key.replace(VIDEO_PREFIX, ''),
        lastModified: item.LastModified?.toISOString(),
        size: item.Size,
      }))
      .sort((a, b) => new Date(b.lastModified) - new Date(a.lastModified));

    res.json(videos);
  } catch (error) {
    console.error('Error listing videos:', error);
    res.status(500).json({ error: 'Failed to list videos' });
  }
});

// GET /api/play-url/:key - Generate pre-signed playback URL
app.get('/api/play-url/:key', async (req, res) => {
  try {
    const { key } = req.params;

    // Validate key is within videos/ prefix
    if (!key.startsWith(VIDEO_PREFIX)) {
      return res.status(400).json({ error: 'Invalid video key' });
    }

    // Create GetObject command
    const getObjectCommand = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });

    // Generate signed URL
    const playUrl = await getSignedUrl(s3Client, getObjectCommand, {
      expiresIn: PLAYBACK_EXPIRATION,
    });

    res.json({
      playUrl,
      expiresIn: PLAYBACK_EXPIRATION,
    });
  } catch (error) {
    console.error('Error generating playback URL:', error);
    res.status(500).json({ error: 'Failed to generate playback URL' });
  }
});

// POST /api/transcode - Trigger MediaConvert HLS transcoding job
app.post('/api/transcode', async (req, res) => {
  try {
    const { videoKey } = req.body;

    // Strict validation
    if (!videoKey || typeof videoKey !== 'string') {
      return res.status(400).json({ error: 'videoKey must be a non-empty string' });
    }

    if (!videoKey.startsWith(VIDEO_PREFIX)) {
      return res.status(400).json({ error: 'videoKey must start with videos/ prefix' });
    }

    // Validate key format (should have timestamp-filename pattern)
    const keyParts = videoKey.substring(VIDEO_PREFIX.length).split('-');
    if (keyParts.length < 2 || !/^\d+$/.test(keyParts[0])) {
      return res.status(400).json({ error: 'Invalid video key format' });
    }

    // Derive output key and URIs
    let outputBase;
    try {
      outputBase = hlsBaseKey(videoKey);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }

    const inputUri = `s3://${BUCKET_NAME}/${videoKey}`;
    const outputUri = `s3://${BUCKET_NAME}/${outputBase}/master`;

    // Build job settings with strict validation
    let jobSettings;
    try {
      jobSettings = buildMediaConvertJob(inputUri, outputUri);
    } catch (error) {
      console.error('Error building MediaConvert job settings:', error);
      return res.status(400).json({ error: 'Failed to build transcode job settings' });
    }

    // Submit MediaConvert job
    const command = new CreateJobCommand({
      Role: MEDIACONVERT_ROLE_ARN,
      Settings: jobSettings,
    });

    const jobResponse = await mediaConvertClient.send(command);

    if (!jobResponse.Job || !jobResponse.Job.Id) {
      console.error('Invalid MediaConvert response:', jobResponse);
      return res.status(500).json({ error: 'Failed to retrieve job ID from MediaConvert' });
    }

    const jobId = jobResponse.Job.Id;

    // Persist job record to store
    const jobRecord = {
      jobId,
      videoKey,
      outputBase,
      status: 'SUBMITTED',
      submittedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      errorMessage: null,
    };
    jobStore[videoKey] = jobRecord;
    saveJobStore(jobStore);

    console.log(`Transcode job submitted: ${jobId} for video: ${videoKey}`);

    res.json({
      ...jobRecord,
      message: 'Transcoding job queued. HLS will be ready in 2-5 minutes.',
    });
  } catch (error) {
    console.error('Error submitting transcode job:', error);

    // Handle specific AWS errors
    if (error.name === 'InvalidRoleException' || error.name === 'BadRequestException') {
      return res.status(400).json({ error: `MediaConvert configuration error: ${error.message}` });
    }
    if (error.name === 'AccessDeniedException') {
      return res.status(403).json({ error: 'Insufficient permissions to submit transcode job' });
    }

    res.status(500).json({ error: 'Failed to submit transcode job. Please try again later.' });
  }
});

// GET /api/hls-status/:videoKey - Check if HLS output is ready
app.get('/api/hls-status/:videoKey', async (req, res) => {
  try {
    let videoKey = decodeURIComponent(req.params.videoKey);

    // Strict validation
    if (!videoKey || typeof videoKey !== 'string') {
      return res.status(400).json({ error: 'videoKey parameter is required' });
    }

    if (!videoKey.startsWith(VIDEO_PREFIX)) {
      return res.status(400).json({ error: 'videoKey must start with videos/ prefix' });
    }

    // Derive HLS output key
    let outputBase;
    try {
      outputBase = hlsBaseKey(videoKey);
    } catch (error) {
      return res.status(400).json({ error: error.message });
    }

    const masterKey = `${outputBase}/master.m3u8`;

    // Check if master manifest exists using HeadObject
    try {
      await s3Client.send(new HeadObjectCommand({
        Bucket: BUCKET_NAME,
        Key: masterKey,
      }));

      // Manifest exists - return public HLS URL
      const region = process.env.AWS_REGION || 'us-east-1';
      const hlsUrl = `https://${BUCKET_NAME}.s3.${region}.amazonaws.com/${masterKey}`;

      res.json({
        ready: true,
        hlsUrl,
        masterKey,
        message: 'HLS stream is ready for playback',
      });
    } catch (headError) {
      // Check if error is NotFound (404)
      if (headError.name === 'NotFound' || headError.$metadata?.httpStatusCode === 404) {
        return res.json({
          ready: false,
          videoKey,
          message: 'HLS transcoding is in progress. Please try again in a few moments.',
        });
      }

      // Other S3 errors
      console.error('Error checking HLS status:', headError);
      if (headError.name === 'AccessDeniedException') {
        return res.status(403).json({ error: 'Insufficient permissions to check HLS status' });
      }

      throw headError;
    }
  } catch (error) {
    console.error('Error checking HLS status:', error);
    res.status(500).json({ error: 'Failed to check HLS status. Please try again later.' });
  }
});

// GET /api/job-statuses?keys=key1,key2 — bulk status from store (no AWS call)
app.get('/api/job-statuses', (req, res) => {
  try {
    const { keys } = req.query;

    if (!keys || typeof keys !== 'string' || keys.trim() === '') {
      return res.status(400).json({ error: 'keys query parameter is required' });
    }

    const videoKeys = keys
      .split(',')
      .map((k) => decodeURIComponent(k.trim()))
      .filter((k) => k.startsWith(VIDEO_PREFIX));

    if (videoKeys.length === 0) {
      return res.status(400).json({ error: 'No valid video keys provided' });
    }

    const statuses = {};
    for (const key of videoKeys) {
      statuses[key] = jobStore[key] || { videoKey: key, status: 'NOT_SUBMITTED', jobId: null };
    }

    res.json(statuses);
  } catch (error) {
    console.error('Error fetching bulk job statuses:', error);
    res.status(500).json({ error: 'Failed to fetch job statuses' });
  }
});

// GET /api/job-status/:videoKey — individual status, refreshes from MediaConvert if non-terminal
app.get('/api/job-status/:videoKey', async (req, res) => {
  try {
    const videoKey = decodeURIComponent(req.params.videoKey);

    if (!videoKey || !videoKey.startsWith(VIDEO_PREFIX)) {
      return res.status(400).json({ error: 'Invalid video key' });
    }

    const record = jobStore[videoKey];
    if (!record || !record.jobId) {
      return res.json({ videoKey, status: 'NOT_SUBMITTED', jobId: null });
    }

    // Return cached value for terminal states — no need to call AWS
    if (TERMINAL_STATES.has(record.status)) {
      return res.json(record);
    }

    // Refresh from MediaConvert for non-terminal states
    try {
      const jobResponse = await mediaConvertClient.send(new GetJobCommand({ Id: record.jobId }));
      const mcStatus = jobResponse.Job?.Status;

      if (!mcStatus) {
        throw new Error('MediaConvert returned no job status');
      }

      const updatedRecord = {
        ...record,
        status: mcStatus,
        updatedAt: new Date().toISOString(),
        errorMessage: mcStatus === 'ERROR' ? (jobResponse.Job.ErrorMessage || 'Unknown error') : null,
      };

      jobStore[videoKey] = updatedRecord;
      saveJobStore(jobStore);

      return res.json(updatedRecord);
    } catch (mcError) {
      // If MediaConvert is unreachable, return cached status with a warning flag
      console.warn(`Could not refresh job status from MediaConvert for ${videoKey}:`, mcError.message);
      return res.json({ ...record, stale: true });
    }
  } catch (error) {
    console.error('Error getting job status:', error);
    res.status(500).json({ error: 'Failed to get job status' });
  }
});

// POST /api/retranscode — retrigger a failed or canceled MediaConvert job
app.post('/api/retranscode', async (req, res) => {
  try {
    const { videoKey } = req.body;

    if (!videoKey || typeof videoKey !== 'string') {
      return res.status(400).json({ error: 'videoKey must be a non-empty string' });
    }

    if (!videoKey.startsWith(VIDEO_PREFIX)) {
      return res.status(400).json({ error: 'videoKey must start with videos/ prefix' });
    }

    const keyParts = videoKey.substring(VIDEO_PREFIX.length).split('-');
    if (keyParts.length < 2 || !/^\d+$/.test(keyParts[0])) {
      return res.status(400).json({ error: 'Invalid video key format' });
    }

    // Only allow retranscode for failed/canceled/not-submitted states
    const existing = jobStore[videoKey];
    if (existing && existing.status === 'COMPLETE') {
      return res.status(409).json({ error: 'Video has already been transcoded successfully' });
    }
    if (existing && existing.status === 'SUBMITTED') {
      return res.status(409).json({ error: 'A transcoding job is already queued for this video' });
    }
    if (existing && existing.status === 'PROGRESSING') {
      return res.status(409).json({ error: 'Transcoding is already in progress for this video' });
    }

    // Verify the source video still exists in S3
    try {
      await s3Client.send(new HeadObjectCommand({ Bucket: BUCKET_NAME, Key: videoKey }));
    } catch (headErr) {
      if (headErr.name === 'NotFound' || headErr.$metadata?.httpStatusCode === 404) {
        return res.status(404).json({ error: 'Source video not found in S3' });
      }
      throw headErr;
    }

    // Derive output URIs
    let outputBase;
    try {
      outputBase = hlsBaseKey(videoKey);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }

    const inputUri = `s3://${BUCKET_NAME}/${videoKey}`;
    const outputUri = `s3://${BUCKET_NAME}/${outputBase}/master`;

    let jobSettings;
    try {
      jobSettings = buildMediaConvertJob(inputUri, outputUri);
    } catch (err) {
      return res.status(400).json({ error: 'Failed to build transcode job settings' });
    }

    const command = new CreateJobCommand({
      Role: MEDIACONVERT_ROLE_ARN,
      Settings: jobSettings,
    });

    const jobResponse = await mediaConvertClient.send(command);

    if (!jobResponse.Job?.Id) {
      return res.status(500).json({ error: 'Failed to retrieve job ID from MediaConvert' });
    }

    const jobId = jobResponse.Job.Id;

    const jobRecord = {
      jobId,
      videoKey,
      outputBase,
      status: 'SUBMITTED',
      submittedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      errorMessage: null,
    };
    jobStore[videoKey] = jobRecord;
    saveJobStore(jobStore);

    console.log(`Retranscode job submitted: ${jobId} for video: ${videoKey}`);

    res.json({
      ...jobRecord,
      message: 'Retranscode job queued. HLS will be ready in 2-5 minutes.',
    });
  } catch (error) {
    console.error('Error submitting retranscode job:', error);

    if (error.name === 'InvalidRoleException' || error.name === 'BadRequestException') {
      return res.status(400).json({ error: `MediaConvert configuration error: ${error.message}` });
    }
    if (error.name === 'AccessDeniedException') {
      return res.status(403).json({ error: 'Insufficient permissions to submit transcode job' });
    }

    res.status(500).json({ error: 'Failed to submit retranscode job. Please try again later.' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`S3 Bucket: ${BUCKET_NAME}`);
  console.log(`Region: ${process.env.AWS_REGION || 'us-east-1'}`);
  console.log(`MediaConvert Endpoint: ${process.env.MEDIACONVERT_ENDPOINT}`);
});
