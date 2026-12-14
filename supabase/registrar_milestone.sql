-- LCC-SAMS Registrar Milestone migration
-- Run after schema.sql. This grants Registrar/Admin permission to read staff
-- directory fields needed for instructor assignment, while users retain access
-- to their own profile. Do not expose profile records to students.

drop policy if exists "profiles self or admin" on public.profiles;
create policy "profiles self admin or registrar" on public.profiles
for select to authenticated
using (
  id = auth.uid()
  or public.current_role() in ('admin','registrar')
);

-- Enforce one current academic period per semester label only by institutional
-- workflow; multiple current rows are not blocked by this migration.
-- Optional useful index for listing subject offerings by period and section.
create index if not exists idx_offerings_period_section
on public.subject_offerings(academic_year_id, section_id);

create index if not exists idx_sections_course_year_period
on public.sections(course_id, year_level, academic_year_id);

-- Ensure the instructor FK has a stable explicit name for PostgREST relation embeds.
-- Existing schema creates subject_offerings_instructor_id_fkey automatically.
