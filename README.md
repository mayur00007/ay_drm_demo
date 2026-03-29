# Video Platform

A secure, modern web application for uploading and playing videos using AWS S3 with pre-signed URLs. Built with React, Node.js/Express, and Tailwind CSS.

## Features

- **Admin Upload**: Drag-and-drop interface with real-time upload progress
- **Video Gallery**: Responsive grid view of uploaded videos
- **Secure Playback**: Pre-signed URLs for playback without public bucket access
- **Direct S3 Upload**: Browser uploads directly to S3, bypassing backend
- **AWS SDK v3**: Modern AWS SDK with secure credential handling

## Architecture

```
┌─────────────────┐         ┌──────────────┐       ┌─────────────────┐
│   React App     │◄───────►│   Express    │◄─────►│   AWS S3        │
│   (Port 5173)   │         │   (Port 3001)│       │   (Private)     │
└─────────────────┘         └──────────────┘       └─────────────────┘
  • Admin Upload              • Generate URLs       • Store videos
  • Video Gallery             • List videos         • No public access
  • Video Player              • AWS SDK v3          • Pre-signed URLs
```

## Prerequisites

- Node.js 16+ and npm
- AWS Account with S3 bucket
- AWS IAM user with S3 permissions

## Setup

### 1. Create S3 Bucket

In AWS Console:

1. Create an S3 bucket (e.g., `my-video-bucket`)
2. **Block all public access** - Make sure bucket is private
3. Create an IAM user with these permissions:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::my-video-bucket",
        "arn:aws:s3:::my-video-bucket/*"
      ]
    }
  ]
}
```

4. Generate Access Key ID and Secret Access Key for the IAM user

### 2. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env`:

```
AWS_ACCESS_KEY_ID=your_access_key_id
AWS_SECRET_ACCESS_KEY=your_secret_access_key
AWS_REGION=us-east-1
S3_BUCKET_NAME=my-video-bucket
PORT=3001
```

### 3. Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The frontend will start on `http://localhost:5173` and proxy API requests to the backend at `http://localhost:3001`.

### 4. Start Backend

In a new terminal:

```bash
cd backend
npm start
# or for development with auto-reload:
npm run dev
```

The backend will start on `http://localhost:3001`.

## API Endpoints

### POST `/api/upload-url`

Generate a pre-signed URL for uploading a video.

**Request:**
```json
{
  "filename": "my-video.mp4",
  "contentType": "video/mp4"
}
```

**Response:**
```json
{
  "uploadUrl": "https://s3.amazonaws.com/...",
  "key": "videos/1234567890-my-video.mp4",
  "expiresIn": 900
}
```

### GET `/api/videos`

List all videos in the bucket.

**Response:**
```json
[
  {
    "key": "videos/1234567890-video1.mp4",
    "filename": "video1.mp4",
    "size": 1024000,
    "lastModified": "2024-03-15T10:30:00Z"
  }
]
```

### GET `/api/play-url/:key`

Generate a pre-signed URL for playback.

**Parameters:**
- `key` (URL-encoded): Video key from `/api/videos`

**Response:**
```json
{
  "playUrl": "https://s3.amazonaws.com/...",
  "expiresIn": 3600
}
```

## Security

### Best Practices Implemented

✅ **Private S3 Bucket** - No public access
✅ **Pre-signed URLs** - Temporary access only
✅ **AWS Credentials Server-side** - Never exposed to frontend
✅ **CORS Configured** - API calls validated by origin
✅ **AWS SDK v3** - Modern, secure SDK with smaller bundle
✅ **Expiring URLs** - 15 min for uploads, 1 hour for playback

### S3 Bucket Policy

Make sure your S3 bucket has:
- Block public access: ✅ Enabled
- Private by default
- Only accessible via pre-signed URLs or IAM credentials

## Development

### Project Structure

```
web-video-platform/
├── backend/
│   ├── server.js              # Express server + S3 routes
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.jsx            # Main app with nav
│   │   ├── main.jsx           # React entry point
│   │   ├── index.css          # Tailwind styles
│   │   └── components/
│   │       ├── Uploader.jsx   # Drag-drop upload
│   │       ├── VideoGallery.jsx # Video list
│   │       └── VideoPlayer.jsx # Video modal player
│   ├── package.json
│   ├── vite.config.js
│   └── index.html
└── README.md
```

### Building for Production

**Frontend:**
```bash
cd frontend
npm run build
# Output: dist/
```

**Backend:**
- Ensure AWS credentials are set as environment variables (not in .env)
- Deploy to your preferred platform (Heroku, AWS Lambda, etc.)

## Troubleshooting

### Videos not uploading

1. Check AWS credentials in `backend/.env`
2. Ensure IAM user has `s3:PutObject` permission
3. Check browser console for CORS errors
4. Verify S3 bucket name matches env variable

### Gallery shows no videos

1. Confirm videos uploaded successfully (check S3 console)
2. Ensure backend is running on port 3001
3. Check browser console for API errors
4. Verify S3 bucket CORS configuration allows ListBucket

### Playback fails

1. Ensure pre-signed URL hasn't expired
2. Check S3 bucket has the video object
3. Verify ContentType matches video format
4. Check browser console for CORS errors

## License

MIT

## Support

For issues or questions, check:
- AWS SDK v3 Documentation: https://docs.aws.amazon.com/sdk-for-javascript/
- Express Documentation: https://expressjs.com/
- React Documentation: https://react.dev/
- Tailwind CSS Documentation: https://tailwindcss.com/
