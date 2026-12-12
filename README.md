<div align="center">
  <img src="public/studyos_banner.png" alt="StudyOS Banner" width="100%" style="border-radius: 12px; margin-bottom: 20px;">
  
  <h1 align="center">StudyOS Mobile</h1>
  <p align="center">
    <strong>The ultimate all-in-one productivity operating system for students, now in your pocket.</strong>
    <br />
    <br />
    <a href="https://studyos-snowy.vercel.app" target="_blank"><strong>View Live Web Demo »</strong></a>
    <br />
    <br />
    <a href="#features">Explore Features</a>
    ·
    <a href="#tech-stack">Tech Stack</a>
    ·
    <a href="#getting-started">Getting Started</a>
  </p>

  <p align="center">
    <a href="https://github.com/anburaven13/Studyos-for-mobile/blob/master/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg?style=for-the-badge&color=4F46E5" alt="License"></a>
    <a href="https://github.com/anburaven13/Studyos-for-mobile/releases/latest"><img src="https://img.shields.io/badge/Android-APK_Release-3DDC84?style=for-the-badge&logo=android&logoColor=white" alt="Android APK"></a>
    <img src="https://img.shields.io/badge/Capacitor-8.5-blue?style=for-the-badge&logo=capacitor&logoColor=white&color=119EFF" alt="Capacitor">
    <img src="https://img.shields.io/badge/React_19-TypeScript-blue?style=for-the-badge&logo=react&logoColor=white&color=3178C6" alt="React 19 + TypeScript">
    <img src="https://img.shields.io/badge/AI-Powered-orange?style=for-the-badge&logo=google-gemini&logoColor=white&color=FF6B6B" alt="AI Powered">
  </p>
</div>

---

## ⚡ Overview

**StudyOS Mobile** is the companion app to the comprehensive StudyOS student dashboard. It centralizes and supercharges your academic life right from your smartphone. 

Stop switching between five different apps to get your homework done. Welcome to the future of studying. 🚀

<br/>

## ✨ Features

### 🎓 **Smart Dashboard**
Get a powerful, at-a-glance view of your academic day on the go. See your next classes, pending assignments, and a dynamic countdown to your most pressing upcoming exam.

### 📝 **Persistent, Cloud-Synced Notes**
Access your rich-text notes anywhere. Everything syncs instantly with the web dashboard.

### 🧠 **AI Tutor & FSRS Flashcards**
StudyOS integrates with **Google Gemini & Gemma** multimodal models.
- **AI Chat:** Get instant explanations directly in your pocket.
- **Vision AI:** Snap photos of your worksheets with your phone camera and get instant AI analysis.
- **Smart Flashcards:** Swipe through flashcards while commuting or waiting in line.

### ⏰ **Planner & Pomodoro Timer**
Stay focused anywhere with the built-in mobile Pomodoro timer.

<br/>

## 🛠 Tech Stack

StudyOS Mobile is built with modern web-to-mobile technologies:

| Category | Technology |
|---|---|
| **Mobile Framework** | Capacitor 8 (Android) |
| **Frontend Ecosystem** | React 19, TypeScript, Vite, Tailwind CSS |
| **Backend & Database** | Connects to StudyOS Vercel Serverless API |
| **AI Integration** | Google GenAI SDK (Gemini & Gemma) |

<br/>

## 📲 Download (Android)

Download the latest signed APK (`StudyOS-Release-Signed.apk`) directly from [GitHub Releases](https://github.com/anburaven13/Studyos-for-mobile/releases/latest) or install and auto-update via **Komi Store**.

<br/>

## 🚀 Getting Started

Follow these instructions to set up StudyOS Mobile locally.

### 1. Prerequisites
- Node.js (v18+)
- Android Studio / iOS SDK for building
- The running backend from the main [StudyOS Repository](https://github.com/anburaven13/Studyos)

### 2. Clone the Repository
```bash
git clone https://github.com/anburaven13/Studyos-for-mobile.git
cd Studyos-for-mobile
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Build & Run
```bash
npm run dev
# or sync to mobile projects
npx cap sync
```

<br/>

## 🛡️ Security Architecture

- **Server-Side AI Integration:** All AI processing is securely handled by the backend. No API keys are bundled in the mobile app.
- **Secured Endpoints:** Communicates using JWT Bearer tokens securely stored on device.

<br/>

## 📄 License
This project is licensed under the MIT License.
