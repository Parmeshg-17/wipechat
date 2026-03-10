# 🚀 WipeChat — Free Deployment Guide (Render.com)

This guide deploys the **full Node.js + Socket.io** app for **free** using [Render.com](https://render.com).

> **Why Render and not Netlify/Vercel?**
> WipeChat uses Socket.io (WebSockets). Netlify and Vercel only support serverless functions which cannot hold persistent connections. Render provides a real Node.js server — for **free**.

---

## ✅ Prerequisites

- A [GitHub](https://github.com) account (free)
- A [Render](https://render.com) account (free)
- Git installed on your PC

---

## Step 1 — Push Your Code to GitHub

### 1.1 Initialize a Git repo (if not done yet)

Open your terminal in the project folder and run:

```bash
git init
git add .
git commit -m "Initial commit"
```

### 1.2 Create a `.gitignore` file

Create a `.gitignore` in your project root with this content:

```
node_modules/
uploads/
.env
```

### 1.3 Create a repo on GitHub

1. Go to [github.com/new](https://github.com/new)
2. Name it `wipechat` (or any name)
3. Keep it **Public** or Private
4. Click **Create repository**

### 1.4 Push your code

Copy the commands GitHub shows you, which look like:

```bash
git remote add origin https://github.com/YOUR_USERNAME/wipechat.git
git branch -M main
git push -u origin main
```

---

## Step 2 — Deploy on Render (Free)

### 2.1 Sign up / Log in

Go to [render.com](https://render.com) and sign in with your **GitHub account**.

### 2.2 Create a New Web Service

1. Click **"New +"** → **"Web Service"**
2. Click **"Connect a repository"**
3. Select your `wipechat` repository
4. Click **Connect**

### 2.3 Configure the Service

Fill in the settings:

| Setting | Value |
|---|---|
| **Name** | `wipechat` (or any name) |
| **Region** | Closest to you |
| **Branch** | `main` |
| **Runtime** | `Node` |
| **Build Command** | `npm install` |
| **Start Command** | `npm start` |
| **Instance Type** | **Free** ✅ |

### 2.4 Add Environment Variables (Optional)

click **"Advanced"** → **"Add Environment Variable"**:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |

### 2.5 Deploy!

Click **"Create Web Service"**. 

Render will:
1. Clone your repo
2. Run `npm install`
3. Start your server with `npm start`

Wait **2–3 minutes** for the first deploy. You'll get a live URL like:
```
https://wipechat.onrender.com
```

---

## Step 3 — Update CORS in server.js

Once you have your Render URL, open `server.js` and add it to the `ALLOWED_ORIGINS` array:

```js
const ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://wipechat.onrender.com'  // ← Add your Render URL here
];
```

Then commit and push:
```bash
git add server.js
git commit -m "Add production origin to CORS"
git push
```

Render will **auto-redeploy** when you push. ✅

---

## ⚠️ Free Tier Limitations

| Limitation | Detail |
|---|---|
| **Sleep after inactivity** | The server sleeps after ~15 min of no traffic. First request after sleep takes ~30 seconds. |
| **750 free hours/month** | Enough for 1 service running the whole month. |
| **Ephemeral storage** | Files in `uploads/` are wiped on redeploy. This is fine since WipeChat is ephemeral by design. |

---

## 🔄 Future Deployments

Every time you push to GitHub, Render auto-deploys:

```bash
git add .
git commit -m "Your changes"
git push
```

That's it! 🎉
