# Smart Lost & Found Management System
=====================================================

A comprehensive and integrated web platform designed to facilitate the secure reporting, validation, and return of lost items. 

This document serves as both the technical README for setting up and running the project, as well as the Final Project Documentation outlining the architecture, features, and matching algorithm implementation.

---

## Table of Contents
1. Project Overview & Objectives
2. Minimum Viable Product (MVP) Features
3. Technology Stack & Architecture
4. Smart Matching Implementation Deep Dive
5. Development & Iteration History
6. Local Setup & Installation
7. Environmental Configuration

---

## 1. Project Overview & Objectives

The **Smart Lost & Found Management System** aims to solve the inefficiency of traditional lost and found departments on campuses or in organizational settings. Typically, finding a lost item relies heavily on manual searching or localized notice boards. This project introduces a centralized platform where:
- Users can report items they've lost.
- Finders can report items they've discovered.
- An intelligent backend matching engine correlates descriptions and characteristics of missing items with found inventory.
- Secure claim processing and internal messaging allow users to recover items without exposing personal contact details publicly.

**Core Objectives:**
- Speed up the recovery process using smart text-matching algorithms.
- Ensure security and privacy through internal encrypted communications.
- Create a trustworthy environment with verified claims and a built-in reputation system.
- Provide administrative oversight through an analytics dashboard.

---

## 2. Minimum Viable Product (MVP) Features

The Phase 1 release of the system incorporates the essential features required to make this platform robust and trustworthy:

* **Role-Based Authentication:** Secure user registration, login, and session management using hashed passwords (`bcryptjs`). Separate interfaces for standard users and administrators.
* **Item Management:** Full CRUD capabilities for Lost and Found items. Includes uploading images (handled via `multer`) and specifying categorical data and map locations to improve indexing.
* **Intelligent Matchmaking:** An automated recommendation mechanism that pairs "Lost" and "Found" item posts using Natural Language Processing (NLP).
* **Claim Workflow Integration:** A strict verification process where claimers must provide descriptive "proof" (or images) before the original finder accepts or rejects the claim.
* **Internal Messaging Component:** A dedicated messaging UI to allow users to discuss item specifics safely.
* **Reputation Framework:** Users are awarded points and ranks based on successful returns, creating a gamified incentive to do the right thing.
* **Admin Analytics & Maps:** An exclusive dashboard for administrators to monitor site activity, view reported metrics, and visualize missing items geospatially.

---

## 3. Technology Stack & Architecture

The application follows the classic Model-View-Controller (MVC) architectural pattern, built predominantly on the Node.js ecosystem.

### Backend Infrastructure
- **Runtime:** Node.js
- **Framework:** Express.js (v4.21.0)
- **Database:** MongoDB
- **ODM (Object Data Modeling):** Mongoose (v8.6.0)

### Frontend Engine
- **Template Engine:** EJS (Embedded JavaScript) with `express-ejs-layouts` for consistent layout rendering.
- **Styling:** Custom CSS and modern layout architectures integrated into EJS partials.

### Security Layers
- **Helmet:** Sets secure HTTP headers (adjusted to permit EJS inline assets).
- **Express-Rate-Limit:** Prevents DDOS or Brute-force attacks (100 requests / 15 mins).
- **Csurf:** Employs Cross-Site Request Forgery (CSRF) tokens for all POST/PUT/DELETE forms.
- **XSS & Mongo Sanitize:** Custom middleware and `express-mongo-sanitize` block cross-site scripting and NoSQL injection attacks.

### Auxiliary Utilities
- **Connect-Mongo:** Persists user sessions entirely in the database to survive server restarts.
- **Nodemailer:** Handles non-blocking background emails (for matches, claim alerts).
- **PDFKit & QRCode:** Generates downloadable reports and distinct QR tags for tracking.

---

## 4. Smart Matching Implementation Deep Dive

The core innovation of the project resides in `utils/aiMatcher.js`, completely custom-built to be lightweight yet highly effective without the overhead of massive Python NLP dependencies. 

The algorithm is based on **Term Frequency-Inverse Document Frequency (TF-IDF)** and **Cosine Similarity**.

### The Pipeline:
1. **Pre-Filtering:** When a user creates a new "Lost" item, the database instantly queries only "open" items of the opposite type ("Found") *in the same category*. This drops unnecessary comparisons (O(n) instead of O(n²)).
2. **Text Preprocessing:** The algorithm concatenates the item's Title, Description, and Category. It:
   - Converts everything to lowercase.
   - Strips out all punctuation.
   - Tokenizes the text into an array of words.
   - Removes common "Stop Words" (e.g., "the", "and", "is", "where").
   - Applies *Simple Suffix Stemming* to unify terms (e.g., "running", "runner", "runs" -> "run").
3. **TF-IDF Calculation:** By evaluating the frequency of words in a document against the rarity of those words across all documents, it builds a vector map isolating highly unique identifiers (e.g., "macbook", "sticker").
4. **Cosine Similarity Model:** Computes the mathematical angle between the vectorized items.
5. **Action:** If the similarity score is greater than the `.env` `MATCH_THRESHOLD` (typically 0.3 or 30%), it updates the database for both items and fires simultaneous **Nodemailer** email notifications to both users with a link to connect.

---

## 5. Development & Iteration History

The project evolved logically mapped across a series of development phases and goals:

* **Phase 1: Building the Backbone (MVP Setup)**
  - Initialized the Node project and Express server.
  - Configured the MongoDB connection schemas (Users, Items, Claims, Messages).
  - Designed the EJS layout skeletons.
  - Implemented the custom TF-IDF text matching algorithm (`aiMatcher.js`).
* **Phase 2: Feature Maturation & Premium Testing**
  - Simulated complete user journeys: Sign up → Report Lost Item → Report Found Item → Smart Match Trigger → File Claim → Accept Claim.
  - Calibrated the Nodemailer configurations and image upload pipelines.
  - Implemented the Reputation gamification system logic.
* **Phase 3: QA & UI Refinement**
  - Audited all EJS view rendering pipelines.
  - Solved edge-case view errors, undefined template variable crashes (especially related to session parsing and badge rendering).
  - Ensured mobile responsiveness and consistent error handling throughout the user interface.

---

## 6. Local Setup & Installation

Follow these steps to run the platform on your local machine.

### Prerequisites:
- **Node.js**: v18+ (Node 22 is supported via TLS overrides).
- **MongoDB**: A running local instance or MongoDB Atlas cluster.

### Steps:
1. **Clone the repository.**
2. **Install dependencies:**
   \`\`\`bash
   npm install
   \`\`\`
3. **Configure the environment.** (See section 7).
4. **Start the development server:**
   \`\`\`bash
   npm run dev
   \`\`\`
   *(Or `npm start` for production).*
5. Access the application at `http://localhost:3000`.

---

## 7. Environmental Configuration

The application requires a `.env` file situated at the project root for secret management. See `.env.example` for the template.

**Required Keys:**
- `PORT` (e.g., 3000)
- `NODE_ENV` (development | production)
- `MONGO_URI` (MongoDB connection string)
- `SESSION_SECRET` (Strong random string for cookie signatures)
- `BASE_URL` (e.g., http://localhost:3000)
- `MATCH_THRESHOLD` (Default: 0.3)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `FROM_EMAIL` (For Nodemailer functionality)
