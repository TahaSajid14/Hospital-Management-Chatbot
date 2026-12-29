# HMC — Hospital Token Management System (with Groq AI Chatbot)

A full-stack university project for managing hospital OPD tokens with a friendly **AI Chatbot Assistant** powered by **Groq**. Patients can chat naturally (or use the Quick Book form) to enter their details, see live available timings, and generate a printable hospital token slip.

## Tech Stack

- **Backend:** ASP.NET Core Web API (.NET 10) + Entity Framework Core
- **Frontend:** React 19 + Vite + Lucide Icons
- **Database:** PostgreSQL 16 (inside Docker) — with automatic SQLite fallback if running backend locally without Docker
- **AI Chatbot:** Groq API (`openai/gpt-oss-120b`, configurable via `.env`)
- **Containerization:** Docker & Docker Compose + Nginx reverse proxy

## Features

1. **AI Token Assistant (Chatbot):** Collects patient details conversationally — Name, Father's Name, Age, CNIC, Phone Number, Department, Date, and Time Slot — shows live progress checklist and clickable slot chips, and generates the token automatically on confirmation.
2. **Quick Book Form:** Classic form with department cards, live available slot grid, remaining seat counts, and instant printable token slip.
3. **Token Queue Board:** Reception/admin dashboard with stats (Total, Waiting, In Progress, Completed), search/filtering, and status actions (`Call`, `Done`, `Cancel`, `View/Print Slip`, `Delete`).
4. **Find My Token:** Search and reprint a token slip using Token Number (e.g., `GM-001`), CNIC, Name, or Phone.
5. **Auto-Seeded Database:** On first startup, PostgreSQL tables are automatically created and seeded with 6 hospital departments and 3 sample tokens for today.

## Database Schema

- **Departments** — Code (`GM`, `CD`, `OR`, `PD`, `DR`, `EN`), Name, Doctor, Room, Timings, Slot Minutes, Max Tokens Per Slot
- **Patients** — Full Name, Father's Name, Age, CNIC (indexed), Phone Number
- **Tokens** — Token Number (`GM-001`), Sequence Number, Appointment Date, Time Slot, Status (`Waiting`, `InProgress`, `Completed`, `Cancelled`), Source (`Chatbot` / `Form`), FK to Department & Patient

---

## Deploy Online (Free — Render, 1 Click)

This repository includes [render.yaml](./render.yaml) and [Dockerfile.fullstack](./Dockerfile.fullstack) so you can deploy **PostgreSQL + .NET 10 API + React frontend** as a single live public URL (no CORS setup needed, and your `GROQ_API_KEY` stays secret in Render's dashboard):

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/TahaSajid14/Hospital-Management-Chatbot)

1. Click the button above (or open `https://dashboard.render.com/blueprint/new?repo=https://github.com/TahaSajid14/Hospital-Management-Chatbot`).
2. Sign in with GitHub and connect `Hospital-Management-Chatbot`.
3. When prompted for **`GROQ_API_KEY`**, paste your key from [console.groq.com/keys](https://console.groq.com/keys).
4. Click **Apply** — Render builds and launches both the database and web app automatically.

*(Render's free web service spins down after 15 min idle and wakes up on the first visit; the free PostgreSQL database lasts 30 days.)*

---

## Run on Any Computer (Recommended — Docker)

Make sure **Docker Desktop** is installed and running.

1. **Clone the repository:**
   ```bash
   git clone <YOUR_GITHUB_REPO_URL>
   cd HMC
   ```

2. **Create your `.env` file:**
   - **Windows (PowerShell):**
     ```powershell
     Copy-Item .env.example .env
     ```
   - **Mac / Linux:**
     ```bash
     cp .env.example .env
     ```
   Open `.env` and paste your Groq API key from [console.groq.com/keys](https://console.groq.com/keys):
   ```env
   GROQ_API_KEY=gsk_your_actual_key_here
   ```
   *(Even without a Groq key, the entire app, database, Quick Book form, Queue Board, and Find Token still work 100%!)*

3. **Build and start all services (PostgreSQL + .NET API + React):**
   ```bash
   docker compose up --build
   ```

4. **Open in your browser:**
   - **Frontend App:** http://localhost:3000
   - **Backend API:** http://localhost:5031/api/departments
   - **Health Check:** http://localhost:5031/api/health

5. **Stop the app:**
   ```bash
   docker compose down
   ```
   *(Database data stays saved in the Docker volume `hmc_pgdata`. To reset the database completely, run `docker compose down -v`.)*

---

## Run Locally Without Docker (Optional)

### Backend (.NET 10 + SQLite)
```powershell
cd "HMC .net/HMC .net"
$env:GROQ_API_KEY="gsk_your_actual_key_here"   # optional
dotnet run
```
Runs at `http://localhost:5031` using a local `hospital.db` SQLite file automatically.

### Frontend (React + Vite)
```powershell
cd React
npm install
npm run dev
```
Runs at `http://localhost:5173` and proxies `/api` requests to `http://localhost:5031`.

---

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Check backend, DB, and Groq configuration |
| `GET` | `/api/departments?date=YYYY-MM-DD` | List departments with timings & counts |
| `GET` | `/api/departments/{id}/slots?date=YYYY-MM-DD` | Get live available time slots |
| `GET` | `/api/tokens` | List tokens (filter: `date`, `departmentId`, `status`, `search`) |
| `GET` | `/api/tokens/stats?date=YYYY-MM-DD` | Dashboard token counts & breakdown |
| `GET` | `/api/tokens/{tokenNumber}` | Lookup token by number (e.g., `CD-001`) |
| `POST` | `/api/tokens` | Create a new token |
| `PATCH` | `/api/tokens/{id}/status` | Update status (`Waiting`, `InProgress`, `Completed`, `Cancelled`) |
| `DELETE` | `/api/tokens/{id}` | Delete a token |
| `POST` | `/api/chat` | Send message to Groq AI Token Assistant |

## Project Structure

```text
HMC/
├── HMC .net/                  # .NET 10 Web API backend + Dockerfile
│   └── HMC .net/
│       ├── Controllers/       # Departments, Tokens, Chat, Health
│       ├── Data/              # HospitalDbContext + DbInitializer (seeding)
│       ├── DTOs/              # API request/response contracts
│       ├── Models/            # Department, Patient, HospitalToken
│       └── Services/          # TokenService + GroqChatService
├── React/                     # React 19 + Vite frontend + Dockerfile + nginx.conf
│   └── src/
│       ├── components/        # ChatAssistant, QuickBookForm, QueueBoard, FindToken, TokenSlip
│       ├── api.js
│       ├── App.jsx
│       └── index.css
├── docker-compose.yml         # PostgreSQL + Backend + Frontend
├── .env.example               # Environment variable template
└── README.md
```
