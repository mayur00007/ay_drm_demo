# AWS S3 Setup Guide - Step by Step

This guide walks you through creating an S3 bucket, IAM user, and MediaConvert setup with **least privilege access** for the Video Platform application on the AWS Free Tier. It includes HLS streaming with 4-bitrate quality levels.

**Estimated time:** 30-40 minutes total (S3+MediaConvert setup)

---

## Table of Contents

### Part 1: S3 & IAM User (15-20 min)
1. [Prerequisites](#prerequisites)
2. [Step 1: Create S3 Bucket](#step-1-create-s3-bucket)
3. [Step 2: Configure Bucket Security](#step-2-configure-bucket-security)
4. [Step 3: Create IAM User](#step-3-create-iam-user)
5. [Step 4: Create Least-Privilege Policy](#step-4-create-least-privilege-policy)
6. [Step 5: Attach Policy to User](#step-5-attach-policy-to-user)
7. [Step 6: Generate Access Keys](#step-6-generate-access-keys)
8. [Step 7: Configure .env File](#step-7-configure-env-file)
9. [Step 8: Verify Setup](#step-8-verify-setup)

### Part 2: MediaConvert Setup for HLS Streaming (15-20 min)
10. [Step 9: Create MediaConvert IAM Role](#step-9-create-mediaconvert-iam-role)
11. [Step 10: Update App User Policy for MediaConvert](#step-10-update-app-user-policy-for-mediaconvert)
12. [Step 11: Configure S3 Bucket Policy for HLS](#step-11-configure-s3-bucket-policy-for-hls)
13. [Step 12: Get MediaConvert Endpoint](#step-12-get-mediaconvert-endpoint)
14. [Step 13: Update .env with MediaConvert Values](#step-13-update-env-with-mediaconvert-values)
15. [Step 14: Verify MediaConvert Setup](#step-14-verify-mediaconvert-setup)

### Additional
16. [Troubleshooting](#troubleshooting)

---

## Prerequisites

- AWS Account (free tier is fine)
- Web browser
- Text editor for `.env` file

**Free Tier Includes:**
- 5 GB of S3 storage
- 20,000 GET requests
- 2,000 PUT requests
- Plenty for testing!

---

## Step 1: Create S3 Bucket

### 1.1 Navigate to S3 Service

1. Log in to [AWS Management Console](https://console.aws.amazon.com/)
2. Search for **"S3"** in the search bar at the top
3. Click **S3** from the dropdown results
4. You'll see the S3 dashboard with "Buckets" listed

### 1.2 Create New Bucket

1. Click the **"Create bucket"** button (orange button at top right)
2. You'll see the "Create bucket" form

### 1.3 Fill in Bucket Details

**Bucket name:**
- Enter a unique name like: `video-platform-[your-name]-[date]`
- Example: `video-platform-john-2024-03-15`
- **Rules:**
  - Must be globally unique (across all AWS accounts)
  - Lowercase letters, numbers, hyphens only
  - 3-63 characters long
  - If it says "not available", try adding more characters

**AWS Region:**
- Select closest region to your location (reduces latency)
- Examples:
  - **us-east-1** (N. Virginia) - Free tier eligible ✓
  - **us-west-2** (Oregon) - Free tier eligible ✓
  - **eu-west-1** (Ireland) - Free tier eligible ✓
- ⚠️ Free tier only covers certain regions; select one from the [free tier regions list](https://aws.amazon.com/free)

### 1.4 Bucket Settings

Leave defaults for now:
- ✅ "Block all public access" should be **ON** (we'll verify this)
- ✅ "Enable versioning" - optional (OFF is fine)
- ✅ "Encryption" - Use defaults (SSE-S3 is free)

### 1.5 Create Bucket

Click **"Create bucket"** at the bottom. You'll see success message.

**Result:** Your bucket is now created! ✅

---

## Step 2: Configure Bucket Security

### 2.1 Verify Block Public Access

1. Click on your bucket name from the list
2. Go to **"Permissions"** tab
3. Scroll down to **"Block public access (bucket settings)"**
4. Click **"Edit"** button

**Verify all 4 options are ENABLED:**
- ✅ Block public access to buckets and objects granted through new public bucket or access point policies
- ✅ Ignore all public ACLs
- ✅ Block public access to buckets and objects granted through any public bucket or access point policies
- ✅ Block access to buckets and objects given through any block public access settings

5. Click **"Save changes"**

**Result:** Bucket is now private - only accessible via IAM credentials or pre-signed URLs ✅

### 2.2 Create Videos Folder (Optional but Recommended)

1. Go to **"Objects"** tab
2. Click **"Create folder"**
3. Name it: `videos`
4. Click **"Create folder"**

This helps organize videos (S3 uses prefixes, not real folders, but it's helpful for organization).

**Result:** You now have a `videos/` prefix for organizing uploads ✅

---

## Step 3: Create IAM User

### 3.1 Navigate to IAM Service

1. Search for **"IAM"** in the AWS search bar
2. Click **IAM** from results
3. You'll see the IAM dashboard

### 3.2 Create User

1. On the left sidebar, click **"Users"** (under "Access management")
2. Click **"Create user"** button (orange button)
3. On "Specify user details" page:
   - **User name:** Enter `video-platform-app-user`
   - Leave other options as default
4. Click **"Next"**

### 3.3 Set Permissions (We'll do this after creating the policy)

- You'll see "Set permissions" page
- Click **"Next"** for now - we'll add a custom policy

### 3.4 Review and Create

- Review details
- Click **"Create user"**

**Result:** IAM user created! ✅

---

## Step 4: Create Least-Privilege Policy

### 4.1 Create Custom Policy

1. Go back to IAM dashboard
2. Click **"Policies"** on left sidebar (under "Access management")
3. Click **"Create policy"** button
4. You'll see policy editor

### 4.2 Choose Policy Editor

- Select **"JSON"** tab (right side)
- This will let us paste a custom policy

### 4.3 Paste Least-Privilege Policy

**Delete the existing placeholder text and paste this policy:**

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListBucketContents",
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket",
        "s3:GetBucketLocation"
      ],
      "Resource": "arn:aws:s3:::BUCKET-NAME"
    },
    {
      "Sid": "UploadVideos",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:PutObjectAcl"
      ],
      "Resource": "arn:aws:s3:::BUCKET-NAME/videos/*"
    },
    {
      "Sid": "StreamVideos",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:GetObjectVersion"
      ],
      "Resource": "arn:aws:s3:::BUCKET-NAME/videos/*"
    }
  ]
}
```

### 4.4 Replace Bucket Name

**Important:** Find and replace `BUCKET-NAME` with your actual bucket name.

Example: If your bucket is `video-platform-john-2024-03-15`, replace all instances of `BUCKET-NAME` with `video-platform-john-2024-03-15`.

**After replacement, it should look like:**
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ListBucketContents",
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket",
        "s3:GetBucketLocation"
      ],
      "Resource": "arn:aws:s3:::video-platform-john-2024-03-15"
    },
    {
      "Sid": "UploadVideos",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:PutObjectAcl"
      ],
      "Resource": "arn:aws:s3:::video-platform-john-2024-03-15/videos/*"
    },
    {
      "Sid": "StreamVideos",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:GetObjectVersion"
      ],
      "Resource": "arn:aws:s3:::video-platform-john-2024-03-15/videos/*"
    }
  ]
}
```

### 4.5 Understand the Policy

This policy grants:

| Action | Purpose | Scope |
|--------|---------|-------|
| `ListBucket` | List videos in gallery | Bucket only |
| `GetBucketLocation` | Get bucket region info | Bucket only |
| `PutObject` | Upload videos | `videos/` folder only |
| `PutObjectAcl` | Set object permissions | `videos/` folder only |
| `GetObject` | Stream/download videos | `videos/` folder only |
| `GetObjectVersion` | Access older versions | `videos/` folder only |

**Least Privilege:** Can ONLY access the `videos/` folder, cannot:
- ❌ Delete videos
- ❌ Access other folders
- ❌ Modify bucket configuration
- ❌ Access other buckets

### 4.6 Review and Create Policy

1. Click **"Next"**
2. **Policy name:** Enter `video-platform-least-privilege`
3. **Description:** `Allows upload and stream of videos from videos/ folder only`
4. Click **"Create policy"**

**Result:** Custom policy created! ✅

---

## Step 5: Attach Policy to User

### 5.1 Navigate to User

1. Click **"Users"** on left sidebar
2. Click on **`video-platform-app-user`** user you created

### 5.2 Add Permissions

1. Click **"Add permissions"** button
2. Select **"Attach policies directly"** (should be pre-selected)
3. Search for **`video-platform-least-privilege`** in the search box
4. ✅ Check the box next to the policy name
5. Click **"Next"**
6. Click **"Add permissions"**

**Result:** Policy attached to user! ✅

---

## Step 6: Generate Access Keys

### 6.1 Create Access Keys

1. User details page should still be open
2. Go to **"Security credentials"** tab
3. Scroll down to **"Access keys"** section
4. Click **"Create access key"** button

### 6.2 Access Key Use Case

You'll see a dialog asking "What's your use case?"

- Select **"Local code"** or **"Other"** (for local development)
- Click **"Next"**

### 6.3 Generate Keys

- Click **"Create access key"** button
- ⚠️ **IMPORTANT:** You'll see a page with:
  - **Access Key ID**
  - **Secret Access Key**

### 6.4 Save Keys Securely

**⚠️ This is the ONLY time you'll see the Secret Access Key!**

**Copy both values:**
1. Click **"Show"** to reveal the Secret Access Key
2. Copy both keys to a **SECURE** location:
   - Notepad (temporary)
   - Password manager
   - Secure document
   - **NOT in version control!**

**You need:**
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`

Click **"Done"** once you've saved them.

**Result:** Access keys created and saved! ✅

---

## Step 7: Configure .env File

### 7.1 Locate Backend .env File

Navigate to your project:
```
web-video-platform/backend/.env
```

### 7.2 Edit .env File

Replace the placeholder values with your actual AWS details:

```env
AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE
AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY
AWS_REGION=us-east-1
S3_BUCKET_NAME=video-platform-john-2024-03-15
PORT=3001
```

**Replace with:**
- `AWS_ACCESS_KEY_ID` - From Step 6.4
- `AWS_SECRET_ACCESS_KEY` - From Step 6.4
- `AWS_REGION` - Region you selected in Step 1.3 (e.g., `us-east-1`)
- `S3_BUCKET_NAME` - Bucket name from Step 1.2
- `PORT` - Keep as `3001` (or change if needed)

### 7.3 Save File

- Save the file
- **Make sure `.env` is in `.gitignore`** (never commit credentials!)

**Result:** Backend configured! ✅

---

## Step 8: Verify Setup

### 8.1 Test Backend Connection

```bash
cd backend
npm install
node server.js
```

You should see:
```
Server running on http://localhost:3001
S3 Bucket: video-platform-john-2024-03-15
Region: us-east-1
```

### 8.2 Test API Endpoint

Open a new terminal and test:

```bash
curl -X POST http://localhost:3001/api/upload-url \
  -H "Content-Type: application/json" \
  -d '{"filename":"test.mp4","contentType":"video/mp4"}'
```

**Expected response:**
```json
{
  "uploadUrl": "https://video-platform-john-2024-03-15.s3.amazonaws.com/videos/...",
  "key": "videos/1710520000000-test.mp4",
  "expiresIn": 900
}
```

If you see this, your AWS setup is working! ✅

### 8.3 Troubleshoot If It Fails

**Error: "InvalidAccessKeyId"**
- Check AWS_ACCESS_KEY_ID is correct
- Verify key hasn't been deleted

**Error: "AccessDenied"**
- Verify policy is attached to user
- Check S3_BUCKET_NAME matches exactly

**Error: "NoSuchBucket"**
- Verify bucket name in .env
- Check bucket exists in AWS console

---

# PART 2: MediaConvert Setup for HLS Streaming

This part adds AWS MediaConvert for transcoding videos into HLS format with 4 quality levels (360p, 480p, 720p, 1080p). **Complete Part 1 first before starting Part 2.**

---

## Step 9: Create MediaConvert IAM Role

MediaConvert needs its own IAM role to read videos from S3 and write HLS outputs. This is separate from your app user.

### 9.1 Navigate to IAM Service

1. Search for **"IAM"** in AWS search bar
2. Click **IAM** from results
3. Go to **"Roles"** on left sidebar (under "Access management")

### 9.2 Create New Role

1. Click **"Create role"** button (orange button)
2. You'll see "Select trusted entity" page

### 9.3 Select Trusted Entity

**Important:** This is where you set up the trust relationship (what AWS mentioned earlier)

1. Under "Trusted entity type", select **"AWS service"**
2. Under "Service or use case", search for **"mediaconvert"**
3. Click on **"mediaconvert"** from the dropdown
4. Click **"Next"**

**Result:** MediaConvert service is now trusted to use this role ✅

### 9.4 Add Permissions

1. You'll see "Add permissions" page
2. Search for permissions in the search box... **Don't select any managed policies**
3. Instead, click **"Next"** - we'll create a custom inline policy

### 9.5 Create Custom Inline Policy

1. You'll see "Name, review, and create" page
2. Scroll down to **"Permissions policy"** section
3. Click **"Create policy"** link (opens in new tab)

**In the new tab:**

1. Click **"JSON"** tab
2. Delete placeholder text
3. Paste this policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "S3ReadInputVideos",
      "Effect": "Allow",
      "Action": [
        "s3:GetObject"
      ],
      "Resource": "arn:aws:s3:::BUCKET-NAME/videos/*"
    },
    {
      "Sid": "S3WriteHLS",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject"
      ],
      "Resource": "arn:aws:s3:::BUCKET-NAME/hls/*"
    }
  ]
}
```

**Replace `BUCKET-NAME`** with your actual bucket name (same bucket from Part 1).

Example: If bucket is `video-platform-john-2024-03-15`:
```json
"Resource": "arn:aws:s3:::video-platform-john-2024-03-15/videos/*"
"Resource": "arn:aws:s3:::video-platform-john-2024-03-15/hls/*"
```

4. Click **"Next"**
5. **Policy name:** Enter `MediaConvertS3Access`
6. **Description:** `Allows MediaConvert to read input videos and write HLS outputs`
7. Click **"Create policy"**

### 9.6 Attach Policy to Role

**Back in the original tab** (Step 9.5 create role page):

1. Refresh the page (CTRL+R or CMD+R)
2. Search for **`MediaConvertS3Access`** in the search box
3. ✅ Check the box next to it
4. Click **"Next"**

### 9.7 Name the Role

1. **Role name:** Enter `MediaConvertS3Role`
2. **Description:** `Role for MediaConvert to access S3 for video transcoding`
3. Review the policy summary - it should show your S3 permissions
4. Click **"Create role"**

**Result:** MediaConvert role created! ✅

### 9.8 Copy Role ARN (Save This!)

1. In the confirmation, click on the role name `MediaConvertS3Role`
2. You'll see role details page
3. At the top, copy the **ARN** value
4. Save it somewhere safe - you'll need it in Step 13
5. Format: `arn:aws:iam::123456789012:role/MediaConvertS3Role`

**Result:** Role ARN copied! ✅

---

## Step 10: Update App User Policy for MediaConvert

Now add MediaConvert permissions to your app user (`video-platform-app-user`) so it can submit transcoding jobs.

### 10.1 Navigate to User Policy

1. Go to IAM → **Users**
2. Click on **`video-platform-app-user`**
3. Go to **"Permissions"** tab
4. Find policy **`video-platform-least-privilege`**
5. Click on the policy name (or expand it)

### 10.2 Edit the Policy

1. Click **"Edit policy"** button
2. Click **"JSON"** tab
3. You'll see your existing S3 policy with 3 statements

### 10.3 Add MediaConvert Statements

**Find the closing of the last statement (around the last `}`).** Add these 2 new statements BEFORE the final closing `]`:

```json
    {
      "Sid": "MediaConvertSubmitJobs",
      "Effect": "Allow",
      "Action": [
        "mediaconvert:CreateJob",
        "mediaconvert:GetJob",
        "mediaconvert:DescribeEndpoints"
      ],
      "Resource": "*"
    },
    {
      "Sid": "MediaConvertPassRole",
      "Effect": "Allow",
      "Action": [
        "iam:PassRole"
      ],
      "Resource": "arn:aws:iam::ACCOUNT-ID:role/MediaConvertS3Role"
    }
```

**Replace `ACCOUNT-ID`** with your AWS account ID (12-digit number visible in top-right of AWS console)

Example: `arn:aws:iam::958202485099:role/MediaConvertS3Role`

### 10.4 Final Policy Should Look Like

Your complete policy should now have **5 statements**:
1. ListBucketContents (existing S3)
2. UploadVideos (existing S3)
3. StreamVideos (existing S3)
4. MediaConvertSubmitJobs (new)
5. MediaConvertPassRole (new)

### 10.5 Save Changes

1. Click **"Review policy"**
2. Click **"Save changes"**

**Result:** App user can now submit MediaConvert jobs! ✅

---

## Step 11: Configure S3 Bucket Policy for HLS

The HLS files need to be publicly readable (but only the `hls/` prefix). This allows browsers to fetch the `.m3u8` manifests without pre-signed URLs.

### 11.1 Navigate to Bucket Policy

1. Go to **S3 Dashboard**
2. Click on your bucket name
3. Go to **"Permissions"** tab
4. Scroll down to **"Bucket policy"** section
5. Click **"Edit"** button

### 11.2 Add Public Read Policy

**Paste this policy:**

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadHLS",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::BUCKET-NAME/hls/*"
    }
  ]
}
```

**Replace `BUCKET-NAME`** with your bucket name.

**Important:** This policy:
- ✅ Allows ANYONE to **read** HLS files (`hls/*`)
- ❌ Does NOT allow uploads, deletes, or modifications
- ❌ Does NOT affect `videos/` folder (still private)

### 11.3 Save Policy

1. Click **"Save changes"**
2. You may see a warning - that's fine (we're intentionally making HLS public)

**Result:** HLS files are now publicly readable! ✅

---

## Step 12: Get MediaConvert Endpoint

MediaConvert requires a regional endpoint URL to submit transcoding jobs.

### 12.1 Open Terminal

Open a terminal/command prompt and run:

```bash
aws mediaconvert describe-endpoints --region eu-north-1
```

**Replace `eu-north-1`** with your region (should match what you selected in Part 1, Step 1.3)

### 12.2 Copy Endpoint URL

You should see output like:

```json
{
    "Endpoints": [
        {
            "Url": "https://XXXXXXXX.mediaconvert.eu-north-1.amazonaws.com"
        }
    ]
}
```

**Copy the URL value** (the `https://...` part). It will look like:
```
https://abcd1234.mediaconvert.eu-north-1.amazonaws.com
```

**⚠️ If you get an error**, see [Troubleshooting](#step-12-troubleshooting)

**Result:** Endpoint URL copied! ✅

---

## Step 13: Update .env with MediaConvert Values

Add the MediaConvert configuration to your backend `.env` file.

### 13.1 Open .env File

Navigate to:
```
web-video-platform/backend/.env
```

### 13.2 Add MediaConvert Variables

Add these two lines at the end:

```env
MEDIACONVERT_ENDPOINT=https://XXXXXXXX.mediaconvert.eu-north-1.amazonaws.com
MEDIACONVERT_ROLE_ARN=arn:aws:iam::958202485099:role/MediaConvertS3Role
```

**Replace:**
- `https://XXXXXXXX.mediaconvert.eu-north-1.amazonaws.com` - Endpoint URL from Step 12.2
- `arn:aws:iam::958202485099:role/MediaConvertS3Role` - Role ARN from Step 9.8

### 13.3 Save File

- Save the file
- Verify `.env` is in `.gitignore` (never commit!)

**Your complete backend .env should now have:**
```env
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=eu-north-1
S3_BUCKET_NAME=video-platform-john-2024-03-15
PORT=3001
MEDIACONVERT_ENDPOINT=https://abcd1234.mediaconvert.eu-north-1.amazonaws.com
MEDIACONVERT_ROLE_ARN=arn:aws:iam::958202485099:role/MediaConvertS3Role
```

**Result:** Backend configured for MediaConvert! ✅

---

## Step 14: Verify MediaConvert Setup

### 14.1 Restart Backend

```bash
cd backend
npm install  # Install @aws-sdk/client-mediaconvert if not already installed
npm start
```

**Expected output:**
```
Server running on http://localhost:3001
S3 Bucket: video-platform-john-2024-03-15
Region: eu-north-1
MediaConvert Endpoint: https://abcd1234.mediaconvert.eu-north-1.amazonaws.com
```

If you see errors about missing env vars, check Step 13.

### 14.2 Install Frontend Dependencies

```bash
cd frontend
npm install  # Installs hls.js
npm run dev
```

### 14.3 Test Upload → Transcode → Playback

1. Open http://localhost:5173 in browser
2. **Upload a test video** (MP4, under 500MB)
3. You should see message: **"✓ Video uploaded successfully! HLS quality versions are being prepared (360p–1080p will be ready in 2–5 minutes)."**
4. Wait 2-5 minutes (depending on video size)
5. Go to **AWS Console** → **MediaConvert** → **Jobs**
6. You should see a job with status **COMPLETE** or **IN_PROGRESS**
7. **Refresh the gallery** and click the video
8. You should see a **"Quality"** dropdown with options: Auto, 360p, 480p, 720p, 1080p
9. Try changing qualities - the stream should adapt!

### 14.4 Verify HLS Files in S3

1. Go to **S3 Dashboard** → Your bucket
2. Go to **"Objects"** tab
3. You should see an **`hls/`** folder with files like:
   - `master.m3u8` (the main manifest)
   - `playlist_360p.m3u8`, `playlist_480p.m3u8`, etc.
   - `.ts` segment files (video chunks)

**Result:** Full HLS streaming is working! ✅

---

## Security Best Practices

### ✅ Do's

- ✅ Store `.env` in `.gitignore` (never commit credentials)
- ✅ Keep access keys secure (use password manager)
- ✅ Rotate access keys periodically (every 6 months)
- ✅ Use least privilege policies (what we did)
- ✅ Monitor bucket in AWS CloudWatch
- ✅ Enable MFA on main AWS account

### ❌ Don'ts

- ❌ Don't share `.env` file
- ❌ Don't put credentials in code
- ❌ Don't commit credentials to Git
- ❌ Don't use root AWS account for applications
- ❌ Don't grant wildcard (`*`) permissions
- ❌ Don't make S3 bucket public

---

## Monitoring and Cost

### Free Tier Limits (What You Get)

- ✅ 5 GB of S3 storage
- ✅ 20,000 GET requests/month
- ✅ 2,000 PUT requests/month
- ✅ 100 GB data transfer out (to internet)

### Estimated Usage

For testing with ~10 videos (100 MB each):
- **Storage:** ~1 GB (plenty of room)
- **Requests:** ~100 GETs, ~10 PUTs (very low)
- **Cost:** $0 (within free tier)

### Monitor Usage

1. Go to **S3 Dashboard**
2. Click your bucket
3. Go to **"Metrics"** tab
4. View requests and storage

---

## Troubleshooting

### Part 1: S3 & IAM Issues

### Issue: "No access key shows up"

**Solution:**
1. Go to IAM → Users
2. Click on your user
3. Click "Security credentials" tab
4. Delete old keys if needed
5. Create new access key

### Issue: "Bucket name is not available"

**Solution:**
- S3 bucket names are globally unique
- Add more characters: `video-platform-john-abc-2024`
- Use numbers/dates: `video-platform-2024-03-15-001`

### Issue: "Access Denied when uploading"

**Solution:**
1. Verify policy is attached:
   - IAM → Users → Your user
   - Check Permissions tab shows policy
2. Verify policy has your bucket name (not placeholder)
3. Wait a few seconds (IAM caches permissions)

### Issue: "Can't see bucket in console"

**Solution:**
1. Check you're in the correct AWS region
2. Look at top-right corner of AWS console
3. Should match region you selected for bucket

---

### Part 2: MediaConvert Issues

### Issue: "SubscriptionRequiredException" when running `describe-endpoints`

**Error message:**
```
An error occurred (SubscriptionRequiredException) when calling the DescribeEndpoints
operation: The AWS Access Key Id needs a subscription for the service
```

**Solution:**
This means the IAM user doesn't have MediaConvert permissions. Do this:

1. Go to **IAM** → **Users** → **`video-platform-app-user`**
2. Click on **`video-platform-least-privilege`** policy
3. Click **"Edit policy"** → **"JSON"** tab
4. Find the statement with `"Sid": "MediaConvertSubmitJobs"`
5. Verify it has **all 3 actions**:
   ```json
   "Action": [
     "mediaconvert:CreateJob",
     "mediaconvert:GetJob",
     "mediaconvert:DescribeEndpoints"
   ]
   ```
6. If `DescribeEndpoints` is missing, add it
7. Click **"Review policy"** → **"Save changes"**
8. **Wait 1-2 minutes** (IAM caches permissions)
9. Try the command again

### Issue: "NoSuchEndpoint" when trying to use MediaConvert endpoint

**Error:**
```
An error occurred (BadRequestException) when calling the CreateJob operation:
Supplied endpoint XXXXXXX is not a valid mediaconvert endpoint
```

**Solution:**
1. Verify the endpoint URL is correct from Step 12
2. Make sure the region in the endpoint matches your region:
   - Should be: `mediaconvert.eu-north-1.amazonaws.com` (if EU region)
   - Or: `mediaconvert.us-east-1.amazonaws.com` (if US region)
3. Copy the ENTIRE URL including `https://`
4. Check your `.env` file has the correct value
5. Restart backend: `npm start`

### Issue: "InvalidRoleException" when uploading video

**Error:**
```
One or more of the following have failed validation:
mediaconvertRole: role could not be assumed
```

**Solution:**
1. Verify `MediaConvertS3Role` exists:
   - Go to **IAM** → **Roles**
   - Search for `MediaConvertS3Role`
2. Verify the role ARN is correct in `.env`:
   - Go to the role details
   - Copy the ARN (starts with `arn:aws:iam::`)
   - Paste it exactly in `.env` as `MEDIACONVERT_ROLE_ARN`
3. Verify **trust relationship** is set to MediaConvert:
   - Click role name
   - Go to **"Trust relationships"** tab
   - Should show `"Service": "mediaconvert.amazonaws.com"`
4. Verify role has `MediaConvertS3Access` policy attached:
   - Go to role → **"Permissions"** tab
   - Should see `MediaConvertS3Access` policy
5. Verify S3 bucket name in the policy matches exactly
6. Restart backend and retry

### Issue: "AccessDeniedException" when transcoding

**Error in AWS Console:**
```
One or more of the following have failed validation:
mediaconvertRole: User is not authorized to perform iam:PassRole
```

**Solution:**
This means the app user can't pass the MediaConvert role to the service.

1. Go to **IAM** → **Users** → **`video-platform-app-user`**
2. Edit **`video-platform-least-privilege`** policy
3. Add this statement:
   ```json
   {
     "Sid": "MediaConvertPassRole",
     "Effect": "Allow",
     "Action": "iam:PassRole",
     "Resource": "arn:aws:iam::ACCOUNT-ID:role/MediaConvertS3Role"
   }
   ```
4. Replace `ACCOUNT-ID` with your AWS account ID (from top-right corner)
5. Click **"Review policy"** → **"Save changes"**

### Issue: "User is not authorized to pass role" when uploading

**Solution:**
Same as above - add the `MediaConvertPassRole` statement to your app user policy.

### Issue: MediaConvert job shows "ERROR" status

**In AWS Console MediaConvert → Jobs:**

1. Click the failed job
2. Scroll down to see the error message
3. Common causes:
   - **Bucket doesn't exist**: Verify bucket name in backend code
   - **No permission to read input**: Check `MediaConvertS3Role` has `s3:GetObject` on `videos/*`
   - **No permission to write output**: Check `MediaConvertS3Role` has `s3:PutObject` on `hls/*`
   - **Invalid video format**: Try uploading an MP4 file (not MOV or other formats)

### Issue: HLS files don't appear in S3 after job completes

**Solution:**
1. Verify job status is **COMPLETE** in AWS Console
2. Check you're looking in the right folder:
   - Should be `hls/` folder (not `videos/`)
   - Should have subfolder matching video name (e.g., `hls/1234567890-myvideo/`)
3. Files might be in a subfolder - click around to find `master.m3u8`
4. If you don't see anything:
   - Check `MediaConvertS3Role` has correct bucket name in `s3:PutObject` permission
   - Re-upload and re-submit transcoding job

### Issue: Video player doesn't show quality selector

**Even after HLS job completes:**

1. **Refresh the browser** - it may be caching old data
2. **Check HLS file exists** in S3:
   - Go to bucket → `hls/` folder
   - Look for `master.m3u8`
3. **Check S3 bucket policy** allows public read:
   - Go to bucket → **Permissions** tab
   - Look at **"Bucket policy"**
   - Should have statement with `"Action": "s3:GetObject"` on `hls/*`
4. **Check browser console** for errors:
   - Open DevTools (F12)
   - Go to **Console** tab
   - Look for red error messages about loading HLS

### Issue: "CORS" error when loading HLS stream

**Error in browser console:**
```
Access to XMLHttpRequest blocked by CORS policy
```

**Solution:**
This usually means the S3 bucket CORS isn't configured for HLS. For this setup:

1. Go to S3 bucket → **Permissions** tab
2. Scroll to **"Cross-origin resource sharing (CORS)"**
3. If empty, click **"Edit"** and paste:
   ```json
   [
     {
       "AllowedHeaders": ["*"],
       "AllowedMethods": ["GET"],
       "AllowedOrigins": ["*"],
       "ExposeHeaders": []
     }
   ]
   ```
4. Click **"Save changes"**
5. Refresh browser and try again

---

## Cleanup (If You Want to Delete)

### Delete S3 Bucket

1. Go to S3 dashboard
2. Select bucket
3. Click **Delete**
4. Type bucket name to confirm
5. Click **Delete bucket**

### Delete IAM User

1. Go to IAM → Users
2. Click user
3. Click **Delete**
4. Confirm deletion

### Delete Access Keys

1. Go to IAM → Users → Your user
2. Click "Security credentials" tab
3. Find access key
4. Click **Delete**
5. Confirm deletion

---

## Next Steps

**After completing all 14 steps above:**

### Quick Start

1. **Install dependencies** (if not done in Step 14.1-14.2):
   ```bash
   cd backend
   npm install
   cd ../frontend
   npm install
   ```

2. **Start backend server**:
   ```bash
   cd backend
   npm start
   ```

   **Expected output:**
   ```
   Server running on http://localhost:3001
   S3 Bucket: video-platform-john-2024-03-15
   Region: eu-north-1
   MediaConvert Endpoint: https://abcd1234.mediaconvert.eu-north-1.amazonaws.com
   ```

3. **Start frontend** (open new terminal):
   ```bash
   cd frontend
   npm run dev
   ```

   **Should show:**
   ```
   VITE v... ready in ... ms
   Local: http://localhost:5173/
   ```

4. **Open browser** and go to: http://localhost:5173

### Test the Full Workflow

1. **Upload a video**:
   - Click "Upload Video" section
   - Drag and drop an MP4 file (or click "Select File")
   - You should see upload progress
   - Confirm message: "✓ Video ... uploaded successfully! HLS quality versions are being prepared"

2. **Wait for transcoding** (2-5 minutes):
   - Go to **AWS Console** → **MediaConvert** → **Jobs**
   - Find your job - it should move from **IN_PROGRESS** → **COMPLETE**
   - Don't proceed until job is complete

3. **Check HLS files were created**:
   - Go to **S3** → your bucket → **Objects**
   - Look for `hls/` folder
   - You should see a subfolder with `.m3u8` and `.ts` files

4. **Play the video**:
   - **Refresh the browser** (CTRL+R / CMD+R)
   - Go to "Video Library"
   - Click on your uploaded video
   - Wait for player to load
   - You should see **"Quality"** dropdown with options: Auto, 360p, 480p, 720p, 1080p

5. **Test quality switching**:
   - Select different quality from dropdown
   - The stream should adapt within a few seconds

**Success!** Your HLS streaming with quality selection is working! 🎉

---

## Reference

### AWS S3 & IAM
- [AWS S3 Documentation](https://docs.aws.amazon.com/s3/)
- [AWS IAM Best Practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
- [S3 Pre-signed URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html)
- [S3 Bucket Policies](https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-policies.html)

### MediaConvert
- [AWS MediaConvert Documentation](https://docs.aws.amazon.com/mediaconvert/)
- [MediaConvert Job Settings](https://docs.aws.amazon.com/mediaconvert/latest/ug/job-settings-by-container.html)
- [HLS Output Settings](https://docs.aws.amazon.com/mediaconvert/latest/ug/outputs-hls.html)

### Video Streaming
- [HLS Specification (RFC 8216)](https://tools.ietf.org/html/rfc8216)
- [hls.js Documentation](https://github.com/video-dev/hls.js/)
- [Adaptive Bitrate Streaming](https://en.wikipedia.org/wiki/Adaptive_bitrate_streaming)

### General
- [AWS Free Tier](https://aws.amazon.com/free/)
- [AWS CLI Documentation](https://docs.aws.amazon.com/cli/)

---

## Checklist for Success

Use this checklist to verify each step is complete:

### Part 1: S3 & IAM Setup
- [ ] S3 bucket created with unique name
- [ ] Bucket security configured (block public access)
- [ ] IAM user `video-platform-app-user` created
- [ ] Custom policy `video-platform-least-privilege` created with S3 permissions
- [ ] Policy attached to user
- [ ] Access keys generated and saved securely
- [ ] `.env` file configured with AWS credentials
- [ ] Backend tested with curl (got valid upload URL)

### Part 2: MediaConvert Setup
- [ ] `MediaConvertS3Role` IAM role created with trust policy
- [ ] Custom policy `MediaConvertS3Access` created for the role
- [ ] Role ARN copied and saved
- [ ] App user policy updated with 2 new statements (MediaConvertSubmitJobs + PassRole)
- [ ] Account ID added to PassRole statement ARN
- [ ] S3 bucket policy created for public HLS read access
- [ ] `aws mediaconvert describe-endpoints` command executed successfully
- [ ] Endpoint URL copied to `.env` as `MEDIACONVERT_ENDPOINT`
- [ ] Role ARN added to `.env` as `MEDIACONVERT_ROLE_ARN`
- [ ] Backend restarted and shows MediaConvert endpoint in startup message
- [ ] Frontend dependencies installed (hls.js)
- [ ] Test video uploaded successfully
- [ ] MediaConvert job completed (checked AWS Console)
- [ ] HLS files visible in S3 `hls/` folder
- [ ] Quality selector appears in video player
- [ ] Quality switching works during playback

---

**Questions?** Refer back to the step that's causing issues or check Troubleshooting section. If still stuck, check the [HLS_STREAMING_PLAN.md](../HLS_STREAMING_PLAN.md) for additional architecture context.
