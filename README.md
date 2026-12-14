# Ligao Community College — Student and Academic Management System

A React + TypeScript + Vite frontend connected to Supabase. This is the initial working foundation for student profiles, enrollment, subject offerings, attendance, grades, and role-based dashboards.

## Included
- Email/password authentication using Supabase Auth
- Role-aware workspaces: `admin`, `registrar`, `teacher`, `student`
- Student profile listing and registrar student creation
- Course seed data for the eight LCC programs
- Subject catalog management
- Registrar Academic Setup screen: academic years/semesters, blocks/sections, subject offerings, instructor assignment
- Enrollment foundation for regular and irregular students
- Attendance register with manual student-number entry and class QR generation
- Grade entry and grade register
- PostgreSQL schema, indexes, trigger, and Row Level Security policies

## Technology
- React 18 + TypeScript + Vite
- Supabase Auth + PostgreSQL + Row Level Security
- QR code generation (`qrcode`)
- GitHub Pages deployment

## 1. Create the Supabase project
Create a new Supabase project. Open **SQL Editor**, paste all of `supabase/schema_v2.sql` (or the updated `supabase/schema.sql`), and run it.

The schema seeds these courses:
- BSED MATH
- BSED SOCIAL STUDIES
- BSED VALUES EDUCATION
- BSED ENGLISH
- BSED FILIPINO
- BEED
- BECED
- AB ECONOMICS

## 2. Configure authentication
In Supabase:
1. Open **Authentication → Providers → Email** and enable Email.
2. For an institution-managed deployment, turn off public sign-ups after initial setup. Accounts should be created by authorized administrators.
3. Create the first administrator under **Authentication → Users**.
4. Copy the user's UUID and run this in SQL Editor:

```sql
update public.profiles
set role = 'admin', full_name = 'System Administrator'
where id = 'PASTE-USER-UUID-HERE';
```

5. Deploy the secure staff-account Edge Function from this project:
```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy create-staff-account
```
The function uses Supabase's server-side `SUPABASE_SERVICE_ROLE_KEY` secret. Do not add this key to `.env`, GitHub Pages secrets, or frontend code. Supabase provides the required secrets to deployed Edge Functions by default.
6. Account creation is managed inside the application:
   - **Admin** can create Registrar and Teacher accounts.
   - **Registrar** can create Teacher accounts only.
   - **Teachers** cannot create accounts.
   - The invited staff member receives an email invitation to activate their account.
   - The Edge Function verifies the signed-in user's active profile and enforces the role hierarchy on the server. Do not rely only on hiding frontend controls.
7. Link each student login to a student record:
```sql
update public.students
set profile_id = (select id from public.profiles where email='student@example.com')
where student_number = 'LCC-2026-0001';
```

## 3. Run locally
Install Node.js 20 or later, then:

```bash
cp .env.example .env
```

Set values from **Supabase → Project Settings → API**:
```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

Then:
```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## 4. GitHub Pages
1. Push this project to a GitHub repository.
2. In `vite.config.ts`, set `base` to `"/YOUR-REPOSITORY-NAME/"` if deploying to a project repository. Use `"/"` for a custom domain or `username.github.io` repository.
3. In GitHub repository Settings → Secrets and variables → Actions, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Add the workflow below at `.github/workflows/deploy.yml`.
5. In Settings → Pages, choose **GitHub Actions** as the build source.

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm install
      - run: npm run build
        env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

## Important production notes
- Never use the Supabase `service_role` key in frontend code or GitHub Pages environment variables.
- The starter QR generator currently creates a class/date QR token. A production QR check-in flow must validate a short-lived, signed token server-side (Supabase Edge Function) and should authenticate the student before recording attendance. Do not treat a QR code alone as proof of identity.
- The initial grade form accepts a student UUID for development. Before production, replace it with a roster picker restricted to the teacher's assigned offering.
- Add server-side validation for prerequisites, class capacity, schedule conflicts, duplicate enrollment, grade finalization, and registrar approval.
- The SQL policies are a secure starting point, but should be reviewed against the college's actual workflows and applicable Philippine data privacy requirements before loading personal student data.
- Add backup, audit-log triggers, password reset, MFA for privileged roles, and data retention rules before production.
- Confirm grading scale, transmutation, attendance rules, student number format, and official transcript layout with the Registrar.

## Current scope
This is a deployable starter application, not yet a complete production registrar platform. In particular, class offering creation, full instructor management, curriculum mapping, transcript generation, student self-service profile editing, and secure QR verification are planned next modules.


## Registrar milestone: academic setup
The updated consolidated `supabase/schema_v2.sql` already includes the Registrar/Admin profile-directory permission. Do not run the old `registrar_milestone.sql` after it.

Sign in as an `admin` or `registrar`, then open **Academic setup**:
1. Create the academic year and semester (for example, 2026-2027 · 1st Semester).
2. Create each course/year/block section (for example, BSED MATH 1-A).
3. Create subject offerings by choosing the academic period, block, subject, and instructor.
4. Open **Enrollment** and add students to individual subject offerings. This individual-offering model supports irregular students who take subjects across different blocks.

Before setting up offerings, make sure instructor accounts already exist in Supabase Authentication and their `profiles.role` is set to `teacher`. The Registrar Academic Setup screen lists active teacher profiles for assignment.


## Staff account management deployment
The `supabase/functions/create-staff-account/index.ts` Edge Function securely invites staff users and assigns their profile role. Deploy it after linking the Supabase CLI to your project. The function checks the caller's active profile on every request: Admin may invite Registrar or Teacher; Registrar may invite Teacher only. Public sign-up should remain disabled for this institution-managed workflow. Configure the Auth email invitation template and allowed redirect URLs in Supabase Authentication settings so invitees can complete activation and return to the deployed application.
