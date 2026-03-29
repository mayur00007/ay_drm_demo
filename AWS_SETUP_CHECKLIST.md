# AWS Setup Checklist

Use this checklist while following the AWS_SETUP_GUIDE.md

---

## Phase 1: Create S3 Bucket

- [ ] Log in to [AWS Management Console](https://console.aws.amazon.com/)
- [ ] Search for "S3" and click S3 service
- [ ] Click "Create bucket"
- [ ] Enter unique bucket name: `___________________________`
  - Example: `video-platform-john-2024-03-15`
- [ ] Select AWS Region: `___________________________`
  - Must be free tier eligible (us-east-1, us-west-2, eu-west-1, etc.)
- [ ] Verify "Block all public access" is ON
- [ ] Click "Create bucket"
- [ ] ✅ Bucket created successfully!

---

## Phase 2: Configure Bucket Security

- [ ] Click on your bucket name from the list
- [ ] Go to "Permissions" tab
- [ ] Click "Edit" on "Block public access (bucket settings)"
- [ ] Verify ALL 4 options are ENABLED ✅
- [ ] Click "Save changes"
- [ ] (Optional) Go to "Objects" tab
- [ ] (Optional) Click "Create folder" and name it `videos`
- [ ] ✅ Bucket security configured!

---

## Phase 3: Create IAM User

- [ ] Search for "IAM" service and click
- [ ] Click "Users" on left sidebar
- [ ] Click "Create user"
- [ ] Enter user name: `video-platform-app-user`
- [ ] Click "Next"
- [ ] Click "Next" again (skip permissions for now)
- [ ] Click "Create user"
- [ ] ✅ IAM user created!

---

## Phase 4: Create Custom Policy

- [ ] In IAM dashboard, click "Policies" on left sidebar
- [ ] Click "Create policy"
- [ ] Select "JSON" tab
- [ ] Delete placeholder text
- [ ] Copy policy from AWS_SETUP_GUIDE.md (Section 4.3)
- [ ] **IMPORTANT:** Replace `BUCKET-NAME` with your actual bucket name
  - Your bucket name: `___________________________`
  - Paste corrected policy
- [ ] Click "Next"
- [ ] Policy name: `video-platform-least-privilege`
- [ ] Description: `Allows upload and stream of videos from videos/ folder only`
- [ ] Click "Create policy"
- [ ] ✅ Custom policy created!

---

## Phase 5: Attach Policy to User

- [ ] Click "Users" on left sidebar
- [ ] Click on `video-platform-app-user`
- [ ] Click "Add permissions" button
- [ ] Select "Attach policies directly"
- [ ] Search for `video-platform-least-privilege`
- [ ] ✅ Check the box next to policy
- [ ] Click "Next"
- [ ] Click "Add permissions"
- [ ] ✅ Policy attached to user!

---

## Phase 6: Generate Access Keys

- [ ] In user details page, go to "Security credentials" tab
- [ ] Scroll to "Access keys" section
- [ ] Click "Create access key"
- [ ] Select "Local code" or "Other"
- [ ] Click "Next"
- [ ] Click "Create access key"
- [ ] **CRITICAL:** Copy and save both values:
  - [ ] Access Key ID: `___________________________`
  - [ ] Secret Access Key: `___________________________`
    - Store in secure location (password manager, secure note)
    - **This is the only time you'll see the secret key!**
- [ ] Click "Done"
- [ ] ✅ Access keys created and saved!

---

## Phase 7: Configure .env File

- [ ] Open file: `web-video-platform/backend/.env`
- [ ] Fill in the following values:

```env
AWS_ACCESS_KEY_ID=_______________________________
AWS_SECRET_ACCESS_KEY=_______________________________
AWS_REGION=_______________________________
S3_BUCKET_NAME=_______________________________
PORT=3001
```

**Values to enter:**
- `AWS_ACCESS_KEY_ID` = From Phase 6 (Access Key ID)
- `AWS_SECRET_ACCESS_KEY` = From Phase 6 (Secret Access Key)
- `AWS_REGION` = Region selected in Phase 1 (e.g., `us-east-1`)
- `S3_BUCKET_NAME` = Bucket name from Phase 1
- `PORT` = Keep as `3001`

- [ ] Save the file
- [ ] Verify `.gitignore` includes `.env` (don't commit secrets!)
- [ ] ✅ .env file configured!

---

## Phase 8: Verify Setup

### Test Backend

- [ ] Open terminal in `web-video-platform/backend`
- [ ] Run: `npm install`
- [ ] Run: `node server.js`
- [ ] Verify output shows:
  ```
  Server running on http://localhost:3001
  S3 Bucket: [your-bucket-name]
  Region: [your-region]
  ```
- [ ] ✅ Backend running!

### Test API Connection

- [ ] Open new terminal
- [ ] Run this command:
  ```bash
  curl -X POST http://localhost:3001/api/upload-url \
    -H "Content-Type: application/json" \
    -d '{"filename":"test.mp4","contentType":"video/mp4"}'
  ```
- [ ] Expected response includes:
  ```json
  {
    "uploadUrl": "https://...",
    "key": "videos/...",
    "expiresIn": 900
  }
  ```
- [ ] ✅ API working correctly!

---

## Phase 9: Test Full Application (Optional)

- [ ] Terminal 1: Keep backend running (`npm start`)
- [ ] Terminal 2: Go to `web-video-platform/frontend`
- [ ] Terminal 2: Run `npm install`
- [ ] Terminal 2: Run `npm run dev`
- [ ] Open browser: `http://localhost:5173`
- [ ] Go to "Admin Upload" tab
- [ ] Drag and drop a test video
- [ ] Verify upload progress bar appears
- [ ] Check "Video Gallery" tab shows the uploaded video
- [ ] Click video to play
- [ ] ✅ Full application working!

---

## Final Checklist

Security & Best Practices:
- [ ] `.env` file is in `.gitignore`
- [ ] Never commit `.env` to Git
- [ ] Access keys are stored securely (password manager)
- [ ] S3 bucket is private (not public)
- [ ] IAM policy is least privilege (videos/ folder only)
- [ ] Using specific region (not all regions)

Completion:
- [ ] All 8 phases complete
- [ ] Backend running on port 3001
- [ ] Frontend running on port 5173
- [ ] API test passed (upload URL generated)
- [ ] Application tested (upload and play video)

---

## Troubleshooting Quick Links

| Issue | Solution |
|-------|----------|
| "No access key shows up" | IAM → Users → User → Delete old, create new |
| "Bucket name not available" | Add more characters to bucket name |
| "Access Denied when uploading" | Check policy attached, verify bucket name in policy |
| "Can't see bucket in console" | Check AWS region selector (top right) |
| "Backend won't connect to S3" | Check .env values match exactly (no spaces) |

---

## Important Notes

⚠️ **Credentials Security:**
- `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` are sensitive
- Never share these values
- Never commit `.env` to Git
- Rotate keys every 6 months
- Use AWS IAM best practices

💰 **Free Tier Limits:**
- 5 GB storage
- 20,000 GET requests/month
- 2,000 PUT requests/month
- Should be plenty for testing

✅ **You're All Set!** When all checkboxes are complete, your application is ready to use.

---

## Need Help?

Refer to:
1. **Detailed Steps:** AWS_SETUP_GUIDE.md
2. **Troubleshooting:** Section in AWS_SETUP_GUIDE.md
3. **AWS Docs:** https://docs.aws.amazon.com/s3/
