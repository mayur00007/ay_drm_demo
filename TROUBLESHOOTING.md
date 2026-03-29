# Troubleshooting Guide

Common issues and their solutions.

---

## Table of Contents

1. [AWS Setup Issues](#aws-setup-issues)
2. [Backend Issues](#backend-issues)
3. [Frontend Issues](#frontend-issues)
4. [Upload Issues](#upload-issues)
5. [Playback Issues](#playback-issues)
6. [Network & CORS Issues](#network--cors-issues)

---

## AWS Setup Issues

### Issue: "Invalid Access Key ID"

**Error Message:**
```
InvalidAccessKeyId: The AWS Access Key ID you provided does not exist in our records.
```

**Causes:**
- ❌ Access Key ID is wrong
- ❌ Access Key has been deleted
- ❌ Copy-paste error (extra spaces)

**Solutions:**

1. **Check .env file for typos:**
   ```env
   # Wrong (extra space)
   AWS_ACCESS_KEY_ID= AKIAIOSFODNN7EXAMPLE

   # Wrong (missing character)
   AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPL

   # Correct
   AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
   ```

2. **Verify key exists in AWS:**
   - Go to IAM → Users → Your User
   - Click "Security credentials" tab
   - Check if access key is listed
   - If it shows "Deleted", you need to create a new one

3. **Generate new access keys:**
   - In IAM, click your user
   - Go to "Security credentials" tab
   - Click "Create access key"
   - Copy both Access Key ID and Secret Access Key
   - Update .env file
   - Restart backend server

---

### Issue: "The request signature we calculated does not match the signature provided"

**Error Message:**
```
SignatureDoesNotMatch: The request signature we calculated does not match the signature provided.
```

**Causes:**
- ❌ Secret Access Key is wrong
- ❌ Secret Access Key has extra spaces
- ❌ AWS credentials are expired

**Solutions:**

1. **Check .env for spaces:**
   ```bash
   # In backend/.env, check there are NO spaces around the = sign
   # Wrong:
   AWS_SECRET_ACCESS_KEY = wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY

   # Correct:
   AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
   ```

2. **Regenerate credentials:**
   - Old Secret Access Key can't be recovered
   - Must delete and create new one:
     - IAM → Users → Your User
     - Security credentials tab
     - Find old key, click "Delete"
     - Click "Create access key"
     - Copy new values to .env

3. **Restart backend:**
   ```bash
   # Stop server (Ctrl+C)
   # Start again
   npm start
   ```

---

### Issue: "Access Denied" or "User is not authorized to perform: s3:GetObject"

**Error Message:**
```
User: arn:aws:iam::123456789012:user/video-platform-app-user is not authorized to perform: s3:GetObject on resource: arn:aws:s3:::bucket-name/videos/video1.mp4
```

**Causes:**
- ❌ Policy not attached to user
- ❌ Policy doesn't include required actions
- ❌ Bucket name in policy doesn't match actual bucket name
- ❌ IAM changes not propagated (caching)

**Solutions:**

1. **Verify policy is attached:**
   - IAM → Users → Your User
   - Click "Permissions" tab
   - Should see `video-platform-least-privilege` in list
   - If not, click "Add permissions" and attach it

2. **Verify policy has correct bucket name:**
   - IAM → Policies
   - Click `video-platform-least-privilege`
   - Click "Edit policy"
   - Check JSON for your bucket name
   - If using placeholder `BUCKET-NAME`, update it:
     ```json
     "Resource": "arn:aws:s3:::your-actual-bucket-name/videos/*"
     ```

3. **Wait for IAM propagation:**
   - IAM changes can take up to 5 minutes
   - Stop backend, wait 30 seconds, restart:
     ```bash
     # Ctrl+C to stop
     # Wait 5-10 seconds
     npm start
     ```

4. **Create new policy if needed:**
   - Go to AWS_SETUP_GUIDE.md Step 4
   - Create policy again with correct bucket name

---

### Issue: "No such bucket"

**Error Message:**
```
NoSuchBucket: The specified bucket does not exist
```

**Causes:**
- ❌ Bucket name in .env is wrong
- ❌ Bucket was deleted
- ❌ Bucket exists in different region

**Solutions:**

1. **Verify bucket exists:**
   - Go to S3 dashboard
   - Look for your bucket in the list
   - If not there, create new bucket (Step 1 in AWS_SETUP_GUIDE.md)

2. **Check .env bucket name:**
   ```bash
   # In backend/.env
   # Make sure S3_BUCKET_NAME matches exactly

   # Get correct name from AWS Console:
   # S3 → Buckets → Copy bucket name exactly

   S3_BUCKET_NAME=video-platform-john-2024-03-15
   ```

3. **Check bucket region:**
   - In S3 console, click bucket
   - Check the region in top-right
   - Make sure AWS_REGION in .env matches:
     ```env
     # If bucket is in us-west-2, use:
     AWS_REGION=us-west-2
     ```

---

### Issue: Bucket name already exists / not available

**Error Message:**
```
BucketAlreadyExists: The requested bucket name is not available.
```

**Causes:**
- ❌ Name is taken by someone else (S3 names are globally unique)
- ❌ You deleted it recently (30-day hold)

**Solutions:**

1. **Use unique name:**
   ```
   Good names:
   - video-platform-john-abc-2024-03-15
   - video-app-company-name-001
   - videos-prod-20240315-12345

   Bad names (too common):
   - video-bucket (probably taken)
   - my-videos (probably taken)
   - videos (definitely taken)
   ```

2. **Add randomness:**
   ```
   video-platform-[your-name]-[date]-[random-chars]
   video-platform-john-2024-03-15-a7k3x
   ```

3. **Wait 24 hours if recently deleted:**
   - AWS holds bucket names for 24 hours after deletion
   - If bucket was deleted, wait and try again

---

## Backend Issues

### Issue: Backend won't start

**Error Message:**
```
Cannot find module 'express'
```

**Causes:**
- ❌ Dependencies not installed
- ❌ npm install failed

**Solutions:**

```bash
cd backend

# Install dependencies
npm install

# If that doesn't work, clean and reinstall
rm -rf node_modules package-lock.json
npm install

# Start backend
npm start
```

---

### Issue: "EADDRINUSE: address already in use :::3001"

**Error Message:**
```
Error: listen EADDRINUSE: address already in use :::3001
```

**Causes:**
- ❌ Port 3001 is already in use
- ❌ Old backend process still running
- ❌ Another app using port 3001

**Solutions:**

**Option 1: Kill process using port 3001**

Windows (PowerShell):
```powershell
netstat -ano | findstr :3001
taskkill /PID [PID_NUMBER] /F
```

Mac/Linux:
```bash
lsof -i :3001
kill -9 [PID]
```

**Option 2: Use different port**

Change in `backend/.env`:
```env
PORT=3002
```

Or via command line:
```bash
PORT=3002 npm start
```

Then update frontend proxy in `frontend/vite.config.js`:
```js
proxy: {
  '/api': {
    target: 'http://localhost:3002',  // Changed from 3001
    changeOrigin: true,
  },
}
```

**Option 3: Restart computer**
- Sometimes cleanest solution
- Closes all processes using ports

---

### Issue: Backend starts but gives errors immediately

**Error Message:**
```
Error: ENOENT: no such file or directory, open '/path/to/backend/.env'
```

**Causes:**
- ❌ `.env` file doesn't exist

**Solutions:**

```bash
cd backend

# Create .env from example
cp .env.example .env

# Edit .env with your AWS credentials
# (use text editor to fill in values)

npm start
```

---

## Frontend Issues

### Issue: Frontend won't install

**Error Message:**
```
npm ERR! code ERESOLVE
npm ERR! ERESOLVE could not resolve dependency peer
```

**Causes:**
- ❌ Node version too old
- ❌ Dependency conflict

**Solutions:**

1. **Check Node version:**
   ```bash
   node --version
   # Should be v16 or newer

   # If too old, update from https://nodejs.org/
   ```

2. **Force install:**
   ```bash
   cd frontend
   npm install --legacy-peer-deps
   ```

3. **Clean install:**
   ```bash
   cd frontend
   rm -rf node_modules package-lock.json
   npm install
   ```

---

### Issue: Frontend port already in use

**Error Message:**
```
Port 5173 is in use. Trying another one...
```

**Causes:**
- ❌ Old frontend process still running
- ❌ Another app using port

**Solutions:**

```bash
# Kill process on port 5173
# Windows (PowerShell):
netstat -ano | findstr :5173
taskkill /PID [PID_NUMBER] /F

# Mac/Linux:
lsof -i :5173
kill -9 [PID]

# Then restart frontend
npm run dev
```

---

## Upload Issues

### Issue: Upload fails with "CORS error"

**Error Message:**
```
Access to XMLHttpRequest at 'https://s3.amazonaws.com/...'
from origin 'http://localhost:5173' has been blocked by CORS policy
```

**Causes:**
- ❌ S3 bucket CORS not configured (for signed PUT requests)
- ❌ Bucket is in region with CORS issues
- ❌ Backend not using correct policy

**Solutions:**

1. **Verify S3 CORS configuration:**
   - S3 → Bucket → Permissions → CORS
   - Should have configuration allowing PUT
   - If blank, add:
     ```json
     [
       {
         "AllowedHeaders": ["*"],
         "AllowedMethods": ["PUT", "POST", "DELETE"],
         "AllowedOrigins": ["http://localhost:*", "https://*"],
         "ExposeHeaders": ["ETag"],
         "MaxAgeSeconds": 3000
       }
     ]
     ```

2. **Check backend is generating correct pre-signed URLs:**
   - Backend should use AWS SDK v3
   - Should include ContentType in header

3. **Verify bucket name matches:**
   - In .env
   - In S3 console
   - No typos

---

### Issue: "Upload fails - file too large"

**Error Message:**
```
File size must be less than 500MB
```

**Causes:**
- ❌ You're uploading a file larger than 500 MB
- ❌ Browser restrictions

**Solutions:**

1. **Use smaller video file:**
   - Compress video
   - Trim unnecessary parts
   - Use lower resolution

2. **Increase file size limit:**
   - Edit `frontend/src/components/Uploader.jsx`
   - Find: `const maxSize = 500 * 1024 * 1024;`
   - Change to: `const maxSize = 1024 * 1024 * 1024;` (1 GB)
   - ⚠️ Check free tier limits!

3. **Check AWS free tier limits:**
   - Max object size: 5 TB (unlimited for free tier)
   - Storage limit: 5 GB
   - If uploading 1 GB file and already have 4.5 GB, you'll hit limit

---

### Issue: "Upload progress bar stuck at 0%"

**Causes:**
- ❌ File is very large (slow network)
- ❌ Pre-signed URL expired (took too long)
- ❌ Network issue

**Solutions:**

1. **Wait longer:**
   - Large files take time
   - Monitor network tab in DevTools
   - (Right-click → Inspect → Network tab)

2. **Try smaller file:**
   - Test with 10 MB video first
   - Then try larger files

3. **Check network:**
   - Test internet speed: https://speedtest.net/
   - Upload on faster network if possible

4. **Increase pre-signed URL expiration:**
   - Edit `backend/server.js`
   - Change: `const UPLOAD_EXPIRATION = 15 * 60;` (15 min)
   - To: `const UPLOAD_EXPIRATION = 60 * 60;` (1 hour)

---

## Playback Issues

### Issue: "No videos showing in gallery"

**Causes:**
- ❌ Videos haven't been uploaded yet
- ❌ API failing to list videos
- ❌ Bucket name wrong

**Solutions:**

1. **Check if videos exist:**
   - Go to AWS S3 console
   - Open your bucket
   - Open `videos/` folder
   - Are any files there?
   - If not, upload a video first

2. **Check backend is running:**
   - Terminal should show: "Server running on http://localhost:3001"
   - If not, start it: `npm start`

3. **Check browser console for errors:**
   - Right-click → Inspect → Console tab
   - Look for error messages
   - Take note of exact error

4. **Test API directly:**
   ```bash
   curl http://localhost:3001/api/videos
   ```
   Should return JSON array of videos

---

### Issue: "Video won't play - 403 Forbidden"

**Error Message:**
```
Failed to load resource: the server responded with a status of 403 (Forbidden)
```

**Causes:**
- ❌ Pre-signed URL expired
- ❌ URL signature is invalid
- ❌ Backend not generating correct URL

**Solutions:**

1. **Refresh page:**
   - Click "Video Gallery"
   - Click video again
   - Gets fresh pre-signed URL

2. **Check backend generating URLs:**
   - Test API: `curl http://localhost:3001/api/play-url/videos/1234567890-test.mp4`
   - Should return playUrl with signature
   - If error, check backend logs

3. **Verify video exists in bucket:**
   - S3 console → bucket → videos/
   - Is the video listed?

4. **Increase playback URL expiration:**
   - Edit `backend/server.js`
   - Change: `const PLAYBACK_EXPIRATION = 60 * 60;`
   - To: `const PLAYBACK_EXPIRATION = 24 * 60 * 60;` (24 hours)

---

### Issue: "Video plays but no sound"

**Causes:**
- ❌ Video file has no audio track
- ❌ Browser muted
- ❌ Audio format not supported

**Solutions:**

1. **Check browser volume:**
   - Look at video player volume slider
   - Check computer volume

2. **Check video file:**
   - Open in local video player
   - Does it have audio?

3. **Try different video:**
   - Upload a different video that you know has audio
   - Test if that plays with sound

4. **Browser audio codec:**
   - Some browsers don't support all codecs
   - Try in different browser (Chrome, Firefox, Safari)

---

### Issue: "Video loads slowly or keeps buffering"

**Causes:**
- ❌ Slow internet connection
- ❌ Large video file
- ❌ S3 in distant region

**Solutions:**

1. **Check internet speed:**
   - https://speedtest.net/
   - Should be at least 2-5 Mbps for video

2. **Check video file size:**
   - S3 console → bucket → click video
   - Check file size
   - Larger files take longer to load

3. **Use closer AWS region:**
   - Create new bucket in region closer to you
   - Update AWS_REGION in .env
   - Copy videos to new bucket

4. **Optimize video:**
   - Use video compression tools
   - Reduce resolution
   - Reduce bitrate

---

## Network & CORS Issues

### Issue: "Cannot GET /api/videos"

**Error Message:**
```
Cannot GET /api/videos
```

**Causes:**
- ❌ Backend not running
- ❌ API proxy not configured
- ❌ Wrong port

**Solutions:**

1. **Start backend:**
   ```bash
   cd backend
   npm start
   # Should say: Server running on http://localhost:3001
   ```

2. **Check proxy configuration:**
   - Edit `frontend/vite.config.js`
   - Should have:
     ```js
     server: {
       proxy: {
         '/api': {
           target: 'http://localhost:3001',
           changeOrigin: true,
         },
       },
     }
     ```

3. **Check frontend is using right port:**
   - Should show: "Local: http://localhost:5173"
   - If different port, update proxy target

4. **Restart frontend:**
   - Stop Vite (Ctrl+C)
   - Start again: `npm run dev`

---

### Issue: "Mixed Content" error

**Error Message:**
```
Mixed Content: The page at 'https://...' was loaded over HTTPS,
but requested an insecure resource 'http://...'.
```

**Causes:**
- ❌ Frontend is HTTPS, backend is HTTP
- ❌ Mixed protocols

**Solutions:**

**For local development:**
- Keep both HTTP (localhost:5173 and :3001)
- This is fine for dev

**For production:**
- Make both HTTPS
- Use SSL certificates
- Update proxy to use HTTPS target

---

### Issue: "Fetch fails on deployed app"

**Error Message:**
```
Failed to fetch http://localhost:3001/api/videos
```

**Causes:**
- ❌ Frontend deployed to server, backend on localhost
- ❌ Backend not deployed
- ❌ Wrong API URL in frontend

**Solutions:**

1. **Deploy backend:**
   - Can't use localhost from internet
   - Deploy backend to AWS, Heroku, Vercel, etc.

2. **Update frontend API URL:**
   - In production, update proxy target to deployed backend
   - Use environment variables for different envs

3. **Check CORS headers:**
   - Make sure backend allows your frontend domain

---

## Debug Checklist

When something doesn't work:

- [ ] Backend running? (http://localhost:3001/health should return 200)
- [ ] Frontend running? (http://localhost:5173 should load)
- [ ] .env file has correct values? (no spaces, correct bucket name)
- [ ] Browser console shows errors? (Inspect → Console)
- [ ] Network tab shows requests? (Inspect → Network)
- [ ] AWS credentials valid? (check IAM console)
- [ ] S3 bucket exists? (check S3 console)
- [ ] Videos uploaded? (check bucket contents)
- [ ] Restarted backend after changing .env? (changes don't apply without restart)
- [ ] Cleared browser cache? (Ctrl+Shift+Delete)

---

## Still Stuck?

1. **Check logs:**
   - Backend console output
   - Browser console (Inspect)
   - Browser Network tab

2. **Common mistakes:**
   - Extra spaces in .env
   - Wrong bucket name (typo)
   - Policy not attached to user
   - Old backend process still running
   - .env file doesn't exist

3. **Ask for help:**
   - Include error message
   - Include console logs (copy-paste)
   - Include .env values (without actual credentials)
   - Include steps to reproduce

