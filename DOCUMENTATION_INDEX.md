# Documentation Index

Complete guide to setting up and using the Video Platform application.

---

## 📚 Core Documentation

### 1. **README.md** - Quick Overview
- Project overview and features
- Prerequisites and quick setup
- API endpoints reference
- Security best practices
- **Start here if you just want to get running**

### 2. **AWS_SETUP_GUIDE.md** - Step-by-Step AWS Configuration
- Detailed walkthrough of AWS setup
- Creating S3 bucket
- Configuring bucket security
- Creating IAM user with least privilege
- Generating access keys
- Configuring .env file
- Verifying setup
- **Follow this to set up your AWS infrastructure**

### 3. **AWS_SETUP_CHECKLIST.md** - Interactive Checklist
- Checkbox-based progress tracker
- Phases 1-9 of setup
- Quick reference values
- Troubleshooting quick links
- **Use this while following AWS_SETUP_GUIDE.md to track progress**

### 4. **SECURITY_EXPLANATION.md** - Deep Dive into Security
- Pre-signed URLs explained
- Least privilege access explained
- Data flow diagrams with security
- Why we don't use public buckets
- Credential security model
- Cost analysis
- Security checklist
- **Read this to understand the security model**

### 5. **TROUBLESHOOTING.md** - Problem Solving Guide
- Common issues and solutions
- AWS setup troubleshooting
- Backend issues
- Frontend issues
- Upload/playback issues
- CORS and network issues
- Debug checklist
- **Refer to this when something doesn't work**

---

## 📂 Project Files

```
web-video-platform/
│
├── 📖 Documentation
│   ├── README.md ........................... Quick start guide
│   ├── AWS_SETUP_GUIDE.md .................. Step-by-step AWS setup
│   ├── AWS_SETUP_CHECKLIST.md .............. Interactive checklist
│   ├── SECURITY_EXPLANATION.md ............ Security deep dive
│   ├── TROUBLESHOOTING.md ................. Problem solutions
│   └── DOCUMENTATION_INDEX.md ............. This file
│
├── backend/ .............................. Node.js/Express server
│   ├── server.js ......................... Main server with S3 endpoints
│   ├── package.json ...................... Dependencies
│   ├── .env.example ...................... Template for credentials
│   └── .env ............................. Your AWS credentials (NOT in git!)
│
├── frontend/ ............................ React + Vite app
│   ├── src/
│   │   ├── main.jsx ..................... React entry point
│   │   ├── App.jsx ...................... Main app with navigation
│   │   ├── index.css .................... Tailwind styles
│   │   └── components/
│   │       ├── Uploader.jsx ............ Drag-drop upload component
│   │       ├── VideoGallery.jsx ........ Video list component
│   │       └── VideoPlayer.jsx ......... Video player component
│   ├── package.json ..................... Dependencies
│   ├── vite.config.js ................... Vite configuration
│   ├── tailwind.config.js ............... Tailwind configuration
│   ├── postcss.config.js ................ PostCSS configuration
│   └── index.html ....................... HTML entry point
│
├── .env.example ......................... Root-level env template
└── (other config files)
```

---

## 🚀 Quick Start (5 Minutes)

If you already have AWS credentials:

```bash
# 1. Go to backend
cd backend

# 2. Create .env with your credentials
cp .env.example .env
# Edit .env and fill in:
# - AWS_ACCESS_KEY_ID
# - AWS_SECRET_ACCESS_KEY
# - AWS_REGION
# - S3_BUCKET_NAME

# 3. Install and start backend
npm install
npm start

# 4. In new terminal, start frontend
cd frontend
npm install
npm run dev

# 5. Open http://localhost:5173
```

---

## 📋 First-Time Setup (20 Minutes)

If you don't have AWS credentials yet:

1. **Read:** [AWS_SETUP_GUIDE.md](./AWS_SETUP_GUIDE.md) (comprehensive guide)
2. **Follow:** [AWS_SETUP_CHECKLIST.md](./AWS_SETUP_CHECKLIST.md) (while setting up)
3. **Understand:** [SECURITY_EXPLANATION.md](./SECURITY_EXPLANATION.md) (learn why)
4. **Test:** Follow Quick Start above
5. **Troubleshoot:** Use [TROUBLESHOOTING.md](./TROUBLESHOOTING.md) if needed

---

## 🔐 Security First

**Before deploying to production, read:**
- [SECURITY_EXPLANATION.md](./SECURITY_EXPLANATION.md) - Understand the security model
- [AWS_SETUP_GUIDE.md Step 4](./AWS_SETUP_GUIDE.md#step-4-create-least-privilege-policy) - Least privilege policy
- [TROUBLESHOOTING.md Security section](./TROUBLESHOOTING.md) - Common security issues

**Key Security Points:**
- ✅ S3 bucket is **private** (no public access)
- ✅ Pre-signed URLs have **expiration** (temp access only)
- ✅ AWS credentials **never exposed** to frontend
- ✅ `.env` is in `.gitignore` (never committed)
- ✅ Least privilege IAM policy (videos/ folder only)

---

## 🛠️ Development Workflow

### Start Local Development

**Terminal 1 - Backend:**
```bash
cd backend
npm install  # First time only
npm start    # or: npm run dev
```

**Terminal 2 - Frontend:**
```bash
cd frontend
npm install  # First time only
npm run dev
```

Open http://localhost:5173

### Typical Workflow

1. Go to "Admin Upload" tab
2. Drag and drop a video file
3. Wait for upload to complete (see progress bar)
4. Go to "Video Gallery" tab
5. See video appears in the list
6. Click video to play in modal player
7. Watch video stream from S3 ✅

---

## 🔧 Configuration Files

### `.env` File (Backend)

Located in: `backend/.env`

```env
# AWS Credentials (from IAM user)
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY

# AWS Configuration
AWS_REGION=us-east-1                          # Region where bucket exists
S3_BUCKET_NAME=video-platform-john-2024-03-15  # Your S3 bucket name

# Server Configuration
PORT=3001                                     # Backend server port
```

**⚠️ Important:**
- NEVER commit this file to Git
- Add `backend/.env` to `.gitignore`
- Store securely (password manager for production)
- Rotate keys every 6 months

### `vite.config.js` (Frontend)

Handles API proxy:
```js
server: {
  proxy: {
    '/api': {
      target: 'http://localhost:3001',  // Points to backend
      changeOrigin: true,
    },
  },
}
```

Change port if backend runs on different port.

---

## 📊 API Endpoints

All endpoints are proxied through frontend and handled by backend.

### POST `/api/upload-url`
Generate pre-signed URL for uploading videos.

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
  "key": "videos/1710520000000-my-video.mp4",
  "expiresIn": 900
}
```

### GET `/api/videos`
List all videos in the bucket.

**Response:**
```json
[
  {
    "key": "videos/1710520000000-video1.mp4",
    "filename": "video1.mp4",
    "size": 52428800,
    "lastModified": "2024-03-15T10:30:00Z"
  }
]
```

### GET `/api/play-url/:key`
Generate pre-signed URL for playback.

**Response:**
```json
{
  "playUrl": "https://s3.amazonaws.com/...",
  "expiresIn": 3600
}
```

---

## 🐛 Debugging

### Check Backend Health

```bash
curl http://localhost:3001/health
# Should return: {"status":"ok"}
```

### Test API Endpoints

```bash
# Get upload URL
curl -X POST http://localhost:3001/api/upload-url \
  -H "Content-Type: application/json" \
  -d '{"filename":"test.mp4","contentType":"video/mp4"}'

# List videos
curl http://localhost:3001/api/videos
```

### Browser Console

Right-click → Inspect → Console tab

Check for:
- JavaScript errors (red messages)
- Network errors (failed requests)
- CORS issues (blue security warnings)

### Network Tab

Right-click → Inspect → Network tab

Check:
- `/api/upload-url` - Should return 200 with JSON
- `/api/videos` - Should return 200 with array
- `/api/play-url/*` - Should return 200 with signed URL
- S3 upload - Should show 200 (green)

---

## ❓ Common Questions

**Q: Can I use this without AWS?**
A: No, this is specifically built for AWS S3. For other storage, you'd need to rewrite the backend.

**Q: How much will this cost?**
A: Free tier covers: 5 GB storage, 20K GETs, 2K PUTs/month. ~$0 for testing.

**Q: Can I make the bucket public?**
A: Not recommended. Pre-signed URLs are more secure and flexible.

**Q: What's the max video size?**
A: S3 supports up to 5 TB per object. Browser uploads limited by network speed.

**Q: Do I need to run both backend and frontend?**
A: Yes. Backend generates signed URLs, frontend provides UI.

**Q: Can I deploy this to production?**
A: Yes! See README.md "Building for Production" section.

---

## 📚 External Resources

- [AWS S3 Documentation](https://docs.aws.amazon.com/s3/)
- [AWS Pre-signed URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html)
- [AWS IAM Best Practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
- [AWS SDK v3 for JavaScript](https://docs.aws.amazon.com/sdk-for-javascript/v3/)
- [Express.js Documentation](https://expressjs.com/)
- [React Documentation](https://react.dev/)
- [Tailwind CSS Documentation](https://tailwindcss.com/)
- [AWS Free Tier](https://aws.amazon.com/free/)

---

## 📞 Need Help?

**Issue Type** | **Document**
---|---
"How do I set up AWS?" | [AWS_SETUP_GUIDE.md](./AWS_SETUP_GUIDE.md)
"Something doesn't work" | [TROUBLESHOOTING.md](./TROUBLESHOOTING.md)
"How is this secure?" | [SECURITY_EXPLANATION.md](./SECURITY_EXPLANATION.md)
"Quick overview" | [README.md](./README.md)
"Track my progress" | [AWS_SETUP_CHECKLIST.md](./AWS_SETUP_CHECKLIST.md)

---

## ✅ Setup Verification

Once you complete setup, you should be able to:

- [ ] Start backend: `npm start` (runs on :3001)
- [ ] Start frontend: `npm run dev` (runs on :5173)
- [ ] See health endpoint: `curl http://localhost:3001/health`
- [ ] Upload video: Drag-drop in Admin tab
- [ ] See upload progress: Progress bar shows 0-100%
- [ ] View in gallery: Video appears in Gallery tab
- [ ] Play video: Click video, opens modal player
- [ ] Stream video: Video plays with controls

If all ✅, you're ready to use the application!

---

## 🎓 Learning Path

### For Beginners
1. Read README.md
2. Follow AWS_SETUP_GUIDE.md
3. Use AWS_SETUP_CHECKLIST.md
4. Test the app
5. Read SECURITY_EXPLANATION.md

### For Experienced Developers
1. Skim README.md
2. Use AWS_SETUP_CHECKLIST.md for quick reference
3. Copy policy from AWS_SETUP_GUIDE.md Step 4
4. Configure .env
5. Start app and test

### For Security-Focused Users
1. Read SECURITY_EXPLANATION.md first
2. Review IAM policy in AWS_SETUP_GUIDE.md Step 4
3. Verify S3 bucket security
4. Check .gitignore for .env
5. Plan credential rotation strategy

---

## 📝 Last Updated

- Created: 2024-03-15
- Version: 1.0.0
- React: 18.2.0
- Express: 4.18.2
- AWS SDK v3: 3.410.0

---

**Welcome to the Video Platform! 🚀**

Start with the appropriate document above based on your experience level.
