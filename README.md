# AIT World Automation - ServiceFlow Portal

A modern, full-stack service management and ticket automation portal built for **AIT (Advanced Information Technology)**. Designed for enterprise precision, real-time ticket tracking, engineer assignments, OTP-authenticated customer feedback, and automated service closure reporting.

---

## 🚀 Features

- **Multi-Role Dashboard**:
  - **Company / Admin Portal**: High-level telemetry, ticket queue management, engineer workload distribution, and SLA monitoring.
  - **Field Engineer Portal**: Active ticket resolution, step-by-step diagnostic logging, spare parts tracking, and customer sign-off verification.
  - **Customer Self-Service Portal**: OTP-based login, service history inspection, ticket creation, real-time status updates, and digital closure sign-offs.
- **Service Closure & Verification**:
  - Dynamic QR code generation for quick job verification.
  - Customer review and digital sign-off.
  - Comprehensive service closure reports.
- **Database & Architecture**:
  - Full-stack Next.js App Router.
  - Prisma ORM with flexible SQLite (development) and PostgreSQL (production) compatibility.
  - Complete seeding script with realistic tickets, engineers, and customer data.

---

## 🛠️ Tech Stack

- **Framework**: [Next.js 14](https://nextjs.org/) (App Router, Server Components & Actions)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Database ORM**: [Prisma](https://www.prisma.io/)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/) & [Lucide React](https://lucide.dev/) Icons
- **Utility Libraries**: `qrcode`, `clsx`, `tailwind-merge`

---

## 🏁 Getting Started

### 1. Prerequisites
- Node.js (v18+ recommended)
- npm or yarn or pnpm

### 2. Installation
```bash
git clone https://github.com/digitalperson1203-star/AIT-world-automation-.git
cd AIT-world-automation-
npm install
```

### 3. Environment Setup
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### 4. Database Setup
Push the schema and seed the initial sample data:
```bash
npm run db:push
npm run db:seed
```

### 5. Run the Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📂 Project Structure

```
├── prisma/
│   ├── schema.prisma        # Database schema
│   └── seed.ts              # Database seeder with sample tickets & engineers
├── src/
│   └── app/                 # Next.js App Router pages and API routes
├── scratch/                 # Verification and test scripts
├── stitch_extracted/        # Design system specifications & wireframes
├── package.json
└── tsconfig.json
```

---

## 📜 License
Private and Confidential — AIT World.
