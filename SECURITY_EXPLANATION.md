# Security & Least Privilege Explained

This document explains the security model and why each component is necessary.

---

## Problem: Secure Video Upload & Streaming

**Requirements:**
- Users can upload videos
- Users can watch videos
- S3 bucket is private (no public access)
- Application credentials never exposed to users
- Minimal permissions granted

**Challenge:** How do we let browsers upload to S3 without exposing credentials?

**Solution:** Pre-signed URLs

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        User's Browser                            │
│  ┌──────────────────────┐          ┌──────────────────────┐    │
│  │   Upload Video       │          │   Play Video         │    │
│  │  (Drag & Drop)       │          │  (Click & Watch)     │    │
│  └──────────────────────┘          └──────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
          ▲                                      ▲
          │ Step 1:                             │ Step 4:
          │ "Get upload URL"                    │ "Get playback URL"
          │                                      │
          ▼                                      ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Backend Server                                 │
│  ┌──────────────────────────────────────────────────────┐      │
│  │  Express.js (Node.js)                                │      │
│  │  ┌────────────────────────────────────────────────┐  │      │
│  │  │ Step 2: Generate Pre-signed URL               │  │      │
│  │  │ - AWS SDK v3                                   │  │      │
│  │  │ - IAM Credentials (stored in backend)         │  │      │
│  │  │ - Returns temporary URL to browser             │  │      │
│  │  └────────────────────────────────────────────────┘  │      │
│  │  ┌────────────────────────────────────────────────┐  │      │
│  │  │ Step 3: List Videos                            │  │      │
│  │  │ - Query S3 bucket for objects                 │  │      │
│  │  │ - Return metadata to browser                   │  │      │
│  │  └────────────────────────────────────────────────┘  │      │
│  └──────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────┘
          ▲                                      ▲
          │ Uses AWS                             │ Uses AWS
          │ Credentials                          │ Credentials
          └──────────────────┬───────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    AWS S3 Bucket (Private)                       │
│  ┌──────────────────────────────────────────────────────┐      │
│  │                    videos/                           │      │
│  │  ┌──────────────────────────────────────────────┐   │      │
│  │  │ video1.mp4 (only accessible via pre-signed)│   │      │
│  │  │ video2.mp4 (only accessible via pre-signed)│   │      │
│  │  │ video3.mp4 (only accessible via pre-signed)│   │      │
│  │  └──────────────────────────────────────────────┘   │      │
│  │                                                      │      │
│  │  ❌ Block all public access: ON                     │      │
│  │  ❌ No public URLs allowed                          │      │
│  │  ❌ Only pre-signed URLs work                       │      │
│  └──────────────────────────────────────────────────────┘      │
└─────────────────────────────────────────────────────────────────┘
```

---

## Key Security Concepts

### 1. Pre-signed URLs

**What:** Temporary URLs that give time-limited access to S3 objects

**Why:**
- ✅ Secure - expires automatically (15 min upload, 1 hour playback)
- ✅ No credentials in browser - user never sees AWS keys
- ✅ Limited scope - can only access specific object
- ✅ Auditable - S3 logs all access

**Example Flow:**

```
Browser: "I want to upload video1.mp4"
         ↓
Backend: "I'll generate a temporary upload URL for you"
         (uses IAM credentials to sign URL)
         ↓
Browser: GET pre-signed URL (e.g., https://s3.amazonaws.com/bucket/video1.mp4?AWSAccessKeyId=...&Signature=...&Expires=...)
         ↓
Browser: Upload directly to S3 using that URL (no backend involved)
         ↓
S3:      "This URL is signed by authorized user, allowing PUT operation"
         Accepts upload ✅
         ↓
URL:     Expires after 15 minutes - no longer valid
```

### 2. Least Privilege Access

**What:** IAM user has ONLY the minimum permissions needed

**Why:**
- ✅ Security - even if credentials leak, damage is limited
- ✅ Compliance - meets industry standards (PCI-DSS, HIPAA, etc.)
- ✅ Audit - easier to track what went wrong
- ✅ Defense in depth - limits blast radius

**Our IAM Policy Breakdown:**

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListBucketContents",
      "Effect": "Allow",
      "Action": ["s3:ListBucket", "s3:GetBucketLocation"],
      "Resource": "arn:aws:s3:::bucket-name"
    },
    ...
  ]
}
```

| Permission | What It Does | Why We Need It |
|------------|-------------|----------------|
| `s3:ListBucket` | List all objects in bucket | Gallery needs to show videos |
| `s3:GetBucketLocation` | Get bucket region | AWS SDK needs bucket location |
| `s3:PutObject` | Upload new files | Users upload videos |
| `s3:GetObject` | Download/stream files | Users watch videos |
| `s3:GetObjectVersion` | Access past versions | In case object is versioned |

**What We EXPLICITLY DENY:**
- ❌ `s3:DeleteObject` - Can't delete videos (accidental data loss)
- ❌ `s3:PutBucketPolicy` - Can't change bucket permissions (security risk)
- ❌ `s3:ListAllBuckets` - Can't see other buckets (isolation)
- ❌ `iam:*` - No IAM permissions (prevent privilege escalation)

### 3. Resource-Level Restrictions

**Our Policy Limits Access to `videos/` Folder Only:**

```
❌ Cannot access: videos/../../admin/config.json
❌ Cannot access: sensitive-data/file.txt
✅ Can access: videos/my-video.mp4
✅ Can access: videos/2024-03-15/presentation.mp4
```

**Why:**
- Even if credentials leak, attacker can't access other data
- If multiple projects use same AWS account, they're isolated

---

## Data Flow with Security

### Upload Flow

```
1. USER CLICKS "UPLOAD"
   ↓
2. BROWSER SENDS:
   {
     "filename": "my-video.mp4",
     "contentType": "video/mp4"
   }
   ↓
3. BACKEND RECEIVES (secure, over HTTPS)
   ↓
4. BACKEND CHECKS:
   - Is user authorized? (in production: verify JWT/session)
   - Is filename valid? (no path traversal attacks)
   ↓
5. BACKEND SIGNS REQUEST USING IAM CREDENTIALS:
   (stored in .env, never sent to user)
   AWS SDK creates pre-signed URL:
   https://s3.amazonaws.com/videos/1234567890-my-video.mp4?
     &AWSAccessKeyId=AKIAIOSFODNN7EXAMPLE
     &Expires=1710520900
     &Signature=qGdytQMkh8UFoDTXrO/IYdr8SDk%3D
   ↓
6. BACKEND RETURNS TO BROWSER:
   {
     "uploadUrl": "https://s3.amazonaws.com/...",
     "expiresIn": 900
   }
   ↓
7. BROWSER UPLOADS DIRECTLY TO S3:
   PUT https://s3.amazonaws.com/videos/... ← pre-signed URL
   Body: video file bytes

   Backend is NOT involved ← more efficient, less load
   ↓
8. S3 VALIDATES:
   - Is URL signature valid? (signed by AWS credentials)
   - Has 15 minutes passed? (check expiration)
   - Is it a PUT request? (allowed by signature)
   ↓
9. S3 ACCEPTS UPLOAD ✅
   Video stored in bucket
   ↓
10. BROWSER SHOWS SUCCESS ✅
    "Video uploaded successfully"
```

### Playback Flow

```
1. USER CLICKS VIDEO IN GALLERY
   ↓
2. BROWSER REQUESTS:
   GET /api/play-url/videos/1234567890-my-video.mp4
   ↓
3. BACKEND RECEIVES
   ↓
4. BACKEND VALIDATES:
   - Key starts with "videos/" (security check)
   - Key exists in bucket (optional)
   ↓
5. BACKEND GENERATES PLAYBACK URL:
   AWS SDK signs GET request (1 hour expiry):
   https://s3.amazonaws.com/videos/...?
     &AWSAccessKeyId=AKIAIOSFODNN7EXAMPLE
     &Expires=1710524500
     &Signature=...
   ↓
6. BACKEND RETURNS TO BROWSER:
   {
     "playUrl": "https://s3.amazonaws.com/..."
   }
   ↓
7. BROWSER SETS <video src={playUrl}>
   ↓
8. BROWSER STREAMS FROM S3:
   GET https://s3.amazonaws.com/videos/... ← pre-signed URL

   S3 sends video data via HTTP range requests
   Browser plays video ✅
   ↓
9. URL EXPIRES AFTER 1 HOUR:
   User can't access video after expiration
   (good for sensitive content)
```

---

## Why NOT Public Access?

Some might ask: "Why not just make the S3 bucket public?"

**❌ Public Access Problems:**

```
Problems with Public Bucket:
1. Anyone with bucket URL can view all videos
2. Anyone can download all videos
3. Can't control access (no expiration, no authentication)
4. Bandwidth costs (no metering)
5. No audit trail (who watched what?)
6. Doesn't meet compliance requirements
7. Can't revoke access (permanent URLs)
```

**✅ Pre-signed URL Benefits:**

```
Benefits:
1. Only authorized URLs work (signed with AWS credentials)
2. Temporary access (auto-expires)
3. Can track who accessed what (S3 logs)
4. Can revoke access (invalidate credential)
5. Compliant with security standards
6. Can audit and monitor
7. Can set custom expiration per video
```

---

## Credential Security

### ✅ Secure: Credentials in Backend Only

```
┌─────────────────────────────────┐
│   Backend Server (.env file)    │
│   AWS_ACCESS_KEY_ID=...        │
│   AWS_SECRET_ACCESS_KEY=...    │ ← Protected
│   (not exposed to users)         │
└─────────────────────────────────┘
        ↓
   Generates pre-signed URLs
   Signs requests
   Validates access
        ↓
┌─────────────────────────────────┐
│   Browser / React App            │
│   Never sees AWS credentials    │
│   Only receives signed URLs     │
│   (expires soon)                │
└─────────────────────────────────┘
```

### ❌ Insecure: Credentials in Frontend

```
❌ NEVER DO THIS:
┌─────────────────────────────────┐
│   Browser / React App            │
│   AWS_ACCESS_KEY_ID=...        │
│   AWS_SECRET_ACCESS_KEY=...    │ ← PUBLIC!
│   (exposed to everyone)          │
└─────────────────────────────────┘
        ↓
   Problems:
   - Any user can see credentials in browser
   - Credentials in JavaScript visible in source
   - Can be extracted from network requests
   - Full S3 access for anyone who has them
   - Can delete your bucket, access other buckets
```

---

## AWS Free Tier Cost Analysis

### Upload (10 MB video)

| Operation | Cost | Free Tier | Status |
|-----------|------|-----------|--------|
| Generate pre-signed URL | Free | Unlimited | ✅ |
| Upload to S3 (2,000 PUT/month) | $0.005/PUT | 2,000 free | ✅ |
| Storage (5 GB total) | $0.023/GB | 5 GB free | ✅ |

**10 videos (100 MB each) = $0.00 cost** ✅

### Playback (Stream 100 MB video)

| Operation | Cost | Free Tier | Status |
|-----------|------|-----------|--------|
| Generate pre-signed URL | Free | Unlimited | ✅ |
| Download from S3 (20K GET/month) | $0.0004/GET | 20,000 free | ✅ |
| Data transfer (100 GB/month) | $0.09/GB over 100GB | 100 GB free | ✅ |

**100 views of 100 MB video = $0.00 cost** ✅

**Monthly estimate for moderate usage:** ~$0-5

---

## Checklist: Is My Setup Secure?

- [ ] S3 bucket is **private** (block all public access: ON)
- [ ] IAM user uses **least privilege** (videos/ folder only)
- [ ] AWS credentials are **in backend only** (not in React code)
- [ ] `.env` file is in `.gitignore` (never committed)
- [ ] Pre-signed URLs have **expiration** (15 min upload, 1 hr playback)
- [ ] Backend validates keys (prevents path traversal attacks)
- [ ] Using HTTPS in production (encrypt in transit)
- [ ] Access keys rotated periodically (every 6 months)
- [ ] Bucket logging enabled (audit trail - optional)
- [ ] MFA enabled on main AWS account (optional but recommended)

---

## References

- [AWS Pre-signed URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html)
- [IAM Best Practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
- [Least Privilege Principle](https://en.wikipedia.org/wiki/Principle_of_least_privilege)
- [OWASP Security Guidelines](https://owasp.org/)
- [AWS SDK v3 Security](https://docs.aws.amazon.com/sdk-for-javascript/v3/)

