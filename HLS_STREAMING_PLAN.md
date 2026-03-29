# Plan: Add 4-Bitrate HLS Streaming with Quality Selector

## Context
The platform currently streams raw MP4 files from S3 via pre-signed URLs using a native `<video>` element. Users need to select between 4 quality levels (360p, 480p, 720p, 1080p) during playback. This requires introducing AWS MediaConvert to transcode uploaded videos into HLS adaptive streams, and integrating hls.js in the frontend for quality selection.

---

## AWS Setup (Manual — do once in AWS Console)

### 1. Create IAM Role: `MediaConvertS3Role`
**Trust policy** (allows MediaConvert to assume it):
```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "mediaconvert.amazonaws.com" },
    "Action": "sts:AssumeRole"
  }]
}
```
**Permissions policy** attached to this role:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow", "Action": ["s3:GetObject"],
      "Resource": "arn:aws:s3:::aws-video-drm-test-958202485099-eu-north-1-an/videos/*" },
    { "Effect": "Allow", "Action": ["s3:PutObject"],
      "Resource": "arn:aws:s3:::aws-video-drm-test-958202485099-eu-north-1-an/hls/*" }
  ]
}
```

### 2. Update App User IAM Policy (`video-platform-least-privilege`)
Add these statements:
```json
{ "Sid": "HLSReadWrite", "Effect": "Allow",
  "Action": ["s3:PutObject", "s3:HeadObject", "s3:GetObject"],
  "Resource": "arn:aws:s3:::aws-video-drm-test-958202485099-eu-north-1-an/hls/*" },
{ "Sid": "MediaConvert", "Effect": "Allow",
  "Action": ["mediaconvert:CreateJob", "mediaconvert:GetJob"], "Resource": "*" },
{ "Sid": "PassRole", "Effect": "Allow",
  "Action": "iam:PassRole",
  "Resource": "arn:aws:iam::958202485099:role/MediaConvertS3Role" }
```

### 3. S3 Bucket: Enable Public Read for `hls/` Prefix
- Turn OFF "Block all public access" for the bucket
- Add bucket policy:
```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "PublicReadHLS", "Effect": "Allow", "Principal": "*",
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::aws-video-drm-test-958202485099-eu-north-1-an/hls/*"
  }]
}
```
Note: `videos/*` remains private — existing pre-signed URL flow is unaffected.

### 4. Get MediaConvert Endpoint
Run once: `aws mediaconvert describe-endpoints --region eu-north-1`
Copy the URL (format: `https://XXXXXXXX.mediaconvert.eu-north-1.amazonaws.com`)

---

## Backend Changes

### New env vars (`backend/.env`)
```
MEDIACONVERT_ENDPOINT=https://XXXXXXXX.mediaconvert.eu-north-1.amazonaws.com
MEDIACONVERT_ROLE_ARN=arn:aws:iam::958202485099:role/MediaConvertS3Role
```

### New dependency
```
npm install @aws-sdk/client-mediaconvert
```

### Changes to `backend/server.js`

**New imports & client:**
```js
import { MediaConvertClient, CreateJobCommand } from '@aws-sdk/client-mediaconvert';
import { HeadObjectCommand } from '@aws-sdk/client-s3';

const mediaConvertClient = new MediaConvertClient({
  region: process.env.AWS_REGION,
  endpoint: process.env.MEDIACONVERT_ENDPOINT,
  credentials: { accessKeyId: process.env.AWS_ACCESS_KEY_ID,
                  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY },
});
```

**Helper: `hlsBaseKey(videoKey)`**
Maps `videos/1234-myvideo.mp4` → `hls/1234-myvideo`
```js
function hlsBaseKey(videoKey) {
  const filename = videoKey.replace('videos/', '');
  const basename = filename.replace(/\.[^/.]+$/, '');
  return `hls/${basename}`;
}
```

**New endpoint: `POST /api/transcode`**
Accepts `{ videoKey }`, submits a MediaConvert HLS job with 4 renditions, returns `{ jobId }`.

**New endpoint: `GET /api/hls-status/:videoKey`**
Does `HeadObject` on `{hlsBaseKey}/master.m3u8`. Returns `{ ready: true, hlsUrl }` or `{ ready: false }`.
`hlsUrl` = `https://{BUCKET}.s3.{REGION}.amazonaws.com/{masterKey}` (public URL, no signing needed)

**MediaConvert job — 4 renditions:**

| Name | Height | Video Bitrate | Audio Bitrate |
|------|--------|---------------|---------------|
| `_360p`  | 360  | 600 kbps  | 96 kbps |
| `_480p`  | 480  | 1000 kbps | 96 kbps |
| `_720p`  | 720  | 2500 kbps | 128 kbps |
| `_1080p` | 1080 | 4500 kbps | 128 kbps |

HLS Group settings: segment length 6s, `DirectoryStructure: SINGLE_DIRECTORY`
Output S3 path: `s3://{BUCKET}/{hlsBaseKey}/`

---

## Frontend Changes

### New dependency
```
npm install hls.js
```

### `frontend/src/components/Uploader.jsx`
After successful S3 PUT, call `/api/transcode`:
```js
await fetch('/api/transcode', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ videoKey: key }),
});
// Update success message to mention HLS transcoding queued
```

### `frontend/src/components/VideoGallery.jsx`
In `handlePlayVideo`, fetch MP4 URL and HLS status **in parallel**:
```js
const [playRes, hlsRes] = await Promise.all([
  fetch(`/api/play-url/${encodeURIComponent(video.key)}`),
  fetch(`/api/hls-status/${encodeURIComponent(video.key)}`),
]);
const { playUrl } = await playRes.json();
const hlsData = await hlsRes.json();
setPlayerData({ mp4Url: playUrl, hlsUrl: hlsData.ready ? hlsData.hlsUrl : null });
```
Pass `mp4Url` and `hlsUrl` as props to `VideoPlayer` (replacing the old single `videoKey` prop).

### `frontend/src/components/VideoPlayer.jsx` — Full Rewrite
Props: `mp4Url`, `hlsUrl`, `onClose`

Logic:
1. `useRef` for the `<video>` element and hls.js instance
2. `useEffect` on `[hlsUrl, mp4Url]`:
   - If `hlsUrl` and `Hls.isSupported()`: init hls.js, `loadSource(hlsUrl)`, `attachMedia(video)`, listen for `MANIFEST_PARSED` to populate quality levels, listen for fatal errors to fall back to MP4
   - Else if `hlsUrl` and `video.canPlayType('application/vnd.apple.mpegurl')`: native HLS (Safari)
   - Else: set `video.src = mp4Url` directly
3. Cleanup: destroy hls.js instance on unmount
4. Quality selector `<select>` shown only when hls.js levels are available:
   - Option `-1` = "Auto"
   - Options `0..n` = "360p (600kbps)", "480p (1000kbps)", etc. (from `level.height` + `level.bitrate`)
   - On change: `hls.currentLevel = selectedIndex`
5. Status badge: when `hlsUrl === null`, show "Playing original MP4 — HLS processing in background"

---

## File Changes Summary

| File | Change |
|------|--------|
| `backend/server.js` | Add MediaConvert client, `hlsBaseKey`, `buildMediaConvertJob`, `POST /api/transcode`, `GET /api/hls-status/:videoKey`, `HeadObjectCommand` import |
| `backend/package.json` | Add `@aws-sdk/client-mediaconvert` |
| `backend/.env` | Add `MEDIACONVERT_ENDPOINT`, `MEDIACONVERT_ROLE_ARN` |
| `frontend/src/components/VideoPlayer.jsx` | Full rewrite: hls.js, quality selector, dual-prop API |
| `frontend/src/components/VideoGallery.jsx` | Parallel fetch for HLS status, updated props to VideoPlayer |
| `frontend/src/components/Uploader.jsx` | POST `/api/transcode` after upload success |
| `frontend/package.json` | Add `hls.js` |

---

## Verification

1. AWS Console: Confirm `MediaConvertS3Role` created, user policy updated, S3 bucket policy applied
2. Run `aws mediaconvert describe-endpoints --region eu-north-1` → copy endpoint into `.env`
3. Restart backend: `cd backend && npm install && npm start`
4. Install frontend dep: `cd frontend && npm install`
5. Upload a video → see "HLS transcoding queued" message
6. Wait ~2–5 min → check AWS MediaConvert Console for completed job
7. Check S3 bucket `hls/` prefix for `master.m3u8` and `.ts` segments
8. In gallery, click the video → quality selector dropdown appears with 360p/480p/720p/1080p + Auto
9. Switch quality mid-playback and verify stream changes
10. For a new (untranscoded) video: player shows "Playing original MP4" badge and no quality selector
